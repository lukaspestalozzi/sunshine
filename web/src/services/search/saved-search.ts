/**
 * Saved places and saved answers (SRCH-20, SRCH-21, SRCH-29, WEB-10): the browser's store and the
 * index in memory that the search reads. Everything saved is loaded once per launch, in the
 * background; an answer is added to memory only when the store has kept it, so that a browser that
 * refuses storage leaves the search without saved places and saved answers (WEB-10).
 */
import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { LatLon } from '../../core/geo';
import type { Entry, SavedAnswerRecord, SavedPlaceRecord } from '../../core/search';
import { SavedIndex } from '../../core/search';
import type { PlacesStore } from '../../ports/storage';

export interface SavedSearch {
  /** Counts every change of what is held, so that shown saved matches follow it. */
  readonly version: ReadonlySignal<number>;
  /** Resolves when the saved data of earlier launches are held. */
  readonly loaded: Promise<void>;
  /** SRCH-19. */
  matches(text: string, crosshair: LatLon): Entry[];
  /** SRCH-21: the entries of a saved answer younger than `reuseMs`, or null. */
  reusable(text: string, rounded: LatLon, now: number, reuseMs: number, crosshair: LatLon): Entry[] | null;
  /** SRCH-20: keeps the answer and its places; never rejects. */
  save(answer: SavedAnswerRecord, places: readonly SavedPlaceRecord[]): Promise<void>;
  /** SRCH-29: removes every saved place and answer. */
  clear(): Promise<'cleared' | 'failed'>;
}

export function createSavedSearch(store: PlacesStore): SavedSearch {
  const index = new SavedIndex();
  const version = signal(0);
  // What this launch saved or cleared before the load arrived wins over the loaded copies.
  const savedNow = new Set<string>();
  let clearedBeforeLoad = false;
  let isLoaded = false;

  const loaded = store.load().then((data) => {
    isLoaded = true;
    if (clearedBeforeLoad) return;
    index.add(
      data.places.filter((p) => !savedNow.has(`p:${p.key}`)),
      data.answers.filter((a) => !savedNow.has(`a:${a.text}|${a.lat}|${a.lon}`)),
    );
    version.value++;
  });

  return {
    version,
    loaded,
    matches: (text, crosshair) => index.matches(text, crosshair),
    reusable: (text, rounded, now, reuseMs, crosshair) => index.reusable(text, rounded, now, reuseMs, crosshair),
    async save(answer, places) {
      const kept = await store.saveAnswer(answer, places);
      if (!kept) return;
      if (!isLoaded) {
        for (const p of places) savedNow.add(`p:${p.key}`);
        savedNow.add(`a:${answer.text}|${answer.lat}|${answer.lon}`);
      }
      index.add(places, [answer]);
      version.value++;
    },
    async clear() {
      const result = await store.clear();
      if (result === 'cleared') {
        if (!isLoaded) clearedBeforeLoad = true;
        index.clear();
        version.value++;
      }
      return result;
    },
  };
}
