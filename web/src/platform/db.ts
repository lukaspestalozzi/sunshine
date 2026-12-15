// Saved places and answers in IndexedDB (D1, D5.1): a thin wrapper. Every promise is tracked by
// Busy, and none rejects: a failure reads as nothing and writes as `false` (STATE-4).

import type { Busy, Database, Db, DbSchema } from './types.ts';

export interface DbHost {
  /** Called for every use, because reading `indexedDB` itself may throw. */
  indexedDB(): IDBFactory;
  /** The key range of every string that starts with `prefix`. */
  prefixRange(prefix: string): IDBKeyRange;
}

export function createDatabase(busy: Busy, host: DbHost): Database {
  return {
    open(schema: DbSchema): Promise<Db | null> {
      return busy.during(
        'storage: open',
        new Promise<Db | null>((resolve) => {
          try {
            const request = host.indexedDB().open(schema.name, schema.version);
            request.onupgradeneeded = () => upgrade(request, schema);
            request.onsuccess = () => resolve(wrap(busy, host, request.result));
            request.onerror = (event) => {
              event.preventDefault?.();
              resolve(null);
            };
            request.onblocked = () => resolve(null);
          } catch {
            resolve(null);
          }
        }),
      );
    },
  };
}

function upgrade(request: IDBOpenDBRequest, schema: DbSchema): void {
  const db = request.result;
  for (const s of schema.stores) {
    const store = db.objectStoreNames.contains(s.name)
      ? request.transaction!.objectStore(s.name)
      : db.createObjectStore(s.name, { keyPath: s.keyPath });
    for (const index of s.indexes) {
      if (!store.indexNames.contains(index.name)) {
        store.createIndex(index.name, index.keyPath, { unique: false, multiEntry: index.multiEntry === true });
      }
    }
  }
}

function wrap(busy: Busy, host: DbHost, db: IDBDatabase): Db {
  /** Runs `work` in one transaction. Resolves with its result when the transaction is complete, with
   *  `fallback` when anything fails or the transaction is aborted. */
  const inTransaction = <T>(
    label: string,
    stores: readonly string[],
    mode: IDBTransactionMode,
    fallback: T,
    work: (tx: IDBTransaction, result: (value: T) => void) => void,
  ): Promise<T> =>
    busy.during(
      `storage: ${label}`,
      new Promise<T>((resolve) => {
        try {
          const tx = db.transaction([...stores], mode);
          let value = fallback;
          tx.oncomplete = () => resolve(value);
          tx.onabort = () => resolve(fallback);
          // A failed request fails the whole transaction: all or nothing.
          tx.onerror = (event) => {
            event.preventDefault?.();
            try {
              tx.abort();
            } catch {
              // The transaction has ended already.
            }
          };
          try {
            work(tx, (v) => {
              value = v;
            });
          } catch {
            try {
              tx.abort();
            } catch {
              // The transaction has ended already.
            }
            resolve(fallback);
          }
        } catch {
          resolve(fallback);
        }
      }),
    );

  return {
    get<T>(store: string, key: string): Promise<T | undefined> {
      return inTransaction<T | undefined>('get', [store], 'readonly', undefined, (tx, result) => {
        const request = tx.objectStore(store).get(key);
        request.onsuccess = () => result(request.result as T | undefined);
      });
    },
    byIndex<T>(store: string, index: string, prefix: string, limit: number): Promise<T[]> {
      return inTransaction<T[]>('index', [store], 'readonly', [], (tx, result) => {
        const found: T[] = [];
        const seen = new Set<string>();
        result(found);
        if (limit <= 0) return;
        const request = tx.objectStore(store).index(index).openCursor(host.prefixRange(prefix));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          // A record with several keys in a multi-entry index comes once per key.
          const id = JSON.stringify(cursor.primaryKey);
          if (!seen.has(id)) {
            seen.add(id);
            found.push(cursor.value as T);
          }
          if (found.length < limit) cursor.continue();
        };
      });
    },
    put(store: string, values: readonly unknown[]): Promise<boolean> {
      return inTransaction('put', [store], 'readwrite', false, (tx, result) => {
        const s = tx.objectStore(store);
        for (const value of values) s.put(value);
        result(true);
      });
    },
    clear(stores: readonly string[]): Promise<boolean> {
      return inTransaction('clear', stores, 'readwrite', false, (tx, result) => {
        for (const store of stores) tx.objectStore(store).clear();
        result(true);
      });
    },
    count(store: string): Promise<number> {
      return inTransaction('count', [store], 'readonly', 0, (tx, result) => {
        const request = tx.objectStore(store).count();
        request.onsuccess = () => result(request.result);
      });
    },
    all<T>(store: string): Promise<T[]> {
      return inTransaction<T[]>('all', [store], 'readonly', [], (tx, result) => {
        const request = tx.objectStore(store).getAll();
        request.onsuccess = () => result(request.result as T[]);
      });
    },
    trim(store: string, index: string, keep: number): Promise<string[] | null> {
      return inTransaction<string[] | null>('trim', [store], 'readwrite', null, (tx, result) => {
        const s = tx.objectStore(store);
        const removed: string[] = [];
        result(removed);
        const counting = s.count();
        counting.onsuccess = () => {
          let excess = counting.result - Math.max(0, keep);
          if (excess <= 0) return;
          // The index's order: the oldest first; records with the same key by their primary key.
          const request = s.index(index).openCursor();
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) return;
            removed.push(String(cursor.primaryKey));
            cursor.delete();
            excess--;
            if (excess > 0) cursor.continue();
          };
        };
      });
    },
  };
}
