import { MAX_LATITUDE, northing, type Position } from './map';

/** Pixels along one side of an elevation tile. */
export const TILE_PX = 512;

/** The altitude is read at this DEM zoom (TERR-3). */
export const ALTITUDE_ZOOM = 12;

/** Heights outside this range are no heights of this earth (TERR-1). */
const LOWEST_M = -1000;
const HIGHEST_M = 15383.5;

/** A tile of the elevation data, as in the request of SRC-1. */
export interface DemTile {
  readonly z: number;
  readonly x: number;
  readonly y: number;
}

/** The heights of a tile's pixels in metres, row by row from the top left. */
export type Heights = Float32Array<ArrayBuffer>;

/** One of the four pixels around a position, with its share in the height there. */
export interface Corner {
  readonly tile: DemTile;
  readonly column: number;
  readonly row: number;
  readonly weight: number;
}

/** Where a position lies between the pixel centres (TERR-1). */
export interface Spot {
  readonly corners: readonly Corner[];
  /** The tiles of the corners, each once. */
  readonly tiles: readonly DemTile[];
  readonly fractionEast: number;
  readonly fractionSouth: number;
}

/** The height that a pixel's colour stands for, in metres. */
export const heightOfColour = (red: number, green: number, blue: number) => red * 256 + green + blue / 256 - 32768;

/** The heights of a decoded tile, or null when TERR-1 doesn't accept it as a tile. */
export function heightsOf(rgba: Uint8ClampedArray, width: number, height: number): Heights | null {
  if (width !== TILE_PX || height !== TILE_PX) return null;
  // A pixel has 24 bits, and a Float32 holds as many: every height is exact.
  const heights = new Float32Array(width * height);
  for (let pixel = 0; pixel < heights.length; pixel++) {
    const at = 4 * pixel;
    const metres = heightOfColour(rgba[at] as number, rgba[at + 1] as number, rgba[at + 2] as number);
    if (metres < LOWEST_M || metres > HIGHEST_M) return null;
    heights[pixel] = metres;
  }
  return heights;
}

/** The place of `position` in the pixels of DEM zoom `z`. Past the limits of the map there is none (EARTH-2). */
export function spotAt(position: Position, z: number, tilePx = TILE_PX): Spot | null {
  if (Math.abs(position.lat) > MAX_LATITUDE) return null;
  const tilesAcross = 2 ** z;
  const pixels = tilePx * tilesAcross;
  const x = ((position.lon + 180) / 360) * pixels - 0.5;
  const y = ((1 - northing(position.lat) / Math.PI) / 2) * pixels - 0.5;
  const west = Math.floor(x);
  const north = Math.floor(y);
  const fractionEast = x - west;
  const fractionSouth = y - north;

  const tiles: DemTile[] = [];
  const corner = (east: 0 | 1, south: 0 | 1): Corner => {
    // The world goes on beyond the 180° meridian. It ends in the north and in the south, where the
    // last row of pixels stands for the half pixel beyond its centres.
    const column = (west + east + pixels) % pixels;
    const row = Math.min(pixels - 1, Math.max(0, north + south));
    const [tileX, tileY] = [Math.floor(column / tilePx), Math.floor(row / tilePx)];
    let tile = tiles.find((known) => known.x === tileX && known.y === tileY);
    if (!tile) {
      tile = { z, x: tileX, y: tileY };
      tiles.push(tile);
    }
    return {
      tile,
      column: column - tileX * tilePx,
      row: row - tileY * tilePx,
      weight: (east ? fractionEast : 1 - fractionEast) * (south ? fractionSouth : 1 - fractionSouth),
    };
  };
  return { corners: [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)], tiles, fractionEast, fractionSouth };
}

/** The height at a spot: the bilinear interpolation of its corners (TERR-1). */
export function heightAt(spot: Spot, heightsOfTile: (tile: DemTile) => ArrayLike<number>, tilePx = TILE_PX): number {
  let height = 0;
  for (const { tile, column, row, weight } of spot.corners) {
    height += weight * (heightsOfTile(tile)[row * tilePx + column] as number);
  }
  return height;
}
