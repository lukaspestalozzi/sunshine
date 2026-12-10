/** Production storage: `localStorage` for the settings document, IndexedDB for saved places. */
import type { KeyValueStore } from '../storage';

/**
 * Every call goes to `window.localStorage` anew: reading the property itself throws a SecurityError
 * where the browser blocks site data, and the settings store handles that as refused storage.
 */
export const browserKeyValueStore: KeyValueStore = {
  get: (key) => window.localStorage.getItem(key),
  set: (key, value) => window.localStorage.setItem(key, value),
  remove: (key) => window.localStorage.removeItem(key),
};

export const browserIndexedDb = (): IDBFactory => window.indexedDB;
