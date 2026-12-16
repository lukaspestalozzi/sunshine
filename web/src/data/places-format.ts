// Saved places and saved answers: the records of the database and their keys (FIND-5, CFG-2; D4.6).
// Pure; the store (`places.ts`) and the scenario harness read and write IndexedDB with it.

import type { Place } from '../core/search.ts';
import type { Instant, LatLon } from '../core/types.ts';

export interface SavedPlace extends Place {
  readonly savedAt: Instant;
  /** words of the title, folded (FIND-5) */
  readonly words: readonly string[];
}

export interface SavedAnswer {
  readonly key: string;
  readonly receivedAt: Instant;
  readonly placeIds: readonly string[];
}

/** The key of the saved answer to a text at a bias (FIND-5 "the same text and bias"): the bias as NETW-7
 *  rounds it, to one decimal, then the text as NETW-7 sends it: `46.7,7.9|eiger`. */
export function answerKey(normalisedQuery: string, bias: LatLon): string {
  return `${tenths(bias.lat)},${tenths(bias.lon)}|${normalisedQuery}`;
}

function tenths(degrees: number): string {
  const rounded = Math.round(degrees * 10) / 10;
  // No "-0.0": both zeros are one bias.
  return (rounded === 0 ? 0 : rounded).toFixed(1);
}

/** The database as data, read by the app's wrapper and by the harness's writer alike.
 *
 *  `places` holds `SavedPlace` records by their `id`; its index `words` has one entry per word of a place
 *  (FIND-5: the places with a word that starts with a typed word), its index `savedAt` orders them by age
 *  (FIND-5: the ones saved longest ago are removed). `answers` holds `SavedAnswer` records by their `key`;
 *  its index `receivedAt` orders them by age. */
export const PLACE_DB: {
  readonly name: 'sunshine';
  readonly version: 1;
  readonly stores: readonly {
    readonly name: 'places' | 'answers';
    readonly keyPath: string;
    readonly indexes: readonly { name: string; keyPath: string; multiEntry?: boolean }[];
  }[];
} = {
  name: 'sunshine',
  version: 1,
  stores: [
    {
      name: 'places',
      keyPath: 'id',
      indexes: [
        { name: 'words', keyPath: 'words', multiEntry: true },
        { name: 'savedAt', keyPath: 'savedAt' },
      ],
    },
    { name: 'answers', keyPath: 'key', indexes: [{ name: 'receivedAt', keyPath: 'receivedAt' }] },
  ],
};

/** Case and accents (FIND-4, FIND-5): the text in lower case and without its accents, whatever the device's
 *  language (PRIN-7). Letters that are no accented letters stay (`ß`, `æ`). */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .normalize('NFC');
}

/** The words of a title for the index `words`: folded, each once, in the title's order.
 *
 *  A word is what stands between white space (`saint-luc`, `l'aiguille`) and also each run of letters and
 *  digits in it (`saint`, `luc`, `l`, `aiguille`), so that the index finds a place whichever of the two a
 *  typed word starts. Whether a place found this way matches is `matchesTyped`'s to say (D4.4). */
export function titleWords(title: string): string[] {
  const words = new Set<string>();
  for (const token of fold(title).split(/\s+/u)) {
    if (token !== '') words.add(token);
    for (const run of token.match(/[\p{L}\p{N}]+/gu) ?? []) words.add(run);
  }
  return [...words];
}

/** The record of a place saved at `savedAt`. */
export function savedPlace(place: Place, savedAt: Instant): SavedPlace {
  return {
    id: place.id,
    title: place.title,
    line: place.line,
    position: { lat: place.position.lat, lon: place.position.lon },
    extent: place.extent === null ? null : [place.extent[0], place.extent[1], place.extent[2], place.extent[3]],
    savedAt,
    words: titleWords(place.title),
  };
}
