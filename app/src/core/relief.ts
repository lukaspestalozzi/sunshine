import { type Heights, TILE_PX, type TileHeights } from './terrain';

/** The blocks of pixels whose highest point is known, by their side in pixels. */
export const BLOCK_PX = 32;
export const SMALL_BLOCK_PX = 8;
export const BLOCKS = TILE_PX / BLOCK_PX;
export const SMALL_BLOCKS = TILE_PX / SMALL_BLOCK_PX;

/** A tile for the overlay (AD-7): heights in 16 bits, and how high its blocks reach, so that a ray can skip most of it. */
export interface Relief extends TileHeights {
  /** The highest point of each block in metres, `Infinity` where a height is missing. */
  readonly peaks: Float32Array<ArrayBuffer>;
  /**
   * The highest point of each small block with its neighbours to the right and below, which holds for every line of at most
   * 8 pixels that begins in it. `Infinity` where one of them lies in the next tile, or a height is missing.
   */
  readonly smallPeaks: Float32Array<ArrayBuffer>;
}

const LARGEST = 65_535;
/** A Float32 rounds. A peak must not come out below its own terrain. */
const ROUNDING_M = 0.001;

/**
 * The heights of a tile in 16 bits, half of what they take as they come: between the lowest and the highest one there are
 * 65 535 steps, 7 cm each if it reached from the sea to the top of Mont Blanc.
 */
export function inSixteenBits(heights: Heights): TileHeights {
  let lowest = Infinity;
  let highest = -Infinity;
  let hasGaps = false;
  for (let i = 0; i < heights.length; i++) {
    const height = heights[i] as number;
    if (height < lowest) lowest = height;
    if (height > highest) highest = height;
    if (height !== height) hasGaps = true;
  }
  // 16 bits have no `NaN`. Tiles with gaps are rare: they come from coarser ones that are missing in part (TERR-2).
  if (hasGaps) return { values: heights, base: 0, step: 1 };
  const base = lowest;
  const step = (highest - lowest) / LARGEST || 1;
  const values = new Uint16Array(heights.length);
  for (let i = 0; i < heights.length; i++) values[i] = ((heights[i] as number) - base) / step + 0.5;
  return { values, base, step };
}

export function reliefOf(heights: Heights): Relief {
  const { values, base, step } = inSixteenBits(heights);

  const small = new Float32Array(SMALL_BLOCKS ** 2);
  for (let block = 0; block < small.length; block++) {
    const first = (block >> 6) * SMALL_BLOCK_PX * TILE_PX + (block % SMALL_BLOCKS) * SMALL_BLOCK_PX;
    let most = -Infinity;
    for (let row = first; row < first + SMALL_BLOCK_PX * TILE_PX; row += TILE_PX) {
      for (let pixel = row; pixel < row + SMALL_BLOCK_PX; pixel++) {
        const value = values[pixel] as number;
        if (!(value <= most)) most = value === value ? value : Infinity;
      }
    }
    small[block] = base + step * most + ROUNDING_M;
  }
  const peaks = new Float32Array(BLOCKS ** 2).fill(-Infinity);
  const smallPeaks = new Float32Array(SMALL_BLOCKS ** 2).fill(Infinity);
  const at = (column: number, row: number) => small[row * SMALL_BLOCKS + column] as number;
  for (let row = 0; row < SMALL_BLOCKS; row++) {
    for (let column = 0; column < SMALL_BLOCKS; column++) {
      const block = (row >> 2) * BLOCKS + (column >> 2);
      peaks[block] = Math.max(peaks[block] as number, at(column, row));
      if (row === SMALL_BLOCKS - 1 || column === SMALL_BLOCKS - 1) continue;
      smallPeaks[row * SMALL_BLOCKS + column] = Math.max(
        at(column, row), at(column + 1, row), at(column, row + 1), at(column + 1, row + 1),
      );
    }
  }
  return { values, base, step, peaks, smallPeaks };
}
