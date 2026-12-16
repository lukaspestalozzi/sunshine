// Settings and small flags in localStorage (D1, D5.1). Every call is safe where the browser
// refuses storage (STATE-4): reading gives null, writing gives false.

import type { KeyValue } from './types.ts';

const PROBE_KEY = 'sunshine.__probe';

/** `storage` is called for every use, because reading `localStorage` itself may throw. */
export function createKeyValue(storage: () => Storage): KeyValue {
  let available = false;
  try {
    const s = storage();
    s.setItem(PROBE_KEY, '1');
    s.removeItem(PROBE_KEY);
    available = true;
  } catch {
    available = false;
  }
  return {
    available,
    get(key: string): string | null {
      try {
        return storage().getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): boolean {
      try {
        storage().setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    remove(key: string): boolean {
      try {
        storage().removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}
