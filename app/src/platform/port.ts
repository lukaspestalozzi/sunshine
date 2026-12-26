/** The servers of tiles (SRC-1). */
export type TileSource = 'map' | 'elevation';

export type TileAnswer =
  | { readonly kind: 'tile'; readonly data: ArrayBuffer }
  /** The server has no such tile: a 404, and nothing else (NETW-6). */
  | { readonly kind: 'not published' }
  /** No answer that can be used. Asking again is up to the app (NETW-8). */
  | { readonly kind: 'unavailable' };

/** The only way from the app to the outside (AD-3). */
export interface Port {
  /**
   * Gets a tile through the platform's gate, which keeps the limits of the servers (AD-4). It may
   * wait there. `signal` drops the request; then, and only then, the promise is rejected.
   */
  tile(source: TileSource, z: number, x: number, y: number, signal: AbortSignal): Promise<TileAnswer>;
}
