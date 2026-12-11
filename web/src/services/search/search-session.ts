/**
 * One opening of the Search page (SRCH-4 to SRCH-6, SRCH-17 to SRCH-21, WEB-22): the text, what it
 * shows, and the one request to Photon. The page works on the area of the map when it was opened
 * (UI-4): its crosshair gives the bias, the distances and the order.
 *
 * After every change of the text, and every change between online and offline:
 *   1. blank: nothing; 2. coordinates: their entry, no request; 3. else at once the saved matches;
 *   4. online, with 3 characters or more: after the pause, a reusable saved answer, else a request.
 * Each change cancels what the previous one started: the pause, a request waiting for a limit
 * (dropped unsent) and a request in progress (cancelled, its answer never shown). A failed request
 * is not sent again.
 */
import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { recogniseCoordinates, wrapLongitude } from '../../core/geo';
import type { Entry, Place, RoundedCrosshair } from '../../core/search';
import {
  answerEntries,
  coordinatesEntry,
  isBlank,
  normalizeText,
  parsePhotonAnswer,
  photonUrl,
  roundedCrosshair,
} from '../../core/search';
import type { Clock, TimerHandle } from '../../ports/clock';
import type { NetworkResult, NetworkService } from '../net/network';
import type { SavedSearch } from './saved-search';

/** SRCH-5: the pause after the last change before a request, 250 ms to 1 s (PROJ-14; C.5's 300 ms). */
export const SEARCH_PAUSE_MS = 300;

/** SRCH-5: a request needs a normalized text of at least this many characters. */
export const MIN_REQUEST_CHARS = 3;

/** UI-4: the map's area when the page was opened. */
export interface SearchArea {
  readonly lat: number;
  readonly lon: number;
  readonly zoom: number;
  /** The map's size in pt. */
  readonly widthPt: number;
  readonly heightPt: number;
}

/** SRCH-6's notice line. */
export type SearchNotice = 'offline' | 'searching' | 'unavailable';

export const NOTICE_TEXT: Readonly<Record<SearchNotice, string>> = {
  offline: 'Offline · showing saved places',
  searching: 'Searching…',
  unavailable: 'Search unavailable · showing saved places',
};

export interface SearchView {
  readonly entries: readonly Entry[];
  readonly notice: SearchNotice | null;
  /** SRCH-6: `No places found`. */
  readonly noneFound: boolean;
}

type Phase =
  | { readonly kind: 'blank'; readonly offline: boolean }
  | { readonly kind: 'coordinates'; readonly entry: Entry; readonly offline: boolean }
  /** The saved matches; `searching` once the request is due (WEB-22: also while it waits). */
  | { readonly kind: 'saved'; readonly text: string; readonly offline: boolean; readonly searching: boolean }
  | { readonly kind: 'failed'; readonly text: string }
  /** An answer, or a reused saved answer (SRCH-17, SRCH-21). */
  | { readonly kind: 'answer'; readonly entries: readonly Entry[] };

export interface SearchSessionDeps {
  readonly clock: Clock;
  readonly network: Pick<NetworkService, 'request'>;
  readonly saved: SavedSearch;
  readonly online: ReadonlySignal<boolean>;
  /** SET-15: `Reuse searches for`, read at each use. */
  readonly reuseMs: () => number;
  readonly area: SearchArea;
}

export interface SearchSession {
  readonly area: SearchArea;
  readonly text: ReadonlySignal<string>;
  readonly view: ReadonlySignal<SearchView>;
  setText(text: string): void;
  /** Leaving the page: nothing of this opening goes on. */
  dispose(): void;
}

export function createSearchSession(deps: SearchSessionDeps): SearchSession {
  const { clock, network, saved, online } = deps;
  // DOM-1: the camera's longitude runs on across the 180° meridian (MAP-1); what is sent, saved and
  // measured from is within −180° to 180° (SRCH-8, SRCH-21).
  const area: SearchArea = { ...deps.area, lon: wrapLongitude(deps.area.lon) };
  const crosshair = { lat: area.lat, lon: area.lon };
  const rounded: RoundedCrosshair = roundedCrosshair(area.lat, area.lon);
  const text = signal('');
  const phase = signal<Phase>({ kind: 'blank', offline: !online.peek() });
  let generation = 0;
  let pause: TimerHandle | null = null;
  let request: AbortController | null = null;
  let disposed = false;

  function cancel(): void {
    generation++;
    if (pause !== null) clock.clearTimeout(pause);
    pause = null;
    request?.abort();
    request = null;
  }

  function handle(): void {
    cancel();
    const current = text.peek();
    const offline = !online.peek();
    if (isBlank(current)) {
      phase.value = { kind: 'blank', offline };
      return;
    }
    const coordinates = recogniseCoordinates(current);
    if (coordinates !== undefined) {
      phase.value = { kind: 'coordinates', entry: coordinatesEntry(coordinates, crosshair), offline };
      return;
    }
    phase.value = { kind: 'saved', text: current, offline, searching: false };
    const normalized = normalizeText(current);
    if (offline || [...normalized].length < MIN_REQUEST_CHARS) return;
    const handling = generation;
    pause = clock.setTimeout(() => {
      pause = null;
      if (handling === generation) afterPause(handling, current, normalized);
    }, SEARCH_PAUSE_MS);
  }

  function afterPause(handling: number, current: string, normalized: string): void {
    const reused = saved.reusable(normalized, rounded, clock.now(), deps.reuseMs(), crosshair);
    if (reused !== null) {
      phase.value = { kind: 'answer', entries: reused };
      return;
    }
    phase.value = { kind: 'saved', text: current, offline: false, searching: true };
    const controller = new AbortController();
    request = controller;
    void network
      .request({ url: photonUrl(normalized, rounded), signal: controller.signal })
      .then((result) => answered(handling, current, normalized, result));
  }

  function answered(handling: number, current: string, normalized: string, result: NetworkResult): void {
    if (result.outcome === 'cancelled' || result.outcome === 'dropped') return;
    const shown = handling === generation && !disposed;
    if (shown) request = null;
    const places = result.outcome === 'answered' && result.status === 200 ? readAnswer(result.body) : null;
    if (places === null) {
      // NET-9: any other status, a timeout, a network error or an unreadable answer; not retried.
      if (shown) phase.value = { kind: 'failed', text: current };
      return;
    }
    // SRCH-20: every answer is saved, empty ones included, whether or not it is shown.
    const receivedAt = clock.now();
    void saved.save(
      { text: normalized, lat: rounded.lat, lon: rounded.lon, receivedAt, places: places.map((p) => p.key) },
      places.map((p) => ({ ...p, receivedAt })),
    );
    if (shown) phase.value = { kind: 'answer', entries: answerEntries(places, crosshair) };
  }

  // SRCH-5: a change between online and offline handles the current text again.
  let first = true;
  const stopOnline = effect(() => {
    void online.value;
    if (first) {
      first = false;
      return;
    }
    if (!disposed) handle();
  });

  const view = computed<SearchView>(() => {
    const p = phase.value;
    switch (p.kind) {
      case 'blank':
        return { entries: [], notice: p.offline ? 'offline' : null, noneFound: false };
      case 'coordinates':
        return { entries: [p.entry], notice: p.offline ? 'offline' : null, noneFound: false };
      case 'saved': {
        void saved.version.value;
        const entries = saved.matches(p.text, crosshair);
        const notice = p.offline ? 'offline' : p.searching ? 'searching' : null;
        return { entries, notice, noneFound: p.offline && entries.length === 0 };
      }
      case 'failed': {
        void saved.version.value;
        const entries = saved.matches(p.text, crosshair);
        return { entries, notice: 'unavailable', noneFound: entries.length === 0 };
      }
      case 'answer':
        return { entries: p.entries, notice: null, noneFound: p.entries.length === 0 };
    }
  });

  return {
    area,
    text,
    view,
    setText(next) {
      if (disposed || next === text.peek()) return;
      text.value = next;
      handle();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancel();
      stopOnline();
    },
  };
}

function readAnswer(body: Uint8Array): Place[] | null {
  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    return null;
  }
  return parsePhotonAnswer(decoded);
}
