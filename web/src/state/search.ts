// The search: typing, the pause, saved matches, answers and choosing (FIND-1 to FIND-7, NETW-7;
// D4.10).
//
// When `Search` opens, its text is empty and the map centre of that moment is the origin of every
// distance, of the order of the saved matches and of the bias (FIND-1). On every change of the text,
// and when the device goes online or offline while the page is open, the text is handled again
// (FIND-2), and the work and the request of the change before are cancelled:
//
// - an empty text (or white space only) shows the recent entries (FIND-8, below): no search entry, no
//   notice, no `No places found`;
// - coordinates (FIND-6) show one entry, titled with the text as typed, without a request;
// - any other text shows the matching saved places at once, the nearest first (FIND-4, FIND-5); then,
//   online and with 3 or more characters of the text as NETW-7 sends it, after a pause of 300 ms on
//   the clock (D8 decision 4), a saved answer for that text and bias younger than `Reuse searches for`
//   or else one request to Photon. An answer replaces the saved matches in Photon's order and is saved
//   with its places; a failure keeps the saved matches. Nothing is retried (NETW-8).
//
// The notice line (FIND-3): offline `Offline · showing saved places`, while a request runs
// `Searching…`, after a failure `Search unavailable · showing saved places`. `No places found` stands
// where the list is empty after an answer (also a reused one), or offline or after a failure when no
// saved place matches. The list holds at most 10 entries; two of the same name within 300 m are one
// (D8 decision 5).
//
// Choosing an entry (FIND-7) puts the camera on it at once (`jumpTo`, no motion) and goes back to
// the map. The zoom: an extent that does not fit the view at zoom 13, centred on the entry, gets the
// largest zoom at which it fits, at least 5 (a fractional zoom, without padding: findings, c6); any
// other entry gets the current zoom, kept within 13 to 17.
//
// Recent entries (FIND-8; change web-0-13): when the page closes, the chosen entry is recorded, or, when
// it is left without a choice, the text in the field, trimmed and with its white space collapsed, if it
// is not empty; coordinates never (an entry of typed coordinates, or a text that reads as coordinates).
// While the text is empty, `recent` holds the 5 most recent, the most recent first: a place with its
// distance from the map centre when the page opened, a text with `search` as its second line and no
// distance. Choosing a recent place acts as choosing an entry; choosing a recent text puts it into the
// field, as if typed. The place store keeps them (`data/places.ts`).

import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { parseCoordinates } from '../core/coords-parse.ts';
import { distanceMetres, MAX_LATITUDE, project } from '../core/earth.ts';
import {
  distanceText,
  MIN_SEARCH_CHARS,
  mergeEntries,
  normaliseQuery,
  type Place,
  searchBias,
} from '../core/search.ts';
import type { LatLon } from '../core/types.ts';
import { createPhotonClient, type SearchResult } from '../data/photon.ts';
import { answerKey } from '../data/places-format.ts';
import { type RecentEntry, recordedText } from '../data/recent-format.ts';
import type { Settings } from '../data/settings-format.ts';
import type { TimerId } from '../platform/types.ts';

export interface SearchEntry {
  readonly title: string;
  readonly line: string;
  readonly distance: string;
  readonly place: Place;
}

/** A recent entry as the list shows it (FIND-8). */
export interface RecentView {
  readonly title: string;
  readonly line: string;
  /** Empty for a text. */
  readonly distance: string;
  readonly entry: RecentEntry;
}

export interface SearchController {
  readonly text: ReadonlySignal<string>;
  readonly entries: ReadonlySignal<readonly SearchEntry[]>;
  /** FIND-8: the recent entries while the text is empty; none otherwise. */
  readonly recent: ReadonlySignal<readonly RecentView[]>;
  /** FIND-3 */
  readonly notice: ReadonlySignal<string | null>;
  readonly noneFound: ReadonlySignal<boolean>;
  setText(text: string): void;
  /** FIND-7 */
  choose(index: number): void;
  /** FIND-8: a recent place acts as FIND-7; a recent text goes into the field, as if typed. */
  chooseRecent(index: number): void;
}

/** FIND-8: the second line of a recent text. */
export const RECENT_TEXT_LINE = 'search';

/** D8 decision 4: the search pause (FIND-2: 250 ms to 1 s). */
export const SEARCH_PAUSE_MS = 300;
/** FIND-4: the list holds at most 10 entries. */
export const MAX_ENTRIES = 10;

/** FIND-3's texts. */
export const NOTICE_OFFLINE = 'Offline · showing saved places';
export const NOTICE_SEARCHING = 'Searching…';
export const NOTICE_UNAVAILABLE = 'Search unavailable · showing saved places';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** CFG-1 `Reuse searches for`. */
export const REUSE_MS: Readonly<Record<Settings['reuseSearches'], number>> = {
  '1-hour': HOUR_MS,
  '1-day': DAY_MS,
  '7-days': 7 * DAY_MS,
  '30-days': 30 * DAY_MS,
  '365-days': 365 * DAY_MS,
};

/** The id prefix of the entry of typed coordinates (FIND-6), which is never recorded (FIND-8). */
const COORDINATES_ID = 'coordinates:';

/** FIND-7: the zooms of a chosen entry. */
const FIT_ZOOM = 13;
const MIN_CHOSEN_ZOOM = 5;
const MAX_CHOSEN_ZOOM = 17;

export function createSearchController(ctx: AppContext): SearchController {
  const { platform } = ctx;
  const clock = platform.clock;
  const photon = createPhotonClient(ctx);

  const text = signal('');
  const entries = signal<readonly SearchEntry[]>([]);
  const notice = signal<string | null>(null);
  const noneFound = signal(false);
  /** The text is empty (white space only included): the list is the recent entries' (FIND-2, FIND-8). */
  const empty = signal(true);
  /** Bumps when the page opens: the distances of the recent places are from the new origin. */
  const opened = signal(0);

  /** The map centre when the page opened (FIND-1). */
  let origin: LatLon = ctx.camera.camera.peek().centre;
  let open = false;
  /** Bumps with every change: work of an earlier change sees that it is no longer wanted. */
  let generation = 0;
  let pause: TimerId | null = null;
  let running: { cancel(): void } | null = null;
  /** An entry was chosen since the page opened: it was recorded, the text is not (FIND-8). */
  let chosen = false;

  const recent = computed<readonly RecentView[]>(() => {
    if (!empty.value) return [];
    void opened.value;
    return ctx.places.recent.value.map((entry) =>
      entry.kind === 'text'
        ? { title: entry.text, line: RECENT_TEXT_LINE, distance: '', entry }
        : {
            title: entry.place.title,
            line: entry.place.line,
            distance: distanceText(distanceMetres(origin, entry.place.position)),
            entry,
          },
    );
  });

  const show = (list: readonly SearchEntry[], line: string | null, none: boolean): void => {
    entries.value = list;
    notice.value = line;
    noneFound.value = none;
  };

  const entryOf = (place: Place): SearchEntry => ({
    title: place.title,
    line: place.line,
    distance: distanceText(distanceMetres(origin, place.position)),
    place,
  });

  /** FIND-4: answers in their order, merged, at most 10. */
  const listOf = (places: readonly Place[]): SearchEntry[] => mergeEntries(places).slice(0, MAX_ENTRIES).map(entryOf);

  /** FIND-5 and FIND-4: the saved places that the text matches, the nearest first, merged, at most 10. */
  const savedMatches = async (typed: string): Promise<SearchEntry[]> => {
    for (let limit = MAX_ENTRIES; ; limit *= 4) {
      const found = await ctx.places.matching(typed, limit, origin);
      const merged = mergeEntries(found.map(plain));
      if (merged.length >= MAX_ENTRIES || found.length < limit) return merged.slice(0, MAX_ENTRIES).map(entryOf);
    }
  };

  /** Cancels the work and the request of the change before (FIND-2). */
  const cancel = (): void => {
    generation++;
    if (pause !== null) clock.clearTimeout(pause);
    pause = null;
    running?.cancel();
    running = null;
  };

  const handle = (): void => {
    cancel();
    const mine = generation;
    const typed = text.peek();
    const query = normaliseQuery(typed);
    const online = ctx.connectivity.online.peek();
    empty.value = query === '';
    if (query === '') {
      show([], null, false);
      return;
    }
    const position = parseCoordinates(typed);
    if (position !== null) {
      const place: Place = {
        id: `${COORDINATES_ID}${position.lat},${position.lon}`,
        title: typed.trim(),
        line: 'coordinates',
        position,
        extent: null,
      };
      show([entryOf(place)], online ? null : NOTICE_OFFLINE, false);
      return;
    }
    const saved = platform.busy.during(
      'search: saved places',
      savedMatches(typed)
        .catch((): SearchEntry[] => [])
        .then((list) => {
          if (mine === generation) show(list, online ? null : NOTICE_OFFLINE, !online && list.length === 0);
          return list;
        }),
    );
    if (!online || [...query].length < MIN_SEARCH_CHARS) return;
    pause = clock.setTimeout(
      () => {
        pause = null;
        void afterPause(mine, query, saved);
      },
      SEARCH_PAUSE_MS,
      'search pause',
    );
  };

  /** After the pause: a saved answer that may be reused, else one request (FIND-2, FIND-5, NETW-7). */
  const afterPause = (mine: number, query: string, saved: Promise<readonly SearchEntry[]>): Promise<void> =>
    platform.busy.during(
      'search: answer',
      (async () => {
        const bias = searchBias(origin);
        const key = answerKey(query, bias);
        const kept = await ctx.places.answer(key);
        if (mine !== generation) return;
        const reuse = REUSE_MS[ctx.settings.values.peek().reuseSearches] ?? REUSE_MS['30-days'];
        if (kept !== null && clock.now() - kept.answer.receivedAt < reuse) {
          const list = listOf(kept.places.map(plain));
          show(list, null, list.length === 0);
          return;
        }
        notice.value = NOTICE_SEARCHING;
        noneFound.value = false;
        const search = photon.search(query, bias);
        running = search;
        // Waiting for the answer is not the app's work: only what follows it is (D5.1).
        void search.result.then((result) => platform.busy.during('search: result', answered(mine, key, result, saved)));
      })(),
    );

  const answered = async (
    mine: number,
    key: string,
    result: SearchResult,
    saved: Promise<readonly SearchEntry[]>,
  ): Promise<void> => {
    if (mine !== generation) return;
    running = null;
    if (result.ok) {
      const list = listOf(result.places);
      show(list, null, list.length === 0);
      // Every result that is not dropped, once per map object, and the answer, empty or not (FIND-5).
      await ctx.places.saveAnswer(key, result.places, clock.now());
      return;
    }
    if (result.cancelled === true) return;
    const list = await saved;
    if (mine !== generation) return;
    show(list, NOTICE_UNAVAILABLE, list.length === 0);
  };

  // The page opens with an empty text and the map centre of that moment; leaving it cancels its work.
  effect(() => {
    const onPage = ctx.router.page.value === 'search';
    if (onPage === open) return;
    open = onPage;
    cancel();
    if (!onPage) {
      // FIND-8: the page closes without a choice: its text, unless it is empty or coordinates.
      if (!chosen) {
        const typed = recordedText(text.peek());
        if (typed !== '' && parseCoordinates(typed) === null) ctx.places.remember({ kind: 'text', text: typed });
      }
      return;
    }
    chosen = false;
    origin = ctx.camera.camera.peek().centre;
    text.value = '';
    empty.value = true;
    opened.value = opened.peek() + 1;
    show([], null, false);
  });

  // FIND-2: the text is handled again when the device goes online or offline.
  let wasOnline = ctx.connectivity.online.peek();
  effect(() => {
    const online = ctx.connectivity.online.value;
    if (online === wasOnline) return;
    wasOnline = online;
    if (open) handle();
  });

  /** FIND-7 for a place of the list or of the recent entries; FIND-8 records it, unless it is coordinates. */
  const choosePlace = (place: Place, coordinates: boolean): void => {
    cancel();
    chosen = true;
    if (!coordinates) ctx.places.remember({ kind: 'place', place: plain(place) });
    const camera = ctx.camera;
    const zoom = chosenZoom(place, camera.camera.peek().zoom, camera.viewSize.peek());
    camera.jumpTo({ centre: place.position, zoom });
    ctx.router.backToMap();
  };

  return {
    text,
    entries,
    recent,
    notice,
    noneFound,
    setText(value: string): void {
      // The text is the open page's: without the page there is nothing to type into.
      if (!open || value === text.peek()) return;
      text.value = value;
      handle();
    },
    choose(index: number): void {
      const entry = entries.peek()[index];
      if (entry === undefined) return;
      choosePlace(entry.place, entry.place.id.startsWith(COORDINATES_ID));
    },
    chooseRecent(index: number): void {
      const view = recent.peek()[index];
      if (view === undefined || !open) return;
      const entry = view.entry;
      if (entry.kind === 'place') {
        choosePlace(entry.place, false);
        return;
      }
      text.value = entry.text;
      handle();
    },
  };
}

/** A saved place as the place of an entry. */
function plain(place: Place): Place {
  return { id: place.id, title: place.title, line: place.line, position: place.position, extent: place.extent };
}

/**
 * FIND-7: the zoom of a chosen entry. Its extent, with the map centred on the entry, fits a view of the size
 * given at a zoom when it lies within the view, without padding (findings, c6). An extent that does not fit at
 * zoom 13 gets the largest zoom at which it fits, at least 5; any other entry gets the current zoom, kept
 * within 13 to 17. A view without a size yet takes every extent as fitting.
 */
export function chosenZoom(
  place: Place,
  currentZoom: number,
  view: { readonly widthPt: number; readonly heightPt: number },
): number {
  const kept = Math.min(MAX_CHOSEN_ZOOM, Math.max(FIT_ZOOM, currentZoom));
  if (place.extent === null || !(view.widthPt > 0 && view.heightPt > 0)) return kept;
  const fit = fitZoom(place.position, place.extent, view.widthPt, view.heightPt);
  if (fit >= FIT_ZOOM) return kept;
  return Math.max(MIN_CHOSEN_ZOOM, fit);
}

/** The largest zoom at which the extent lies within a view of w × h pt centred on `centre`; Infinity for a point. */
export function fitZoom(
  centre: LatLon,
  extent: readonly [west: number, north: number, east: number, south: number],
  w: number,
  h: number,
): number {
  const [west, north, east0, south] = extent;
  // An extent across the antimeridian has its east end beyond 180°.
  const east = east0 < west ? east0 + 360 : east0;
  let lon = centre.lon;
  if (lon < west && lon + 360 <= east) lon += 360;
  const clamp = (lat: number): number => Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, lat));
  // At zoom 0 the world is 512 pt wide; x grows with the longitude.
  const x = (l: number): number => ((l + 180) / 360) * 512;
  const y = (lat: number): number => project({ lat: clamp(lat), lon: 0 }, 0).y;
  const halfW = Math.max(x(lon) - x(west), x(east) - x(lon), 0);
  const halfH = Math.max(y(centre.lat) - y(Math.max(north, south)), y(Math.min(north, south)) - y(centre.lat), 0);
  const byW = halfW > 0 ? Math.log2(w / (2 * halfW)) : Number.POSITIVE_INFINITY;
  const byH = halfH > 0 ? Math.log2(h / (2 * halfH)) : Number.POSITIVE_INFINITY;
  return Math.min(byW, byH);
}
