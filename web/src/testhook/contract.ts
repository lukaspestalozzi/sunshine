// The hook's contract (D5.3): types only, imported by the app and by the harness.
//
// The hook exists only while the harness has put its seed into the page before the page's scripts
// ran. In use there is no seed: nothing is installed and `window.__sunshine` is undefined.

import type { Instant, LatLon, LocalDate, TileKey, ViewArea } from '../core/types.ts';

/** A sun position as `core/sun.ts` gives it (D4.1): azimuth clockwise from north, the geometric elevation of the centre. */
export interface SunPosition {
  readonly azimuth: number;
  readonly elevation: number;
}

/** One frame that the map drew (4.6 item 9); the shape of `engine/stats.ts` (D4.8). */
export interface FrameRecord {
  readonly seq: number;
  readonly at: Instant;
  readonly camera: { readonly centre: LatLon; readonly zoom: number };
  readonly tiles: readonly {
    readonly key: TileKey;
    readonly status: 'loading' | 'ready' | 'blank';
    readonly box: readonly [x: number, y: number, w: number, h: number];
  }[];
  /** Colours of the overlay canvas in this frame, `#RRGGBB` to pixel count; filled only when the seed asks. */
  readonly overlayColours: Readonly<Record<string, number>> | null;
}

/** One computation that the app started (4.6 item 11); the shape of `engine/stats.ts` (D4.8). */
export interface ComputationRecord {
  readonly seq: number;
  readonly kind: 'horizon' | 'Sun & shade';
  /** Instants of S. */
  readonly startedAt: Instant;
  endedAt: Instant | null;
  /** For a Sun & shade step: its day and its step (steps 241, 242). */
  readonly day?: {
    readonly area: ViewArea;
    readonly date: LocalDate;
    readonly cellPt: number;
    readonly stepMin: number;
  };
  readonly step?: Instant;
}

/** The works of 6.16 (4.6 item 6); the shapes of `engine/works.ts` (D4.8). */
export type Work =
  'sun' | 'altitude' | 'horizon' | 'periods' | 'overlay' | 'fresh-day' | 'day-after-pan' | 'fresh-day-after-pan';
export interface TimedView {
  readonly view: ViewArea;
  readonly at: Instant;
  readonly zone: string;
  readonly resolution: 'fast' | 'normal' | 'detailed' | 'custom';
  readonly offline: boolean;
}
export interface WorkResult {
  readonly ms: number;
  readonly tilesRead: readonly string[];
}
export interface Works {
  run(work: Work, view: TimedView): Promise<WorkResult>;
}

export interface HarnessSeed {
  readonly version: 1;
  /** S at this page load. */
  readonly start: Instant;
  /** 'app': the website. 'works': no user interface; only `TestHook.works` (D6.3). */
  readonly mode: 'app' | 'works';
  /** 4.3: 1440 angles each, angles[i] at the azimuth i * 0.25°. `upper` (added by package 06 for step 24's
   *  column `upper`) is there only where a row gives an upper bound: then angles[i] is the lower bound and
   *  upper[i] the upper bound of TERR-5, and a direction is complete where upper[i] <= angles[i]. */
  readonly horizons: readonly {
    readonly at: LatLon;
    readonly angles: readonly number[];
    readonly upper?: readonly number[];
  }[];
  /** Step 202. */
  readonly sun: SunPosition | null;
  /** Record the overlay's colours of every frame (step 239); off by default because it costs time. */
  readonly recordOverlayColours: boolean;
}

export interface NetLogEntry {
  /** Platform.nextOrder() at the sending. */
  readonly order: number;
  readonly url: string;
  readonly method: 'GET';
  /** The mode the website asked for (4.6 item 14). */
  readonly cache: RequestCache;
  /** Those the page itself set (step 173): always empty. */
  readonly headers: Readonly<Record<string, string>>;
  readonly sentAt: Instant;
  /** How it ended for the page, and when; null while in progress. */
  end: {
    readonly kind: 'answer' | 'failure' | 'cancellation';
    readonly at: Instant;
    readonly status?: number;
  } | null;
}

export interface IdleSnapshot {
  /** Busy count 0, no timer due at or before S that fires by itself, no frame waiting. A timer that an
   *  advance holds at S for the harness (see `advance`) does not count; `nextDue` shows it. */
  readonly idle: boolean;
  /** Labels of what is still going on (5.5). */
  readonly doing: readonly string[];
  readonly now: Instant;
  /** The earliest waiting timer and its order, a held one included; null when no timer waits. */
  readonly nextDue: Instant | null;
  readonly nextDueOrder: number | null;
  /** Length of the net log. */
  readonly requestsStarted: number;
}

export type AdvanceStop = {
  readonly why: 'target' | 'server' | 'requests' | 'runaway';
  readonly snapshot: IdleSnapshot;
  /** The due instants that this call moved S to. */
  readonly instants: number;
};

export interface TestHook {
  readonly version: 1;
  /** Resolves when the app is quiet (busy 0, due timers fired, the frame after them drawn) or after limitMs
   *  of real time, whichever is first. It never moves S. */
  settle(limitMs: number): Promise<IdleSnapshot>;
  /** 5.4 inside the page: moves S from due instant to due instant up to `to`, firing what is due in order and
   *  settling after each instant. It stops early, with S at the instant reached, when the app has started a
   *  request ('requests': the harness must serve it before S moves on), when S reaches `serverDue`, the
   *  harness's next own due instant ('server'), or after 100 000 instants ('runaway').
   *
   *  At a 'server' stop the timers that are due at exactly that instant have not fired: they are held until
   *  `fireDue` lets them go by their order, or until the next `advance`, which lets all of them go first.
   *  Timers that the app sets with no delay while they are held fire by themselves, so that an answer's work
   *  is complete before the next answer arrives (5.4).
   *
   *  With `limitMs`, the promise rejects, naming what the app is still doing, when the app is not quiet
   *  within that real time at one instant (5.5). */
  advance(to: Instant, serverDue: Instant | null, limitMs?: number): Promise<AdvanceStop>;
  /** Fires the timers due at S whose order is below `belowOrder` (all when null), then settles: lets the
   *  harness put an answer due at the same instant at its place among the timers. */
  fireDue(belowOrder: number | null, limitMs: number): Promise<IdleSnapshot>;
  /** The entries of the net log from index `from` on; `IdleSnapshot.requestsStarted` is the log's length. */
  netLog(from: number): NetLogEntry[];
  /** Resolves when the page has taken the end of request `order` and is quiet again. */
  netSettled(order: number, limitMs: number): Promise<IdleSnapshot>;
  /** 4.6 item 3. */
  camera(): { readonly centre: LatLon; readonly zoom: number; readonly bearing: 0; readonly tilt: 0 };
  /** 4.6 item 9; a ring of the last 2000 frames. */
  frames(fromSeq: number): FrameRecord[];
  /** 4.6 item 11. */
  computations(): ComputationRecord[];
  /** 4.6 item 8. */
  positions(): {
    readonly options: PositionOptions | null;
    readonly taken: readonly { readonly at: Instant; readonly position: LatLon }[];
  };
  /** World steps after the launch (4: "a world step later in a scenario changes it at that moment"). */
  setHorizons(horizons: HarnessSeed['horizons']): void;
  setSun(sun: SunPosition | null): void;
  /** 4.6 item 6. */
  works: Works;
}

declare global {
  interface Window {
    __sunshineHarness?: HarnessSeed;
    __sunshine?: TestHook;
  }
}
