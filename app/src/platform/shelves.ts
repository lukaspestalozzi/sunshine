import type { Shelf, Shelves } from './port';

/** The website before this one used the name without the number, and what it stored may still be there (AD-10). */
const DATABASE = 'sunshine2:shelves';
const NAMES: readonly Shelf[] = ['places', 'answers', 'recent'];
/** So many rows come in one piece: with 20 000 at once, Firefox stands still for 50 ms and more. */
const PIECE = 1000;

/** A text with its key. The database numbers the rows, so that the one with the lowest number was put there first. */
interface Row {
  readonly key: string;
  readonly text: string;
}

/**
 * The website's shelves, in the browser's own database. A browser may refuse it or lose it, or have no room left. Then
 * nothing is kept, and the website works without it (STATE-4).
 */
export function browserShelves(): Shelves {
  let opened: Promise<IDBDatabase> | undefined;
  const forget = () => {
    opened = undefined;
  };
  const database = () => {
    if (!opened) {
      opened = open(forget);
      opened.catch(forget);
    }
    return opened;
  };
  /** What `use` gives once the browser has all of it, or null when the browser fails. */
  const attempt = async <T>(mode: IDBTransactionMode, shelf: Shelf, use: (rows: IDBObjectStore) => Promise<T>): Promise<T | null> => {
    try {
      const transaction = (await database()).transaction(shelf, mode);
      const [value] = await Promise.all([use(transaction.objectStore(shelf)), endOf(transaction)]);
      return value;
    } catch (error) {
      if (error instanceof DOMException) return null;
      throw error;
    }
  };
  return {
    all: async (shelf) => {
      const pieces = await attempt('readonly', shelf, async (all) => {
        const numbers = await resultOf(all.getAllKeys());
        const firsts = numbers.filter((_, i) => i % PIECE === 0);
        return Promise.all(firsts.map((first) => resultOf<Row[]>(all.getAll(IDBKeyRange.lowerBound(first), PIECE))));
      });
      return pieces?.flat().map(({ text }) => text) ?? [];
    },
    get: async (shelf, key) => {
      const row = await attempt('readonly', shelf, (all) => resultOf<Row | undefined>(all.index('key').get(key)));
      return row?.text ?? null;
    },
    put: (shelf, limit, rows) => {
      attempt('readwrite', shelf, async (all) => {
        for (const [key, text] of rows) {
          const before = await resultOf(all.index('key').getKey(key));
          if (before !== undefined) all.delete(before);
          all.add({ key, text } satisfies Row);
        }
        const more = (await resultOf(all.count())) - limit;
        if (more > 0) all.delete(IDBKeyRange.upperBound((await resultOf(all.getAllKeys(null, more))).at(-1)));
      });
    },
    clear: async () => {
      try {
        await resultOf(factory().deleteDatabase(DATABASE));
        return true;
      } catch (error) {
        if (error instanceof DOMException) return false;
        throw error;
      }
    },
  };
}

/** A browser may give none at all. */
function factory(): IDBFactory {
  if (!window.indexedDB) throw new DOMException('The browser has no database', 'NotSupportedError');
  return window.indexedDB;
}

/** Opens the database. `lost` is called when it can't be used any more. */
async function open(lost: () => void): Promise<IDBDatabase> {
  const request = factory().open(DATABASE, 1);
  request.onupgradeneeded = () => {
    for (const name of NAMES) request.result.createObjectStore(name, { autoIncrement: true }).createIndex('key', 'key', { unique: true });
  };
  const database = await resultOf(request);
  database.onclose = lost;
  // Another tab clears it.
  database.onversionchange = () => {
    database.close();
    lost();
  };
  return database;
}

const resultOf = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const endOf = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
