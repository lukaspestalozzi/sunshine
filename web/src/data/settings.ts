// The store of the settings and of the kept state (CFG-1, STATE-3, STATE-4; D4.6). A typed stub:
// package 22 writes the store over `platform.kv` with `settings-format.ts`.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { DEFAULT_KEPT, DEFAULT_SETTINGS, type Kept, type Settings } from './settings-format.ts';

export interface SettingsStore {
  readonly values: ReadonlySignal<Settings>;
  readonly kept: ReadonlySignal<Kept>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  keep<K extends keyof Kept>(key: K, value: Kept[K]): void;
  /** True where the browser refuses storage: everything works, nothing is saved (STATE-4). */
  readonly unsaved: boolean;
}

/** Inert: every default, and nothing is stored. */
export function createSettingsStore(ctx: AppContext): SettingsStore {
  return {
    values: signal<Settings>({ ...DEFAULT_SETTINGS }),
    kept: signal<Kept>({ ...DEFAULT_KEPT }),
    set(): void {},
    keep(): void {},
    unsaved: false,
  };
}
