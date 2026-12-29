import { computed, effect, type ReadonlySignal, signal, untracked } from '@preact/signals';
import { positionIn } from '../core/coordinates';
import { type Camera, distance, type Position, zoomShowing } from '../core/map';
import type { Port, Shelf } from '../platform/port';
import { asPlace, KnownPlaces, keptPlace, type Place, plain, placesIn, questionFor } from './places';
import { settings } from './settings';
import { isRecord, recordIn } from './stored';
import { camera, viewSize } from './view';

/** Photon is asked for no shorter text, and only when the text has stood for a moment (FIND-2, GEN-3). */
const LEAST_CHARACTERS = 3;
const PAUSE_MS = 400;

/** What is kept at most (FIND-5, FIND-8). */
const LIMITS: Readonly<Record<Shelf, number>> = { places: 20_000, answers: 20_000, recent: 5 };
/** A storage that takes longer holds the search up no more. */
const PATIENCE_MS = 500;
/** Clearing may wait for another tab. */
const CLEARING_MS = 5000;
/** So many kept places are read between two frames. */
const AT_ONCE = 500;

/** A place is seen well at these zooms (FIND-7), and sun and shade show from the lowest one on (OVL-2). */
const CLOSEST = 17;
const FARTHEST = 13;
const FARTHEST_FOR_LARGE = 12;

/** What the list shows: a place, typed coordinates, or a text that was searched before (FIND-4, FIND-6, FIND-8). */
export type Entry = { readonly place: Place } | { readonly coordinates: string; readonly position: Position } | { readonly text: string };
/** Coordinates are never kept (FIND-8). */
type RecentEntry = Exclude<Entry, { readonly coordinates: string }>;

/** What has become of the question for the typed text. */
type Answer = 'none' | 'running' | 'failed' | readonly Place[];

/** The page `Search`: the typed text, what it finds, and what the app keeps of it (section 3.7 of the spec). */
export class Search {
  /** What stands in the field. */
  readonly text = signal('');
  readonly entries: ReadonlySignal<readonly Entry[]>;
  readonly state: ReadonlySignal<'offline' | 'running' | 'failed' | null>;
  /** Whether nothing matches, and nothing more is to come. */
  readonly isNothingFound: ReadonlySignal<boolean>;
  /** The places among the recent entries, the newest first. They are known once what was kept is read. */
  readonly recentPlaces: ReadonlySignal<readonly Place[]>;

  private readonly port: Pick<Port, 'search' | 'shelves' | 'isOnline' | 'trail'>;
  /** The map centre when the page opened (FIND-1). */
  private readonly centre = signal<Position>(camera.peek());
  private readonly answer = signal<Answer>('none');
  private readonly known = signal(new KnownPlaces(LIMITS.places));
  /** The newest first. */
  private readonly recent = signal<readonly RecentEntry[]>([]);
  /** The reading of what was kept, from its first use on. */
  private reading: Promise<void> | undefined;
  private chosen: Entry | undefined;
  /** Asks without waiting for the end of the pause. */
  private ask: (() => void) | undefined;

  constructor(port: Pick<Port, 'search' | 'shelves' | 'isOnline' | 'trail'>) {
    this.port = port;
    const words = computed(() => plain(this.text.value));
    const position = computed(() => positionIn(words.value));
    this.entries = computed(() => {
      if (!words.value) return this.recent.value;
      if (position.value) return [{ coordinates: words.value, position: position.value }];
      const answer = this.answer.value;
      const places = typeof answer === 'string' ? this.known.value.matching(words.value, this.centre.value) : answer;
      return places.map((place) => ({ place }));
    });
    this.state = computed(() => {
      if (!port.isOnline.value) return 'offline';
      return this.answer.value === 'running' || this.answer.value === 'failed' ? this.answer.value : null;
    });
    this.isNothingFound = computed(() => {
      const isOver = !port.isOnline.value || this.answer.value === 'failed' || typeof this.answer.value !== 'string';
      return isOver && words.value !== '' && this.entries.value.length === 0;
    });

    this.recentPlaces = computed(() => this.recent.value.flatMap((entry) => ('place' in entry ? entry.place : [])));

    const isOpen = computed(() => port.trail.steps.value.includes('search'));
    effect(() => {
      if (!isOpen.value) return undefined;
      untracked(() => this.open());
      return () => untracked(() => this.close());
    });
    const question = computed(() => {
      const isAsked = words.value.length >= LEAST_CHARACTERS && !position.value;
      return isAsked ? questionFor(words.value, this.centre.value) : null;
    });
    effect(() => {
      // The page keeps its list while it goes away.
      if (!isOpen.value) return undefined;
      const asked = question.value;
      this.answer.value = 'none';
      if (asked === null || !port.isOnline.value) return undefined;
      const controller = new AbortController();
      const timer = setTimeout(() => this.ask?.(), PAUSE_MS);
      this.ask = () => {
        clearTimeout(timer);
        this.ask = undefined;
        this.find(asked, controller.signal);
      };
      return () => {
        clearTimeout(timer);
        this.ask = undefined;
        controller.abort();
      };
    });
  }

  /** Reads what was kept, once. */
  readKept(): void {
    this.reading ??= this.read();
  }

  /** The user is done typing. */
  askNow(): void {
    this.ask?.();
  }

  metresTo(position: Position): number {
    return distance(this.centre.value, position);
  }

  /** Gives where the map goes for an entry that the user has chosen. A text goes into the field instead (FIND-7, FIND-8). */
  choose(entry: Entry): Camera | null {
    if ('text' in entry) {
      this.text.value = entry.text;
      return null;
    }
    this.chosen = entry;
    const { lat, lon } = 'place' in entry ? entry.place : entry.position;
    return { lat, lon, zoom: zoomFor(entry) };
  }

  /** Removes everything that was kept, and says whether that worked (CFG-2). */
  async clear(): Promise<boolean> {
    // What is still being read would come back.
    await within(CLEARING_MS, this.reading, undefined);
    const isCleared = await within(CLEARING_MS, this.port.shelves.clear(), false);
    if (isCleared) {
      this.known.value = new KnownPlaces(LIMITS.places);
      this.recent.value = [];
    }
    return isCleared;
  }

  private open(): void {
    this.text.value = '';
    this.chosen = undefined;
    this.centre.value = camera.peek();
    this.readKept();
  }

  /** Records the chosen entry, or else the text in the field (FIND-8). */
  private close(): void {
    const text = plain(this.text.peek());
    const entry = this.chosen ?? { text };
    if ('coordinates' in entry || ('text' in entry && (!text || positionIn(text)))) return;
    const all = onTop(this.recent.peek(), entry);
    this.recent.value = all;
    const [newest] = all as [RecentEntry];
    this.port.shelves.put('recent', LIMITS.recent, [[keyOf(newest), JSON.stringify(newest)]]);
  }

  /** Reads what was kept, in pieces, so that the page never waits for it. */
  private async read(): Promise<void> {
    const { shelves } = this.port;
    const recent = (await shelves.all('recent')).flatMap((text) => recentEntry(text) ?? []);
    // Here and below, what has come in the meantime is newer.
    this.recent.value = [...recent, ...this.recent.peek().toReversed()].reduce<readonly RecentEntry[]>(onTop, []);
    const places = await shelves.all('places');
    const known = new KnownPlaces(LIMITS.places);
    for (let i = 0; i < places.length; i += AT_ONCE) {
      known.add(places.slice(i, i + AT_ONCE).flatMap((text) => keptPlace(text) ?? []));
      await new Promise((resolve) => setTimeout(resolve));
    }
    known.add(this.known.peek().all());
    this.known.value = known;
  }

  /** Looks for an answer that was kept, and else asks Photon. */
  private async find(question: string, signal: AbortSignal): Promise<void> {
    const kept = await within(PATIENCE_MS, this.keptAnswer(question), null);
    if (signal.aborted) return;
    if (kept) {
      this.answer.value = kept;
      return;
    }
    this.answer.value = 'running';
    const text = await this.port.search(question, signal).catch((error) => {
      if (signal.aborted) return null;
      throw error;
    });
    if (signal.aborted) return;
    const places = text === null ? null : placesIn(text);
    this.answer.value = places ?? 'failed';
    if (!places) return;
    this.known.peek().add(places);
    const { shelves } = this.port;
    shelves.put('places', LIMITS.places, places.map((place) => [place.id, JSON.stringify(place)]));
    shelves.put('answers', LIMITS.answers, [[question, JSON.stringify({ at: Date.now(), ids: places.map(({ id }) => id) })]]);
  }

  /** The kept answer to a question, or nothing when it is too old or not whole any more (FIND-5). */
  private async keptAnswer(question: string): Promise<readonly Place[] | null> {
    const { at, ids } = recordIn(await this.port.shelves.get('answers', question));
    const age = Date.now() - (at as number);
    if (!(age >= 0 && age < REUSE_MS[settings.reuseSearches.peek()]) || !Array.isArray(ids)) return null;
    await this.reading;
    const places = ids.flatMap((id) => this.known.peek().get(id) ?? []);
    return places.length === ids.length ? places : null;
  }
}

const HOUR_MS = 3_600_000;
const REUSE_MS = {
  '1 hour': HOUR_MS,
  '1 day': 24 * HOUR_MS,
  '7 days': 7 * 24 * HOUR_MS,
  '30 days': 30 * 24 * HOUR_MS,
  '365 days': 365 * 24 * HOUR_MS,
};

/** FIND-7 */
function zoomFor(entry: Entry): number {
  const view = viewSize.peek();
  if ('place' in entry && entry.place.extent && view) {
    const fitting = zoomShowing(entry.place.extent, entry.place, view);
    if (fitting < FARTHEST) return Math.max(FARTHEST_FOR_LARGE, fitting);
  }
  return Math.min(CLOSEST, Math.max(FARTHEST, camera.peek().zoom));
}

/** Two entries with the same key are the same (FIND-8). */
const keyOf = (entry: RecentEntry) => ('place' in entry ? entry.place.id : `"${entry.text.toLowerCase()}"`);

/** The list with an entry on top. One that is there already moves up as it is. */
function onTop(entries: readonly RecentEntry[], entry: RecentEntry): readonly RecentEntry[] {
  const key = keyOf(entry);
  const known = entries.find((one) => keyOf(one) === key);
  return [known ?? entry, ...entries.filter((one) => one !== known)].slice(0, LIMITS.recent);
}

/** A recent entry as it was kept, or nothing when it isn't one any more (STATE-4). */
function recentEntry(kept: string): RecentEntry | null {
  const { place, text } = recordIn(kept);
  if (typeof text === 'string') return { text };
  const known = isRecord(place) ? asPlace(place) : null;
  return known && { place: known };
}

/** What a promise gives, or `other` when that takes too long. */
const within = <T, U>(ms: number, promise: Promise<T> | undefined, other: U): Promise<T | U> =>
  Promise.race([promise ?? other, new Promise<U>((resolve) => setTimeout(() => resolve(other), ms))]);
