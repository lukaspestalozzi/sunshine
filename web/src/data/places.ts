// Saved places and answers in IndexedDB (FIND-5, CFG-2; D4.6): the store over `platform.db` with
// the records and the database of `places-format.ts`.
//
// - Every result of an answer is saved as a place, once per map object (its id), and every answer is
//   saved, empty ones included. Saving a place again makes it new: its `savedAt` is the answer's.
// - At most 20 000 places and 20 000 answers are kept; beyond that the ones saved longest ago go, by
//   the indexes `savedAt` and `receivedAt` (FIND-5).
// - Matching (FIND-5): the places with a word that starts the longest typed word, by the words of the
//   index `words`, then those of them whose words each typed word starts. The store keeps the saved
//   places in memory, with their words in order, from the first use on: so a changed text is matched
//   within a frame also among 20 000 places (BUDGET-4), and the database is read once per page load.
//   Every change that the store makes to the database it makes to the copy as well.
// - Where the browser refuses storage, nothing is saved and nothing is found, and clearing succeeds:
//   the website works without saving (STATE-4). A read that fails finds nothing; a write that fails
//   leaves the copy as the database is.
// - Calls run one after the other, in the order in which they were made, so that a match never sees
//   half of a saved answer.
// - The recent entries of the search (FIND-8, `recent-format.ts`) are kept with them, as saved places
//   are (KEEP-1): in the site's persistent storage, one localStorage entry read when the store is built
//   and written at every change; `Clear saved places` removes them with the places and answers, and only
//   when those were removed (CFG-2). Where the browser refuses storage they live in memory only.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { distanceMetres } from '../core/earth.ts';
import type { Place } from '../core/search.ts';
import type { Instant, LatLon } from '../core/types.ts';
import type { Db } from '../platform/types.ts';
import { fold, PLACE_DB, type SavedAnswer, type SavedPlace, savedPlace, titleWords } from './places-format.ts';
import { parseRecent, RECENT_KEY, type RecentEntry, recentText, withRecorded } from './recent-format.ts';

export interface PlaceStore {
  /** FIND-5, by the index on words. Added by package 24: with `near`, the `limit` matches nearest to it,
   *  the nearest first (FIND-4: the saved matches are sorted by distance); ties by title, then id. */
  matching(typed: string, limit: number, near?: LatLon): Promise<SavedPlace[]>;
  /** The saved answer of a key with its places, in the answer's order; a place removed since is left out. */
  answer(key: string): Promise<{ answer: SavedAnswer; places: SavedPlace[] } | null>;
  saveAnswer(key: string, places: readonly Place[], receivedAt: Instant): Promise<void>;
  /** CFG-2, step 41: the places, the answers and the recent entries. */
  clear(): Promise<{ ok: boolean }>;
  /** FIND-8: the recent entries, the most recent first. */
  readonly recent: ReadonlySignal<readonly RecentEntry[]>;
  /** FIND-8: records an entry (the caller leaves out coordinates and empty texts). */
  remember(entry: RecentEntry): void;
  counts(): Promise<{ places: number; answers: number }>;
}

/** FIND-5: at most this many places and this many answers are kept. */
export const MAX_SAVED = 20_000;

export function createPlaceStore(ctx: AppContext): PlaceStore {
  const platform = ctx.platform;
  const kv = platform.kv;
  const recent = signal<readonly RecentEntry[]>(kv.available ? parseRecent(kv.get(RECENT_KEY)) : []);
  let opening: Promise<Db | null> | null = null;
  const open = (): Promise<Db | null> => {
    opening ??= platform.db.open(PLACE_DB).catch(() => null);
    return opening;
  };

  /** The saved places in memory; null until the first read, and again after a trim that failed. */
  let copy: PlaceIndex | null = null;
  const loaded = async (db: Db): Promise<PlaceIndex> => {
    if (copy !== null) return copy;
    const records = await readAll(db);
    const index = new PlaceIndex();
    for (const record of records) index.add(record);
    copy = index;
    return index;
  };

  // One call after the other (see above). A call that throws leaves the queue going.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(label: string, work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work, work);
    queue = run.catch(() => undefined);
    return platform.busy.during(`places: ${label}`, run);
  };

  return {
    matching(typed, limit, near) {
      return serial('matching', async () => {
        const db = await open();
        if (db === null) return [];
        return (await loaded(db)).matching(typed, limit, near);
      });
    },

    answer(key) {
      return serial('answer', async () => {
        const db = await open();
        if (db === null) return null;
        const answer = await db.get<SavedAnswer>('answers', key);
        if (!isAnswer(answer)) return null;
        const index = await loaded(db);
        const places: SavedPlace[] = [];
        for (const id of answer.placeIds) {
          const place = index.get(id);
          if (place !== undefined) places.push(place);
        }
        return { answer, places };
      });
    },

    saveAnswer(key, places, receivedAt) {
      return serial('save', async () => {
        const db = await open();
        if (db === null) return;
        const records: SavedPlace[] = [];
        const ids = new Set<string>();
        for (const place of places) {
          if (ids.has(place.id)) continue;
          ids.add(place.id);
          records.push(savedPlace(place, receivedAt));
        }
        const answer: SavedAnswer = { key, receivedAt, placeIds: records.map((p) => p.id) };
        if (records.length > 0 && (await db.put('places', records))) {
          for (const record of records) copy?.add(record);
        }
        await db.put('answers', [answer]);
        const removed = await trim(db, 'places', 'savedAt');
        if (removed === null) copy = null;
        else for (const id of removed) copy?.remove(id);
        await trim(db, 'answers', 'receivedAt');
      });
    },

    clear() {
      return serial('clear', async () => {
        const db = await open();
        const ok = db === null ? true : await db.clear(['places', 'answers']);
        if (!ok) return { ok };
        if (copy !== null) copy = new PlaceIndex();
        recent.value = [];
        const removed = kv.available ? kv.remove(RECENT_KEY) : true;
        return { ok: removed };
      });
    },

    recent,

    remember(entry) {
      const list = withRecorded(recent.peek(), entry);
      recent.value = list;
      if (kv.available) kv.set(RECENT_KEY, recentText(list));
    },

    counts() {
      return serial('counts', async () => {
        const db = await open();
        if (db === null) return { places: 0, answers: 0 };
        return { places: await db.count('places'), answers: await db.count('answers') };
      });
    },
  };
}

/** Every saved place; none where the read fails. */
async function readAll(db: Db): Promise<readonly SavedPlace[]> {
  if (db.all !== undefined) {
    const all = await db.all<unknown>('places');
    return all.filter(isPlace);
  }
  // Without `all`: each place through the index of its words ('' starts every word).
  const all = await db.byIndex<unknown>('places', 'words', '', Number.MAX_SAFE_INTEGER);
  return all.filter(isPlace);
}

/** FIND-5's limit; the primary keys removed, null where it failed. */
async function trim(db: Db, store: 'places' | 'answers', index: string): Promise<readonly string[] | null> {
  if (db.trim === undefined) return [];
  return db.trim(store, index, MAX_SAVED);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPlace(value: unknown): value is SavedPlace {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string') return false;
  const p = value.position;
  return isRecord(p) && typeof p.lat === 'number' && typeof p.lon === 'number';
}

function isAnswer(value: unknown): value is SavedAnswer {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    typeof value.receivedAt === 'number' &&
    Array.isArray(value.placeIds)
  );
}

/** The typed words of FIND-5: the text folded, split at white space. */
export function typedWords(typed: string): string[] {
  return fold(typed)
    .split(/\s+/u)
    .filter((w) => w !== '');
}

/**
 * The saved places in memory with the words of their titles in order (the index `words` of the database,
 * kept beside it). A word is found by its prefix with a binary search.
 */
export class PlaceIndex {
  private readonly byId = new Map<string, { place: SavedPlace; words: readonly string[]; seenIn: number }>();
  /** Counts the matchings: an entry found twice in one (by two of its words) is taken once. */
  private matchings = 0;
  private readonly idsOfWord = new Map<string, Set<string>>();
  /** The keys of `idsOfWord`, sorted by code units, as IndexedDB orders strings. */
  private readonly words: string[] = [];

  get size(): number {
    return this.byId.size;
  }

  get(id: string): SavedPlace | undefined {
    return this.byId.get(id)?.place;
  }

  add(place: SavedPlace): void {
    this.remove(place.id);
    this.distances.delete(place.id);
    // The record's own words, as the index `words` holds them; a record without them gets its title's.
    const words =
      Array.isArray(place.words) && place.words.every((w) => typeof w === 'string')
        ? place.words
        : titleWords(place.title);
    this.byId.set(place.id, { place, words, seenIn: 0 });
    for (const word of new Set(words)) {
      let ids = this.idsOfWord.get(word);
      if (ids === undefined) {
        ids = new Set();
        this.idsOfWord.set(word, ids);
        this.words.splice(lowerBound(this.words, word), 0, word);
      }
      ids.add(place.id);
    }
  }

  remove(id: string): void {
    const entry = this.byId.get(id);
    if (entry === undefined) return;
    this.byId.delete(id);
    for (const word of new Set(entry.words)) {
      const ids = this.idsOfWord.get(word);
      if (ids === undefined) continue;
      ids.delete(id);
      if (ids.size > 0) continue;
      this.idsOfWord.delete(word);
      const at = lowerBound(this.words, word);
      if (this.words[at] === word) this.words.splice(at, 1);
    }
  }

  /** FIND-5: every typed word starts a word of the title, in any order, ignoring case and accents. */
  matching(typed: string, limit: number, near?: LatLon): SavedPlace[] {
    const wanted = typedWords(typed);
    if (wanted.length === 0 || limit <= 0) return [];
    // The longest typed word finds the fewest candidates by its prefix.
    const key = wanted.reduce((a, b) => (b.length > a.length ? b : a));
    // The other typed words, which a candidate's words must start as well; the key word starts them all.
    const others = wanted.filter((w) => w !== key);
    const found: SavedPlace[] = [];
    const mark = ++this.matchings;
    for (let i = lowerBound(this.words, key); i < this.words.length; i++) {
      const word = this.words[i] as string;
      if (!word.startsWith(key)) break;
      for (const id of this.idsOfWord.get(word) ?? []) {
        const entry = this.byId.get(id);
        if (entry === undefined || entry.seenIn === mark) continue;
        entry.seenIn = mark;
        if (others.every((w) => entry.words.some((t) => t.startsWith(w)))) found.push(entry.place);
      }
    }
    if (near === undefined) return found.slice(0, limit);
    return this.nearest(found, limit, near);
  }

  /** The distances from the last centre asked for, by id: a changed text is matched around the same centre. */
  private distances = new Map<string, number>();
  private distancesFrom: LatLon | null = null;

  /** The `limit` places nearest to `near`, the nearest first; ties by title, then by id. */
  private nearest(places: readonly SavedPlace[], limit: number, near: LatLon): SavedPlace[] {
    if (this.distancesFrom?.lat !== near.lat || this.distancesFrom.lon !== near.lon) {
      this.distances = new Map();
      this.distancesFrom = { lat: near.lat, lon: near.lon };
    }
    type Ranked = { readonly place: SavedPlace; readonly d: number };
    const before = (a: Ranked, b: Ranked): boolean =>
      a.d < b.d ||
      (a.d === b.d && (a.place.title < b.place.title || (a.place.title === b.place.title && a.place.id < b.place.id)));
    const best: Ranked[] = [];
    for (const place of places) {
      let d = this.distances.get(place.id);
      if (d === undefined) {
        d = distanceMetres(near, place.position);
        this.distances.set(place.id, d);
      }
      const last = best[best.length - 1];
      if (best.length >= limit && last !== undefined && last.d < d) continue;
      const entry = { place, d };
      if (best.length >= limit && last !== undefined && !before(entry, last)) continue;
      let at = best.length;
      while (at > 0 && before(entry, best[at - 1] as Ranked)) at--;
      best.splice(at, 0, entry);
      if (best.length > limit) best.pop();
    }
    return best.map((e) => e.place);
  }
}

/** The first index whose word is not before `word`. */
function lowerBound(words: readonly string[], word: string): number {
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((words[mid] as string) < word) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
