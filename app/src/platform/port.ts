import type { ReadonlySignal } from '@preact/signals';
import type { CalendarDate } from '../core/time';

/** The servers of tiles (SRC-1). */
export type TileSource = 'map' | 'elevation';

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
  /** Keeps the state of the app for its next start. */
  keep(state: string): void;

  /** What `keepSettings` got last. */
  readonly settings: string | null;
  /** Keeps the settings, which go into the phone's backup (AD-10). */
  keepSettings(settings: string): void;

  readonly trail: Trail;

  /** How much of the window the phone's keyboard covers, in pt from the lower edge. */
  readonly keyboard: ReadonlySignal<number>;

  /** The tiles that the phone keeps. The website keeps none (REG-7). */
  readonly keptTiles?: {
    /** Keeps at most this much of each source, from now on and from the next start on. */
    limit(mebibytes: number): void;
    /** Removes all of them, and says whether that worked. */
    clear(): Promise<boolean>;
  };

  /** Keeps the screen on while the app is in front. There is none where the platform can't (CFG-2). */
  readonly keepScreenOn?: (isOn: boolean) => void;

  /** The device's time zone when the app started or last returned to the front, as its IANA name (CLOCK-1). */
  readonly timeZone: ReadonlySignal<string>;

  /** The website has none, and shows dialogs of its own (SITE-4). */
  readonly pickers?: Pickers;

  /** Whether there is working internet, as far as the platform knows (STATE-2). */
  readonly isOnline: ReadonlySignal<boolean>;
  /** Whether the website's own limits have held a needed request back for 2 s (STATE-2). */
  readonly isSlowed: ReadonlySignal<boolean>;
}

/** The part of the port that gives tiles. */
export type Tiles = Pick<Port, 'tile'>;
