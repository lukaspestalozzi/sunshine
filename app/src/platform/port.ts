import type { ReadonlySignal } from '@preact/signals';
import type { CalendarDate } from '../core/time';

/** The servers of tiles (SRC-1). */
export type TileSource = 'map' | 'elevation';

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
}

/** The platform's own pickers (INFO-4). Each closes with what `OK` has chosen, and with null in every other way. */
export interface Pickers {
  date(selected: CalendarDate, first: CalendarDate, last: CalendarDate): Promise<CalendarDate | null>;
  /** The time in minutes from midnight, by a clock of 24 hours. */
  time(selected: number): Promise<number | null>;
}

/** The only way from the app to the outside (AD-3). */
export interface Port {
  /**
   * Gets a tile through the platform's gate, which keeps the limits of the servers (AD-4). It may
   * wait there. `signal` drops the request; then, and only then, the promise is rejected.
   */
  tile(source: TileSource, z: number, x: number, y: number, signal: AbortSignal): Promise<TileAnswer>;

  readonly start: Start;
  /** Keeps the state of the app for its next start. */
  keep(state: string): void;

  /** What `keepSettings` got last. */
  readonly settings: string | null;
  /** Keeps the settings, which go into the phone's backup (AD-10). */
  keepSettings(settings: string): void;

  readonly trail: Trail;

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
