import type { ReadonlySignal } from '@preact/signals';
import type { Position } from '../core/map';
import type { TileRange } from '../core/region';
import type { CalendarDate } from '../core/time';

/** The kinds of tiles (SRC-1). The last two come from one server. */
export type TileSource = 'map' | 'elevation' | 'winter' | 'routes';

/** What a gate gives for a request. It holds the answers to a search, too, as if they were tiles. */
export type TileAnswer =
  /** The website counts its browser's cache as the network, because a browser doesn't say which of them it was. */
  | { readonly kind: 'tile'; readonly from: 'network' | 'storage'; readonly data: ArrayBuffer }
  /** The server has no such tile: a 404, and nothing else (NETW-6). */
  | { readonly kind: 'not published' }
  /** No answer that can be used. Asking again is up to the app (NETW-8). */
  | { readonly kind: 'unavailable' };

/** How the app starts (AD-11). */
export interface Start {
  /** After a launch the app keeps only what persists. Else it returns to where the system ended it (VIEW-4). */
  readonly isLaunch: boolean;
  /** What `keep` got last. */
  readonly kept: string | null;
}

/**
 * What is open above the map, from the bottom up: pages, and a dialog on top of them. The platform's own way back closes
 * the last one, too, and leaves the app where there is none (VIEW-2).
 */
export interface Trail {
  readonly steps: ReadonlySignal<readonly string[]>;
  open(step: string): void;
  /** Closes the last one. */
  back(): void;
  /** Closes all of them. */
  close(): void;
  /** Closes all of them, and opens this one in their place. */
  replace(step: string): void;
}

/** The platform's own pickers (INFO-4). Each closes with what `OK` has chosen, and with null in every other way. */
export interface Pickers {
  date(selected: CalendarDate, first: CalendarDate, last: CalendarDate): Promise<CalendarDate | null>;
  /** The time in minutes from midnight, by a clock of 24 hours. */
  time(selected: number): Promise<number | null>;
}

/** What is kept of the searches: places and answers (FIND-5), and the recent entries (FIND-8). */
export type Shelf = 'places' | 'answers' | 'recent';

/**
 * The box for places and searches, which no backup includes (AD-10). On each shelf, texts lie under their keys. A storage
 * that fails gives nothing back and keeps nothing.
 */
export interface Shelves {
  /** Every text on a shelf, the one that was put there first before the others. */
  all(shelf: Shelf): Promise<readonly string[]>;
  get(shelf: Shelf, key: string): Promise<string | null>;
  /** Puts texts there in place of those with the same keys, and removes the oldest beyond the limit. */
  put(shelf: Shelf, limit: number, rows: readonly (readonly [key: string, text: string])[]): void;
  /** Clears all shelves, and says whether that worked. */
  clear(): Promise<boolean>;
}

/** A position of the device, as the platform reports it. */
export interface Fix extends Position {
  readonly accuracyM: number;
  /** How long ago the device was there. */
  readonly ageMs: number;
  /** When it was there, in ms on a clock of the platform's choice: only the same position again has the same time. */
  readonly time: number;
}

/** What a region does: it is complete, it downloads, or it waits for something (REG-6). An iPhone may have paused it. */
export type RegionState = 'waiting' | 'downloading' | 'no network' | 'no storage' | 'no server' | 'paused' | 'complete';

/** An offline region, as the phone keeps it. */
export interface KeptRegion {
  readonly id: number;
  /** What the app wants to know of it. The phone only keeps it. */
  readonly text: string;
  readonly state: RegionState;
  /** How many of its tiles are stored or known to be missing. */
  readonly done: number;
  readonly all: number;
  /** When it became complete, and the size of its tiles then. */
  readonly completedAt?: number;
  readonly bytes?: number;
}

/** What the phone keeps of the tiles: the regions in the order in which they were added, and the size of all tiles. */
export interface KeptContent {
  readonly regions: readonly KeptRegion[];
  readonly bytes: Readonly<Record<TileSource, number>>;
}

/** The tiles that the phone keeps: those of the regions, and those that the user has looked at (section 3.8). */
export interface KeptTiles {
  readonly content: ReadonlySignal<KeptContent>;
  /** Gets a tile only if it is stored, whatever its age, and asks no server. */
  stored(source: TileSource, z: number, x: number, y: number, signal: AbortSignal): Promise<TileAnswer>;
  /** Keeps at most this much of each source beside the regions, from now on and from the next start on. */
  limit(mebibytes: number): void;
  /** Removes all tiles that belong to no region, and says whether that worked. */
  clear(): Promise<boolean>;

  /** Downloads a region after those that are there, each range of its tiles in this order. */
  addRegion(id: number, text: string, ranges: readonly TileRange[]): void;
  changeRegion(id: number, text: string): void;
  deleteRegion(id: number): void;
}

/** What the platform tells the app of the device's position (POS-2). A browser needs a moment to say it. */
export type Access = 'precise' | 'approximate' | 'missing' | 'unknown';

/** The device's position (section 3.6). The app decides what happens with it (AD-13). */
export interface Locator {
  readonly access: ReadonlySignal<Access>;
  /** Whether the device's location is switched on. A browser doesn't tell, so there it always is. */
  readonly isOn: ReadonlySignal<boolean>;
  /** Asks the user for access, and says how that ended: refused in a dialog, or before without one. */
  ask(): Promise<'allowed' | 'refused' | 'refused before'>;
  /**
   * Gives positions, as exact as the device can, until `stop` is called. `failed` says that there is none now, which only a
   * browser does. With access only, so that nobody is asked.
   */
  watch(got: (fix: Fix) => void, failed: () => void): Watch;
  /** Opens the phone's settings, of the app or of the location. The website can't. */
  readonly openSettings?: (which: 'app' | 'location') => void;
}

export interface Watch {
  /** Asks once more: a device that stands still may say nothing by itself. */
  again(): void;
  stop(): void;
}

/** The only way from the app to the outside (AD-3). */
export interface Port {
  /**
   * Gets a tile through the platform's gate, which keeps the limits of the servers (AD-4). It may
   * wait there. `signal` drops the request; then, and only then, the promise is rejected.
   */
  tile(source: TileSource, z: number, x: number, y: number, signal: AbortSignal): Promise<TileAnswer>;

  /**
   * Asks Photon through the same gate. The question is the part of the address after `?`. The answer is null when there is
   * none that can be used (NETW-6). `signal` works as for a tile.
   */
  search(question: string, signal: AbortSignal): Promise<string | null>;
  readonly shelves: Shelves;

  readonly start: Start;
  /** Keeps the state of the app for its next start, outside every backup (AD-10). */
  keep(state: string): void;

  /** What `keepSettings` got last. */
  readonly settings: string | null;
  /** Keeps the settings, which go into the phone's backup (AD-10). */
  keepSettings(settings: string): void;
  /** Calls `take` with what another tab of the website has kept. A phone app is alone. */
  followSettings?(take: (settings: string | null) => void): void;

  readonly trail: Trail;

  /** How much of the window the phone's keyboard covers, in pt from the lower edge. */
  readonly keyboard: ReadonlySignal<number>;

  /** The website keeps none (SITE-2). */
  readonly keptTiles?: KeptTiles;

  /** Keeps the screen on while the app is in front. There is none where the platform can't (CFG-2). */
  readonly keepScreenOn?: (isOn: boolean) => void;

  readonly locator: Locator;

  /** Whether a screen reader is on, as far as the platform tells it (POS-3). */
  readonly isReadAloud: ReadonlySignal<boolean>;

  /** The device's time zone when the app started or last returned to the front, as its IANA name (CLOCK-1). */
  readonly timeZone: ReadonlySignal<string>;

  /** The website has none, and shows dialogs of its own (SITE-4). */
  readonly pickers?: Pickers;

  /** Whether there is working internet, as far as the platform knows (STATE-2). */
  readonly isOnline: ReadonlySignal<boolean>;
  /** Whether the app's own limits have held a needed request back for 2 s (STATE-2). */
  readonly isSlowed: ReadonlySignal<boolean>;
}

/** The part of the port that gives tiles. */
export type Tiles = Pick<Port, 'tile'>;
