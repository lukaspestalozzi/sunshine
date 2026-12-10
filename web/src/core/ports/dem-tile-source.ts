/**
 * The port through which the app's elevation code obtains one DEM tile (DOM-6, DOM-8, DOM-10).
 *
 * The elevation code never fetches tiles itself: it takes a `DemTileSource` by injection. In the
 * app the source is backed by the network and the browser's cache; in the case runner it serves
 * the pinned tiles of `spec/testdata/` (B.11, TEST-4) and nothing else. Caches of decoded tiles
 * belong to the elevation code, in front of the source, so that a fresh elevation service starts
 * with empty caches (TEST-4).
 */

/** A tile key n/x/y of DOM-6: zoom, column (eastwards), row (southwards). */
export interface DemTileKey {
  readonly z: number;
  readonly x: number;
  readonly y: number;
}

/** The answer for one tile. */
export type DemTileResult =
  /** The publisher's file, unchanged: a Terrarium-encoded WebP (ELEV-1, ELEV-2). */
  | { readonly status: 200; readonly bytes: Uint8Array }
  /** Not published: the server answered 404 (DOM-10, ELEV-4). */
  | { readonly status: 404 }
  /**
   * Cannot be obtained now (DOM-10 "unavailable"): no network and not stored, a failed request
   * (NET-9), or a request that the source refused. `message` says why, for logs and test reports.
   */
  | { readonly status: 'error'; readonly message: string };

/**
 * Obtains one tile. The promise resolves with one of the three answers above; it rejects only
 * when `signal` is aborted, with the signal's reason.
 */
export type DemTileSource = (tile: DemTileKey, signal?: AbortSignal) => Promise<DemTileResult>;
