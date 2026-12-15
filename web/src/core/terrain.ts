// Decoded tiles, the fallbacks of TERR-2, the altitude and the count of tiles read (TERR-2, TERR-3,
// BUDGET-5; D4.2). A typed stub: package 15 writes the bodies.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does
// biome-ignore-all lint/complexity/noUselessConstructor: the constructor's signature is D4's

import type { LatLon, TileKey } from './types.ts';

/** The decoder of `core/webp.ts` (D4.2), which package 03 writes beside this package: the same shape, named
 *  here until both are merged. Package 15 imports the type from `./webp.ts` instead. */
interface WebpDecoder {
  decode(bytes: Uint8Array): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }>;
}

export type RawTile =
  | { readonly kind: 'bytes'; readonly bytes: Uint8Array }
  /** a 404 (TERR-2) */
  | { readonly kind: 'not-published' }
  /** NETW-6 */
  | { readonly kind: 'failed' };

/** Resolves with one entry per key, in order. May be called again for a key that failed. */
export interface RawTileSource {
  get(keys: readonly TileKey[]): Promise<RawTile[]>;
}

export interface Terrain {
  /** Makes the tiles available; never rejects. A tile that failed stays unavailable in this Terrain. */
  ensure(keys: readonly TileKey[]): Promise<void>;
  /** The height at a world position, in tile pixels of zoom z, by the rules of TERR-1 to TERR-3
   *  (TERR-2's fallbacks included). NaN where it is unknown. Throws if a needed tile was never ensured. */
  heightAt(z: number, px: number, py: number): number;
  /** The ids of the different tiles read so far (BUDGET-5, step 198). */
  readonly tilesRead: ReadonlySet<string>;
}

export class TileTerrain implements Terrain {
  readonly tilesRead: ReadonlySet<string> = new Set<string>();

  constructor(source: RawTileSource, decoder: WebpDecoder, opts?: { maxDecodedTiles?: number }) {}

  ensure(keys: readonly TileKey[]): Promise<void> {
    throw new Error('not implemented: TileTerrain.ensure');
  }

  heightAt(z: number, px: number, py: number): number {
    throw new Error('not implemented: TileTerrain.heightAt');
  }

  /** Forgets failed tiles so that they are asked for again (NETW-8: the need changed or the network returned). */
  forgetFailures(): void {
    throw new Error('not implemented: TileTerrain.forgetFailures');
  }
}

/** At most 4 of zoom 12. */
export function altitudeTiles(p: LatLon): TileKey[] {
  throw new Error('not implemented: altitudeTiles');
}

/** TERR-3; NaN unknown. */
export function altitude(terrain: Terrain, p: LatLon): number {
  throw new Error('not implemented: altitude');
}
