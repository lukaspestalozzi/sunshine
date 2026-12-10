/**
 * Terrarium decoding (DOM-8, ELEV-1, ELEV-2): a pixel's height is R × 256 + G + B / 256 − 32768 m,
 * from the exact colour values. A tile is undecodable when its image is not 512 × 512 px or any
 * pixel lies outside −1000 … 15 383.5 m.
 */
import { packUnits, type TileHeights } from './dem-heights';

export const MIN_HEIGHT_M = -1000;
export const MAX_HEIGHT_M = 15_383.5;
export const DEM_TILE_PX = 512;

/** The height of one Terrarium colour, in metres. */
export function heightOf(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Heights in 1/256 m units above −32768 m, the colour read as one 24-bit number. */
const MIN_UNITS = (MIN_HEIGHT_M + 32768) * 256;
const MAX_UNITS = (MAX_HEIGHT_M + 32768) * 256;

/**
 * The heights of a decoded tile, or undefined when the tile is undecodable (ELEV-2). Alpha is
 * ignored: the tiles have none, and libwebp reports 255.
 */
export function heightsFromRgba(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  size = DEM_TILE_PX,
): TileHeights | undefined {
  if (width !== size || height !== size || data.length < size * size * 4) return undefined;
  const count = size * size;
  const units = new Int32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const u = ((data[p] as number) << 16) | ((data[p + 1] as number) << 8) | (data[p + 2] as number);
    if (u < MIN_UNITS || u > MAX_UNITS) return undefined;
    units[i] = u;
  }
  return packUnits(units, size, 1 / 256, -32768);
}
