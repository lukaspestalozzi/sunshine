/**
 * Decoded heights of one DEM tile, kept exactly (ELEV-2) and compactly: as 16-bit values v with a
 * per-tile base and a power-of-two step (height = base + step · v), which every real Mapterhorn
 * tile fits (1/4 m steps at zooms 10–13, 1/8 m at 14); a tile that does not fit, such as one of
 * 1/256 m values spanning more than 256 m, is kept as 32-bit floats, still exact for every
 * Terrarium value (24 significant bits).
 */

export interface TileHeights {
  /** S: the tile is S × S pixels, rows from the top. */
  readonly size: number;
  readonly values: Uint16Array | Float32Array;
  readonly base: number;
  readonly step: number;
}

/** The height of pixel (column, row) of the tile. */
export function pixelHeight(t: TileHeights, column: number, row: number): number {
  return t.base + t.step * (t.values[row * t.size + column] as number);
}

/**
 * Packs heights given as integers `units[i]` of `unitM` metres above `offsetM`, exactly. `unitM`
 * and `offsetM` must make `offsetM + unitM · u` exact in binary (Terrarium: 1/256 m, −32768 m).
 */
export function packUnits(units: Int32Array, size: number, unitM: number, offsetM: number): TileHeights {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < units.length; i++) {
    const u = units[i] as number;
    if (u < min) min = u;
    if (u > max) max = u;
  }
  let bits = 0;
  for (let i = 0; i < units.length; i++) bits |= (units[i] as number) - min;
  // The largest power of two that divides every offset from the minimum.
  const shift = bits === 0 ? 0 : 31 - Math.clz32(bits & -bits);
  if ((max - min) >> shift <= 0xffff) {
    const values = new Uint16Array(units.length);
    for (let i = 0; i < units.length; i++) values[i] = ((units[i] as number) - min) >> shift;
    return { size, values, base: offsetM + unitM * min, step: unitM * 2 ** shift };
  }
  const values = new Float32Array(units.length);
  for (let i = 0; i < units.length; i++) values[i] = offsetM + unitM * (units[i] as number);
  return { size, values, base: 0, step: 1 };
}

/**
 * Packs heights in metres (synthetic tiles, tiles resampled from a coarser zoom): exactly as 16-bit
 * values where they are multiples of 1/256 m, else as 32-bit floats.
 */
export function packHeights(heights: ArrayLike<number>, size: number): TileHeights {
  const units = new Int32Array(heights.length);
  let whole = true;
  for (let i = 0; i < heights.length; i++) {
    const u = ((heights[i] as number) + 32768) * 256;
    if (!Number.isInteger(u) || u < 0 || u > 0x7fffffff) {
      whole = false;
      break;
    }
    units[i] = u;
  }
  if (whole) return packUnits(units, size, 1 / 256, -32768);
  return { size, values: Float32Array.from(heights), base: 0, step: 1 };
}
