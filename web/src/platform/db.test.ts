import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBusy } from './busy.ts';
import { createDatabase } from './db.ts';
import type { DbSchema } from './types.ts';

// A small IndexedDB in memory, with the parts that the wrapper uses and with their timing: every
// request answers in a later task, and a transaction completes when no request is left.

type Handler = ((event: { preventDefault(): void }) => void) | null;
interface Req<T> {
  result: T;
  onsuccess: Handler;
  onerror: Handler;
}
interface StoreData {
  keyPath: string;
  records: Map<string, unknown>;
  indexes: Map<string, { keyPath: string; multiEntry: boolean }>;
}

function fakeIndexedDb(
  faults: { open?: 'throws' | 'error' | 'blocked'; clear?: boolean; put?: boolean; delete?: boolean } = {},
) {
  const databases = new Map<string, { version: number; stores: Map<string, StoreData> }>();
  const counts = { transactions: 0, upgrades: 0 };

  function transaction(stores: Map<string, StoreData>, names: string[]) {
    counts.transactions++;
    const before = new Map(names.map((n) => [n, new Map(stores.get(n)?.records)]));
    let pending = 0;
    let ended = false;
    const tx = {
      oncomplete: null as (() => void) | null,
      onabort: null as (() => void) | null,
      onerror: null as Handler,
      abort(): void {
        if (ended) throw new DOMException('ended', 'InvalidStateError');
        ended = true;
        for (const [n, records] of before) stores.get(n)!.records = records;
        setImmediate(() => tx.onabort?.());
      },
      objectStore(name: string) {
        if (!names.includes(name)) throw new DOMException('not in scope', 'NotFoundError');
        const data = stores.get(name)!;
        return {
          indexNames: { contains: (n: string) => data.indexes.has(n) },
          createIndex(n: string, keyPath: string, options: { multiEntry?: boolean }): void {
            data.indexes.set(n, { keyPath, multiEntry: options.multiEntry === true });
          },
          get: (key: string) => request(() => structuredClone(data.records.get(key))),
          put: (value: Record<string, unknown>) =>
            request(() => {
              if (faults.put) throw new DOMException('full', 'QuotaExceededError');
              data.records.set(String(value[data.keyPath]), structuredClone(value));
            }),
          clear: () =>
            request(() => {
              if (faults.clear) throw new DOMException('no', 'UnknownError');
              data.records.clear();
            }),
          count: () => request(() => data.records.size),
          getAll: () =>
            request(() =>
              [...data.records]
                .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
                .map(([, value]) => structuredClone(value)),
            ),
          index(n: string) {
            const index = data.indexes.get(n);
            if (!index) throw new DOMException('no index', 'NotFoundError');
            return {
              openCursor(range?: { lower: string; upper: string }) {
                const hits: { key: string | number; primaryKey: string; value: unknown }[] = [];
                for (const [primaryKey, value] of data.records) {
                  const raw = (value as Record<string, unknown>)[index.keyPath];
                  for (const key of index.multiEntry && Array.isArray(raw) ? raw : [raw]) {
                    if (
                      range === undefined
                        ? typeof key === 'number' || typeof key === 'string'
                        : typeof key === 'string' && key >= range.lower && key <= range.upper
                    )
                      hits.push({ key, primaryKey, value });
                  }
                }
                const order = (a: string | number, b: string | number): number =>
                  typeof a !== typeof b ? (typeof a === 'number' ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0;
                hits.sort((a, b) => order(a.key, b.key) || (a.primaryKey < b.primaryKey ? -1 : 1));
                let at = 0;
                const req: Req<unknown> = request(() => cursor());
                const cursor = (): unknown => {
                  const hit = hits[at];
                  if (!hit) return null;
                  return {
                    value: structuredClone(hit.value),
                    primaryKey: hit.primaryKey,
                    delete(): void {
                      if (faults.delete) throw new DOMException('no', 'UnknownError');
                      data.records.delete(hit.primaryKey);
                    },
                    continue(): void {
                      at++;
                      again(req, cursor);
                    },
                  };
                };
                return req;
              },
            };
          },
        };
      },
    };
    const settle = (): void => {
      pending--;
      if (pending === 0 && !ended) {
        setImmediate(() => {
          if (pending > 0 || ended) return;
          ended = true;
          tx.oncomplete?.();
        });
      }
    };
    function again<T>(req: Req<T>, work: () => T): void {
      pending++;
      setImmediate(() => {
        if (ended) return;
        try {
          req.result = work();
          req.onsuccess?.({ preventDefault(): void {} });
        } catch {
          let prevented = false;
          const event = {
            preventDefault(): void {
              prevented = true;
            },
          };
          req.onerror?.(event);
          tx.onerror?.(event);
          if (!prevented && !ended) tx.abort();
        }
        settle();
      });
    }
    function request<T>(work: () => T): Req<T> {
      const req: Req<T> = { result: undefined as T, onsuccess: null, onerror: null };
      again(req, work);
      return req;
    }
    // A transaction without a request completes too.
    pending++;
    setImmediate(settle);
    return tx;
  }

  const factory = {
    open(name: string, version: number) {
      if (faults.open === 'throws') throw new DOMException('refused', 'SecurityError');
      const req = {
        result: undefined as unknown,
        transaction: undefined as unknown,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as Handler,
        onblocked: null as (() => void) | null,
      };
      setImmediate(() => {
        if (faults.open === 'error') return req.onerror?.({ preventDefault(): void {} });
        if (faults.open === 'blocked') return req.onblocked?.();
        let entry = databases.get(name);
        const upgrade = !entry || entry.version < version;
        if (!entry) {
          entry = { version, stores: new Map() };
          databases.set(name, entry);
        }
        entry.version = version;
        const stores = entry.stores;
        const db = {
          objectStoreNames: { contains: (n: string) => stores.has(n) },
          createObjectStore(n: string, options: { keyPath: string }) {
            stores.set(n, { keyPath: options.keyPath, records: new Map(), indexes: new Map() });
            return transaction(stores, [n]).objectStore(n);
          },
          transaction(names: string[], _mode: string) {
            for (const n of names) if (!stores.has(n)) throw new DOMException(`no store ${n}`, 'NotFoundError');
            return transaction(stores, names);
          },
        };
        req.result = db;
        if (upgrade) {
          counts.upgrades++;
          req.transaction = { objectStore: (n: string) => transaction(stores, [n]).objectStore(n) };
          req.onupgradeneeded?.();
        }
        setImmediate(() => req.onsuccess?.());
      });
      return req;
    },
  };
  return { factory: factory as unknown as IDBFactory, databases, counts, faults };
}

const SCHEMA: DbSchema = {
  name: 'sunshine',
  version: 1,
  stores: [
    { name: 'places', keyPath: 'id', indexes: [{ name: 'words', keyPath: 'words', multiEntry: true }] },
    { name: 'answers', keyPath: 'key', indexes: [] },
  ],
};

function make(faults: Parameters<typeof fakeIndexedDb>[0] = {}) {
  const idb = fakeIndexedDb(faults);
  const busy = createBusy();
  const database = createDatabase(busy, {
    indexedDB: () => idb.factory,
    prefixRange: (prefix) => ({ lower: prefix, upper: `${prefix}￿` }) as unknown as IDBKeyRange,
  });
  return { ...idb, busy, database };
}

test('open creates the stores and indexes of the schema, and is busy until it has answered', async () => {
  const { database, databases, busy, counts } = make();
  const opening = database.open(SCHEMA);
  assert.equal(busy.count(), 1);
  assert.deepEqual(busy.labels(), ['storage: open']);
  const db = await opening;
  assert.ok(db);
  assert.equal(busy.count(), 0);
  const stores = databases.get('sunshine')?.stores;
  assert.deepEqual([...(stores?.keys() ?? [])], ['places', 'answers']);
  assert.deepEqual([...(stores?.get('places')?.indexes ?? [])], [['words', { keyPath: 'words', multiEntry: true }]]);
  assert.equal(stores?.get('places')?.keyPath, 'id');

  // A second open of the same version changes nothing.
  assert.ok(await database.open(SCHEMA));
  assert.equal(counts.upgrades, 1);
});

test('open gives null where the browser refuses storage, in each way it can', async () => {
  for (const open of ['throws', 'error', 'blocked'] as const) {
    const { database, busy } = make({ open });
    assert.equal(await database.open(SCHEMA), null, open);
    assert.equal(busy.count(), 0);
  }
  const busy = createBusy();
  const refused = createDatabase(busy, {
    indexedDB: () => {
      throw new DOMException('refused', 'SecurityError');
    },
    prefixRange: () => ({}) as IDBKeyRange,
  });
  assert.equal(await refused.open(SCHEMA), null);
});

test('put, get and count; every call is busy until its transaction is complete', async () => {
  const { database, busy } = make();
  const db = (await database.open(SCHEMA))!;
  const putting = db.put('places', [
    { id: 'N1', title: 'Bern', words: ['bern'] },
    { id: 'N2', title: 'Biel', words: ['biel'] },
  ]);
  assert.deepEqual(busy.labels(), ['storage: put']);
  assert.equal(await putting, true);
  assert.equal(busy.count(), 0);
  assert.deepEqual(await db.get('places', 'N2'), { id: 'N2', title: 'Biel', words: ['biel'] });
  assert.equal(await db.get('places', 'N9'), undefined);
  assert.equal(await db.count('places'), 2);
  assert.equal(await db.count('answers'), 0);
  assert.equal(await db.put('places', [{ id: 'N2', title: 'Biel/Bienne', words: ['biel', 'bienne'] }]), true);
  assert.equal(await db.count('places'), 2);
  assert.equal(await db.put('places', []), true);
});

test('byIndex gives the records whose key starts with the prefix, each once, in key order, up to the limit', async () => {
  const { database } = make();
  const db = (await database.open(SCHEMA))!;
  await db.put('places', [
    { id: 'N1', words: ['interlaken', 'ost'] },
    { id: 'N2', words: ['inter', 'internat'] },
    { id: 'N3', words: ['bern'] },
    { id: 'N4', words: ['innertkirchen'] },
    { id: 'N5', words: ['zinter'] },
  ]);
  const ids = async (prefix: string, limit: number) =>
    (await db.byIndex<{ id: string }>('places', 'words', prefix, limit)).map((p) => p.id);
  assert.deepEqual(await ids('inter', 10), ['N2', 'N1']);
  assert.deepEqual(await ids('in', 10), ['N4', 'N2', 'N1']);
  assert.deepEqual(await ids('in', 2), ['N4', 'N2']);
  assert.deepEqual(await ids('x', 10), []);
  assert.deepEqual(await ids('in', 0), []);
  assert.deepEqual(await ids('', 10), ['N3', 'N4', 'N2', 'N1', 'N5']);
});

test('clear empties every named store in one transaction', async () => {
  const { database, counts } = make();
  const db = (await database.open(SCHEMA))!;
  await db.put('places', [{ id: 'N1', words: [] }]);
  await db.put('answers', [{ key: 'bern' }]);
  const before = counts.transactions;
  assert.equal(await db.clear(['places', 'answers']), true);
  assert.equal(counts.transactions - before, 1);
  assert.equal(await db.count('places'), 0);
  assert.equal(await db.count('answers'), 0);
});

test('a clear that fails removes nothing and gives false', async () => {
  const { database, faults, busy } = make();
  const db = (await database.open(SCHEMA))!;
  await db.put('places', [{ id: 'N1', words: [] }]);
  await db.put('answers', [{ key: 'bern' }]);
  faults.clear = true;
  assert.equal(await db.clear(['places', 'answers']), false);
  assert.equal(busy.count(), 0);
  faults.clear = false;
  assert.equal(await db.count('places'), 1);
  assert.equal(await db.count('answers'), 1);
});

test('a put that fails keeps none of its values and gives false', async () => {
  const { database, faults } = make();
  const db = (await database.open(SCHEMA))!;
  faults.put = true;
  assert.equal(
    await db.put('places', [
      { id: 'N1', words: [] },
      { id: 'N2', words: [] },
    ]),
    false,
  );
  faults.put = false;
  assert.equal(await db.count('places'), 0);
});

test('a call on a store that does not exist fails safely', async () => {
  const { database, busy } = make();
  const db = (await database.open(SCHEMA))!;
  assert.equal(await db.get('nowhere', 'a'), undefined);
  assert.deepEqual(await db.byIndex('places', 'no-index', 'a', 5), []);
  assert.equal(await db.put('nowhere', [{ id: 1 }]), false);
  assert.equal(await db.clear(['places', 'nowhere']), false);
  assert.equal(await db.count('nowhere'), 0);
  assert.equal(busy.count(), 0);
});

test('all gives every record of a store in key order', async () => {
  const { database, busy } = make();
  const db = (await database.open(SCHEMA))!;
  assert.deepEqual(await db.all!('places'), []);
  await db.put('places', [
    { id: 'N2', words: ['biel'] },
    { id: 'N1', words: ['bern'] },
  ]);
  const reading = db.all!<{ id: string }>('places');
  assert.deepEqual(busy.labels(), ['storage: all']);
  assert.deepEqual(
    (await reading).map((p) => p.id),
    ['N1', 'N2'],
  );
  assert.deepEqual(await db.all!('nowhere'), []);
});

const AGED: DbSchema = {
  name: 'aged',
  version: 1,
  stores: [{ name: 'answers', keyPath: 'key', indexes: [{ name: 'receivedAt', keyPath: 'receivedAt' }] }],
};

test('trim removes the records first in the index order until at most keep remain, in one transaction', async () => {
  const { database, counts } = make();
  const db = (await database.open(AGED))!;
  await db.put('answers', [
    { key: 'c', receivedAt: 30 },
    { key: 'a', receivedAt: 10 },
    { key: 'b2', receivedAt: 20 },
    { key: 'b1', receivedAt: 20 },
  ]);
  assert.deepEqual(await db.trim!('answers', 'receivedAt', 5), []);
  assert.deepEqual(await db.trim!('answers', 'receivedAt', 4), []);
  const before = counts.transactions;
  assert.deepEqual(await db.trim!('answers', 'receivedAt', 2), ['a', 'b1']);
  assert.equal(counts.transactions - before, 1);
  assert.deepEqual(
    (await db.all!<{ key: string }>('answers')).map((a) => a.key),
    ['b2', 'c'],
  );
  assert.deepEqual(await db.trim!('answers', 'receivedAt', 0), ['b2', 'c']);
  assert.equal(await db.count('answers'), 0);
});

test('a trim that fails removes nothing and gives null', async () => {
  const { database, faults, busy } = make({});
  const db = (await database.open(AGED))!;
  await db.put('answers', [
    { key: 'a', receivedAt: 10 },
    { key: 'b', receivedAt: 20 },
    { key: 'c', receivedAt: 30 },
  ]);
  faults.delete = true;
  assert.equal(await db.trim!('answers', 'receivedAt', 1), null);
  assert.equal(busy.count(), 0);
  faults.delete = false;
  assert.equal(await db.count('answers'), 3);
  assert.equal(await db.trim!('answers', 'nowhere', 1), null);
});
