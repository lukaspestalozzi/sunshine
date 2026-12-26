import type { ReadonlySignal } from '@preact/signals';

/** The servers of tiles (SRC-1). */
export type TileSource = 'map' | 'elevation';

export type TileAnswer =
  | { readonly kind: 'tile'; readonly data: ArrayBuffer }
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

  /** Whether there is working internet, as far as the platform knows (STATE-2). */
  readonly isOnline: ReadonlySignal<boolean>;
  /** Whether the website's own limits have held a needed request back for 2 s (STATE-2). */
  readonly isSlowed: ReadonlySignal<boolean>;
}

/** The part of the port that gives tiles. */
export type Tiles = Pick<Port, 'tile'>;
