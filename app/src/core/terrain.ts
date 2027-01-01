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

/**
 * The place of `position` in the pixels of DEM zoom `z`, or the one that lies so many pixels to the east and south of it.
 * Past the limits of the map there is none (EARTH-2).
 */
export function spotAt(position: Position, z: number, tilePx = TILE_PX, toEast = 0, toSouth = 0): Spot | null {
  if (Math.abs(position.lat) > MAX_LATITUDE) return null;
  const tilesAcross = 2 ** z;
  const pixels = tilePx * tilesAcross;
  const x = ((position.lon + 180) / 360) * pixels - 0.5 + toEast;
  const y = ((1 - northing(position.lat) / Math.PI) / 2) * pixels - 0.5 + toSouth;
  if (toSouth !== 0 && (y < -0.5 || y > pixels - 0.5)) return null;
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

/** Ground heights at the pixels of any DEM zoom, in metres. */
export interface Terrain {
  /** The height at these pixel coordinates (TERR-1): `NaN` where it is unknown, `Infinity` where its tile has yet to come. */
  heightAt(z: number, x: number, y: number): number;
}

/** The heights of a tile as a calculation keeps them: `base + step × value` metres, `NaN` where one is missing. */
export interface TileHeights {
  readonly values: Heights | Uint16Array<ArrayBuffer>;
  readonly base: number;
  readonly step: number;
}

/** What is known of a tile's heights. */
export type HeightsNow<Kept extends TileHeights = TileHeights> = Kept | 'unavailable' | 'to come';

/** The terrain of the elevation tiles. A calculation reads it at a million places, so it knows the tile that it read last. */
export class TileTerrain implements Terrain {
  private readonly tileOf: (tile: DemTile) => HeightsNow;
  private last: { readonly z: number; readonly x: number; readonly y: number; readonly heights: TileHeights | number } | null = null;

  constructor(tileOf: (tile: DemTile) => HeightsNow) {
    this.tileOf = tileOf;
  }

  heightAt(z: number, x: number, y: number): number {
    const west = Math.floor(x);
    const north = Math.floor(y);
    const east = x - west;
    const south = y - north;
    const [tileX, tileY] = [Math.floor(west / TILE_PX), Math.floor(north / TILE_PX)];
    const [column, row] = [west - tileX * TILE_PX, north - tileY * TILE_PX];
    if (column < TILE_PX - 1 && row < TILE_PX - 1) {
      let { last } = this;
      if (last?.x !== tileX || last.y !== tileY || last.z !== z) {
        const heights = this.heightsOf(z, tileX, tileY);
        // It can be there the next time.
        if (heights === Number.POSITIVE_INFINITY) return heights;
        last = { z, x: tileX, y: tileY, heights };
        this.last = last;
      }
      const { heights } = last;
      if (typeof heights === 'number') return heights;
      const { values, base, step } = heights;
      const pixel = row * TILE_PX + column;
      const upper = (values[pixel] as number) * (1 - east) + (values[pixel + 1] as number) * east;
      const lower = (values[pixel + TILE_PX] as number) * (1 - east) + (values[pixel + TILE_PX + 1] as number) * east;
      return base + step * (upper * (1 - south) + lower * south);
    }
    // The map ends in the north and in the south, half a pixel beyond the centres of its last pixels (EARTH-2).
    const bottom = TILE_PX * 2 ** z - 1;
    if (y < -0.5 || y > bottom + 0.5) return Number.NaN;
    const [above, below] = [Math.max(0, north), Math.min(bottom, north + 1)];
    const heights = [
      this.pixelAt(z, west, above),
      this.pixelAt(z, west + 1, above),
      this.pixelAt(z, west, below),
      this.pixelAt(z, west + 1, below),
    ] as const;
    if (heights.includes(Number.POSITIVE_INFINITY)) return Number.POSITIVE_INFINITY;
    const upper = heights[0] * (1 - east) + heights[1] * east;
    const lower = heights[2] * (1 - east) + heights[3] * east;
    return upper * (1 - south) + lower * south;
  }

  private pixelAt(z: number, column: number, row: number): number {
    const [tileX, tileY] = [Math.floor(column / TILE_PX), Math.floor(row / TILE_PX)];
    const heights = this.heightsOf(z, tileX, tileY);
    if (typeof heights === 'number') return heights;
    const { values, base, step } = heights;
    return base + step * (values[(row - tileY * TILE_PX) * TILE_PX + column - tileX * TILE_PX] as number);
  }

  /** The heights of a tile, or what stands for the height of all its pixels. */
  private heightsOf(z: number, x: number, y: number): TileHeights | number {
    const across = 2 ** z;
    if (y < 0 || y >= across) return Number.NaN;
    // The world goes on beyond the 180° meridian.
    const heights = this.tileOf({ z, x: (x + across) % across, y });
    if (heights === 'unavailable') return Number.NaN;
    return heights === 'to come' ? Number.POSITIVE_INFINITY : heights;
  }
}

/** At this DEM zoom or a coarser one, a tile that isn't published means open sea (TERR-2). */
export const SEA_ZOOM = 12;

/**
 * Heights in place of a tile that isn't published: those of the next coarser zoom at the centres of its pixels (TERR-2).
 * Null while they have yet to come.
 */
export function heightsFromCoarser({ z, x, y }: DemTile, terrain: Terrain): Heights | null {
  const at = (tile: number, pixel: number) => (tile * TILE_PX + pixel + 0.5) / 2 - 0.5;
  const height = (column: number, row: number) => terrain.heightAt(z - 1, at(x, column), at(y, row));
  const last = TILE_PX - 1;
  // Every coarser tile that it needs lies under one of its corners.
  const corners = [height(0, 0), height(last, 0), height(0, last), height(last, last)];
  if (corners.includes(Number.POSITIVE_INFINITY)) return null;
  const heights = new Float32Array(TILE_PX * TILE_PX);
  for (let pixel = 0; pixel < heights.length; pixel++) {
    heights[pixel] = height(pixel % TILE_PX, Math.floor(pixel / TILE_PX));
  }
  return heights;
}
