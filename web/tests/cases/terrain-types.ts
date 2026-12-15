// The terrain interfaces of the app as the case runner holds them (design D4.2). They are written
// here by their shape, so that the runner and its terrains type-check on their own; the app's
// `RawTile`, `RawTileSource` and `Terrain` of core/terrain.ts have the same shape.

import type { TileKey } from '../../src/core/types.ts';

/** A raw elevation tile as the app's terrain takes it. */
export type RawTile =
  | { readonly kind: 'bytes'; readonly bytes: Uint8Array }
  | { readonly kind: 'not-published' } // a 404 (TERR-2)
  | { readonly kind: 'failed' }; // NETW-6

/** One entry per key, in order. */
export interface RawTileSource {
  get(keys: readonly TileKey[]): Promise<RawTile[]>;
}

export interface Terrain {
  /** Makes the tiles available; never rejects. */
  ensure(keys: readonly TileKey[]): Promise<void>;
  /** The height at a position in global pixel coordinates of DEM zoom z (TERR-1); NaN where it is unknown. */
  heightAt(z: number, px: number, py: number): number;
  /** The ids of the different tiles read so far (README 2.4: the checks on tiles count tile reads). */
  readonly tilesRead: ReadonlySet<string>;
}
