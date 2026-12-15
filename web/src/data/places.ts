// Saved places and answers in IndexedDB (FIND-5, CFG-2; D4.6). A typed stub: package 24 writes the
// store over `platform.db` with `places-format.ts`.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { AppContext } from '../app/context.ts';
import type { Place } from '../core/search.ts';
import type { Instant } from '../core/types.ts';
import type { SavedAnswer, SavedPlace } from './places-format.ts';

export interface PlaceStore {
  /** FIND-5, by the index on words. */
  matching(typed: string, limit: number): Promise<SavedPlace[]>;
  answer(key: string): Promise<{ answer: SavedAnswer; places: SavedPlace[] } | null>;
  saveAnswer(key: string, places: readonly Place[], receivedAt: Instant): Promise<void>;
  /** CFG-2, step 41. */
  clear(): Promise<{ ok: boolean }>;
  counts(): Promise<{ places: number; answers: number }>;
}

/** Inert: nothing is saved and nothing is found. */
export function createPlaceStore(ctx: AppContext): PlaceStore {
  return {
    matching: () => Promise.resolve([]),
    answer: () => Promise.resolve(null),
    saveAnswer: () => Promise.resolve(),
    clear: () => Promise.resolve({ ok: false }),
    counts: () => Promise.resolve({ places: 0, answers: 0 }),
  };
}
