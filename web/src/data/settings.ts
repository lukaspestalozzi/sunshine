// The store of the settings and of the kept state (CFG-1, STATE-3, STATE-4, KEEP-1; D4.6).
//
// The values are read once, when the store is built, before the first map frame (STATE-4): each from
// its own localStorage entry (`settings-format.ts`), so that a value that is missing or invalid falls
// back to its default on its own, and storage that cannot be read gives every default. A change is
// saved at once, in its own entry. Where the browser refuses storage, the store works the same from
// memory and saves nothing (`unsaved`); a write that fails changes nothing that the app shows. Stored
// values never throw: the store never stops the app from starting.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { KeyValue } from '../platform/types.ts';
import { fromEntries, type Kept, SETTING_OPTIONS, type Settings, STORAGE_KEYS, toEntries } from './settings-format.ts';

export interface SettingsStore {
  readonly values: ReadonlySignal<Settings>;
  readonly kept: ReadonlySignal<Kept>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  keep<K extends keyof Kept>(key: K, value: Kept[K]): void;
  /** True where the browser refuses storage: everything works, nothing is saved (STATE-4). */
  readonly unsaved: boolean;
}

export function createSettingsStore(ctx: AppContext): SettingsStore {
  return settingsStoreOver(ctx.platform.kv);
}

/** The store over the site's storage. Exported for the unit tests. */
export function settingsStoreOver(kv: KeyValue): SettingsStore {
  const read = readAll(kv);
  const values = signal<Settings>(read.settings);
  const kept = signal<Kept>(read.kept);
  const unsaved = !kv.available;

  const save = (entries: Record<string, string>): void => {
    if (unsaved) return;
    for (const [key, text] of Object.entries(entries)) kv.set(key, text);
  };

  return {
    values,
    kept,
    unsaved,
    set<K extends keyof Settings>(key: K, value: Settings[K]): void {
      const options: readonly Settings[K][] = SETTING_OPTIONS[key];
      if (!options.includes(value)) throw new RangeError(`${String(value)} is no value of the setting ${key}`);
      if (values.value[key] !== value) values.value = { ...values.value, [key]: value };
      // Saved also when it is unchanged: the stored entry may still hold an invalid text.
      save(toEntries({ [key]: value } as Partial<Settings>, {}));
    },
    keep<K extends keyof Kept>(key: K, value: Kept[K]): void {
      if (!sameKept(kept.value[key], value)) kept.value = { ...kept.value, [key]: value };
      save(toEntries({}, { [key]: value } as Partial<Kept>));
    },
  };
}

/** Every entry of the settings and the kept state, each read on its own; nothing throws (STATE-4). */
function readAll(kv: KeyValue): { settings: Settings; kept: Kept } {
  const entries: Record<string, string | null> = {};
  if (kv.available) {
    for (const key of STORAGE_KEYS) {
      let text: string | null = null;
      try {
        text = kv.get(key);
      } catch {
        text = null;
      }
      entries[key] = text;
    }
  }
  return fromEntries(entries);
}

function sameKept(a: Kept[keyof Kept], b: Kept[keyof Kept]): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  return a.lat === b.lat && a.lon === b.lon && a.zoom === b.zoom;
}
