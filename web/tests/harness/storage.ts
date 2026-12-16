// The site's stored data (openspec/STEPS.md 4.5, D5.5): what is stored before a launch, what the
// app has stored, and storage that fails. Package 02 wrote the `localStorage` entries that step 52
// needs; package 07 owns the file and writes the rest.
//
// The harness writes and reads the site's storage on its blank page of the origin (`world.blank()`),
// where no code of the app runs and no stand-in is installed: `localStorage` with the entries of
// `data/settings-format.ts`, IndexedDB with the records of `data/places-format.ts` in the
// database that `PLACE_DB` describes. It never keeps a connection to the database open between
// two calls, so that the app's own connection is never blocked. Faults (steps 34, 40, 41) are the
// stand-in of `page/storage-faults.ts`, in the app's pages only.

import type { BrowserContext } from '@playwright/test';
import type { Instant, LatLon } from '../../src/core/types.ts';
import type { SavedAnswer, SavedPlace } from '../../src/data/places-format.ts';
import { MAX_LATITUDE } from './geo.ts';
import type { StandInStates } from './page/index.ts';
import { REMOVAL_FAILED_BINDING, type StorageFaultsDriver } from './page/storage-faults.ts';
import type { World, WorldPart } from './world.ts';

/** The shape of `PLACE_DB` (D4.6), as the page functions take it. */
export interface DbSchema {
  readonly name: string;
  readonly version: number;
  readonly stores: readonly {
    readonly name: string;
    readonly keyPath: string;
    readonly indexes: readonly { name: string; keyPath: string; multiEntry?: boolean }[];
  }[];
}

/** How many records one transaction of the harness writes (step 258 writes 20 000 of each kind). */
export const WRITE_BATCH = 5000;

export interface Storage extends WorldPart {
  /** Writes entries of the origin's `localStorage`, on the harness's blank page: before a launch (steps 33
   *  and 52). An entry that exists is replaced; the others stay. */
  setEntries(entries: Readonly<Record<string, string>>): Promise<void>;
  /** Every entry of the origin's `localStorage` now. */
  entries(): Promise<Record<string, string>>;
  /** Step 42: the site's data is cleared, while the app is closed: a fresh install. */
  clear(): Promise<void>;
  /** Step 34: from the next page load on, the stored settings cannot be read (until the data is cleared). */
  makeUnreadable(): void;
  /** Step 40: the browser refuses storage for the site, from now on. */
  refuse(): Promise<void>;
  /** Step 41: the next removal of stored data fails. */
  failNextRemoval(): Promise<void>;
  /** Steps 36 and 258: writes records into the stores of the database, in batches; a record whose key exists
   *  is replaced. */
  write(
    schema: DbSchema,
    records: { readonly places: readonly SavedPlace[]; readonly answers: readonly SavedAnswer[] },
  ): Promise<void>;
  /** Step 179: the number of records in a store, or of those whose `title` is the text. 0 where the database
   *  does not exist. */
  count(schema: DbSchema, store: string, title: string | null): Promise<number>;
  /** Step 180: the keys of a store's records; none where the database does not exist. */
  keys(schema: DbSchema, store: string): Promise<string[]>;
}

export function createStorage(world: World): Storage {
  let refused = false;
  let removingFails = false;
  let unreadable = false;

  const faults = async (call: { op: 'removal' } | { op: 'refuse' }): Promise<void> => {
    if (!world.running) return;
    await world.page.evaluate((c) => {
      const driver = (window.__sunshineWorld as { storageFaults?: StorageFaultsDriver } | undefined)?.storageFaults;
      if (driver === undefined) throw new Error('the page has no stand-in for storage faults (window.__sunshineWorld)');
      if (c.op === 'removal') driver.setRemovingFails(true);
      else driver.setRefused(true);
    }, call);
  };

  return {
    async setEntries(entries) {
      const page = await world.blank();
      await page.evaluate((all) => {
        for (const [key, value] of Object.entries(all)) window.localStorage.setItem(key, value);
      }, entries);
    },
    async entries() {
      const page = await world.blank();
      return page.evaluate(() => {
        const out: Record<string, string> = {};
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key !== null) out[key] = window.localStorage.getItem(key) ?? '';
        }
        return out;
      });
    },
    async clear() {
      if (world.running) throw new Error("the app's data is cleared while the app is closed (step 42)");
      const page = await world.blank();
      if (world.engine === 'chromium') {
        const session = await page.context().newCDPSession(page);
        try {
          await session.send('Storage.clearDataForOrigin', { origin: world.origin, storageTypes: 'all' });
        } finally {
          await session.detach().catch(() => {});
        }
      } else {
        await page.evaluate(async () => {
          window.localStorage.clear();
          const names =
            typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).map((d) => d.name) : [];
          for (const name of names) {
            if (name === undefined) continue;
            await new Promise<void>((resolve, reject) => {
              const request = indexedDB.deleteDatabase(name);
              request.onsuccess = () => resolve();
              request.onerror = () => reject(request.error);
              request.onblocked = () => reject(new Error(`the database ${name} is still open`));
            });
          }
        });
      }
      // A fresh install: the browser's cache of the site and the permission that it remembers go too.
      world.cache.clear();
      world.location.forgetAccess();
      unreadable = false;
    },
    makeUnreadable() {
      if (world.running) throw new Error('the stored settings are made unreadable before the launch (step 34)');
      unreadable = true;
    },
    async refuse() {
      refused = true;
      await faults({ op: 'refuse' });
    },
    async failNextRemoval() {
      removingFails = true;
      await faults({ op: 'removal' });
    },
    async write(schema, records) {
      const page = await world.blank();
      // The records go to the page as JSON text, which crosses much faster than objects; the page writes
      // them in one connection, a transaction per batch.
      await page.evaluate(
        async ([s, json, size]) => {
          const all = JSON.parse(json) as Record<string, unknown[]>;
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open(s.name, s.version);
            request.onupgradeneeded = () => {
              const opened = request.result;
              for (const store of s.stores) {
                const os = opened.objectStoreNames.contains(store.name)
                  ? (request.transaction as IDBTransaction).objectStore(store.name)
                  : opened.createObjectStore(store.name, { keyPath: store.keyPath });
                for (const index of store.indexes) {
                  if (!os.indexNames.contains(index.name)) {
                    os.createIndex(index.name, index.keyPath, { unique: false, multiEntry: index.multiEntry === true });
                  }
                }
              }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
            request.onblocked = () => reject(new Error(`the database ${s.name} is held open at another version`));
          });
          try {
            // The stores are written side by side: their transactions do not wait for each other.
            const writeStore = async (store: string, values: readonly unknown[]): Promise<void> => {
              for (let i = 0; i < values.length; i += size) {
                await new Promise<void>((resolve, reject) => {
                  const tx = db.transaction(store, 'readwrite', { durability: 'relaxed' });
                  const os = tx.objectStore(store);
                  for (const value of values.slice(i, i + size)) os.put(value);
                  tx.oncomplete = () => resolve();
                  tx.onerror = () => reject(tx.error);
                  tx.onabort = () => reject(tx.error ?? new Error('the transaction was aborted'));
                });
              }
            };
            await Promise.all(Object.entries(all).map(([store, values]) => writeStore(store, values)));
          } finally {
            db.close();
          }
        },
        [schema, JSON.stringify({ places: records.places, answers: records.answers }), WRITE_BATCH] as const,
      );
    },
    async count(schema, store, title) {
      const page = await world.blank();
      return page.evaluate(
        async ([name, s, t]) => {
          // Opens the database where it exists; never creates it.
          const openExisting = (n: string): Promise<IDBDatabase | null> =>
            new Promise((resolve) => {
              const request = indexedDB.open(n);
              request.onupgradeneeded = (event) => {
                if (event.oldVersion === 0) (request.transaction as IDBTransaction).abort();
              };
              request.onsuccess = () => resolve(request.result);
              request.onerror = (event) => {
                event.preventDefault();
                resolve(null);
              };
            });
          const db = await openExisting(name);
          if (db === null) return 0;
          try {
            if (!db.objectStoreNames.contains(s)) return 0;
            return await new Promise<number>((resolve, reject) => {
              const os = db.transaction(s, 'readonly').objectStore(s);
              const request = t === null ? os.count() : os.getAll();
              request.onsuccess = () =>
                resolve(
                  t === null
                    ? (request.result as number)
                    : (request.result as { title?: unknown }[]).filter((r) => r.title === t).length,
                );
              request.onerror = () => reject(request.error);
            });
          } finally {
            db.close();
          }
        },
        [schema.name, store, title] as const,
      );
    },
    async keys(schema, store) {
      const page = await world.blank();
      return page.evaluate(
        async ([name, s]) => {
          // Opens the database where it exists; never creates it.
          const openExisting = (n: string): Promise<IDBDatabase | null> =>
            new Promise((resolve) => {
              const request = indexedDB.open(n);
              request.onupgradeneeded = (event) => {
                if (event.oldVersion === 0) (request.transaction as IDBTransaction).abort();
              };
              request.onsuccess = () => resolve(request.result);
              request.onerror = (event) => {
                event.preventDefault();
                resolve(null);
              };
            });
          const db = await openExisting(name);
          if (db === null) return [];
          try {
            if (!db.objectStoreNames.contains(s)) return [];
            return await new Promise<string[]>((resolve, reject) => {
              const request = db.transaction(s, 'readonly').objectStore(s).getAllKeys();
              request.onsuccess = () => resolve(request.result.map((k) => String(k)));
              request.onerror = () => reject(request.error);
            });
          } finally {
            db.close();
          }
        },
        [schema.name, store] as const,
      );
    },
    async contextMade(context: BrowserContext) {
      // The page says when a removal has failed as step 41 asked: the fault is used up.
      await context.exposeBinding(REMOVAL_FAILED_BINDING, () => {
        removingFails = false;
      });
    },
    pageState(): Partial<StandInStates> {
      return { storageFaults: { refused, removingFails, unreadable } };
    },
  };
}

// --- step 36: the places of a table as the app would have saved them ------------------------------

/** One row of step 18's table, by its columns; a cell left empty is absent (openspec/STEPS.md 6.2). */
export type PlaceRow = Readonly<Record<string, string>>;

const PLACE_COLUMNS = new Set([
  'osm',
  'lat',
  'lon',
  'key',
  'value',
  'type',
  'name',
  'street',
  'housenumber',
  'city',
  'county',
  'state',
  'countrycode',
  'extent',
]);

/** The rows of a step-18 table: an empty cell leaves the field out, `<empty>` is an empty string and
 *  `<blank>` two spaces. Throws on an unknown column and on a row without `osm`, `lat` or `lon`. */
export function placeRows(table: readonly (readonly string[])[]): PlaceRow[] {
  const [header, ...rows] = table;
  if (header === undefined) throw new Error('the places have no header row');
  for (const column of header) {
    if (!PLACE_COLUMNS.has(column)) throw new Error(`the places have an unknown column \`${column}\` (step 18)`);
  }
  for (const required of ['osm', 'lat', 'lon']) {
    if (!header.includes(required)) throw new Error(`the places have no column \`${required}\` (step 18)`);
  }
  return rows.map((cells) => {
    const row: Record<string, string> = {};
    header.forEach((column, i) => {
      const cell = cells[i] ?? '';
      if (cell === '') return;
      row[column] = cell === '<empty>' ? '' : cell === '<blank>' ? '  ' : cell;
    });
    return row;
  });
}

/** A place as the app keeps it (`Place` of D4.4), without the app's code. */
export interface TablePlace {
  readonly id: string;
  readonly title: string;
  readonly line: string;
  readonly position: LatLon;
  readonly extent: readonly [west: number, north: number, east: number, south: number] | null;
}

/** The places of an answer that FIND-4 keeps, in the rows' order, with their titles and second lines as
 *  FIND-4 writes them: the harness's own reading of FIND-4, for stored data only.
 *
 *  - The title is the name; without a name (absent, empty or blank), the street and the house number joined
 *    by a space, or the street alone. A row without either is dropped, and so is one beyond the latitude
 *    limit (EARTH-2).
 *  - The line is `<kind> · <place>, <region>, <country code>` with the missing parts left out: the kind is
 *    `address` for a house number without a name, `street` for a street without a name, else `value` with
 *    `_` as spaces (`key` where the value is `yes`); the place is `city`, else `county`; the region `state`.
 *  - The map object is `osm` (`N`, `W` or `R` and its number). */
export function placesOfRows(rows: readonly PlaceRow[]): TablePlace[] {
  const out: TablePlace[] = [];
  for (const row of rows) {
    const id = row.osm ?? '';
    if (!/^[NWR]\d+$/.test(id)) throw new Error(`\`${id}\` is no map object (step 18: N, W or R and its id)`);
    const lat = Number(row.lat);
    const lon = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error(`the place ${id} has no position`);
    const present = (field: string): string | null => {
      const value = row[field];
      return value === undefined || value.trim() === '' ? null : value;
    };
    const name = present('name');
    const street = present('street');
    const number = present('housenumber');
    const title = name ?? (street === null ? null : number === null ? street : `${street} ${number}`);
    if (title === null || Math.abs(lat) > MAX_LATITUDE) continue;
    let kind: string | null;
    if (name === null) kind = number === null ? 'street' : 'address';
    else {
      const value = present('value');
      kind = value === 'yes' ? present('key') : value;
      if (kind !== null) kind = kind.replaceAll('_', ' ');
    }
    const parts = [present('city') ?? present('county'), present('state'), present('countrycode')].filter(
      (p): p is string => p !== null,
    );
    const where = parts.join(', ');
    const line = kind === null ? where : where === '' ? kind : `${kind} · ${where}`;
    let extent: TablePlace['extent'] = null;
    if (row.extent !== undefined) {
      const e = row.extent.split(',').map((p) => Number(p.trim()));
      if (e.length !== 4 || e.some((n) => !Number.isFinite(n)))
        throw new Error(`the extent of ${id} is not four numbers`);
      extent = [e[0] as number, e[1] as number, e[2] as number, e[3] as number];
    }
    out.push({ id, title, line, position: { lat, lon }, extent });
  }
  return out;
}

/** The text of a saved answer's key (`answerKey` of D4.6: the bias, `|`, the text), checked against the key
 *  that `answerKey` gives for that text and bias; null for a key of another form. */
export function answerText(key: string, answerKey: (normalisedQuery: string, bias: LatLon) => string): string | null {
  const bar = key.indexOf('|');
  if (bar < 0) return null;
  const [lat, lon] = key.slice(0, bar).split(',').map(Number);
  const text = key.slice(bar + 1);
  if (lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return answerKey(text, { lat, lon }) === key ? text : null;
}

/** Step 258: `Generated place 1` to `n` at 46.0° N, 8.0° E, each a map object of its own, and answers without
 *  places to `generated 1` to `n` at the bias 46.8, 8.2; number 1 saved longest ago, each next one 1 s later,
 *  the last one at `newestAt`. The ids lie far beyond those that scenarios write. */
export function generatedPlaces(n: number, newestAt: Instant): (TablePlace & { readonly savedAt: Instant })[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `N${9_000_000_000 + i + 1}`,
    title: `Generated place ${i + 1}`,
    line: '',
    position: { lat: 46.0, lon: 8.0 },
    extent: null,
    savedAt: newestAt - (n - 1 - i) * 1000,
  }));
}

export function generatedAnswers(
  n: number,
  newestAt: Instant,
): { readonly text: string; readonly receivedAt: Instant }[] {
  return Array.from({ length: n }, (_, i) => ({
    text: `generated ${i + 1}`,
    receivedAt: newestAt - (n - 1 - i) * 1000,
  }));
}
