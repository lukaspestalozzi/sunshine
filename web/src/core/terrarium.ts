// Terrarium decoding (TERR-1): the heights of an elevation tile from its exact RGB values.

/** The side of an elevation tile in px (TERR-1). */
export const TILE_PX = 512;

/** TERR-1: "A tile that ... holds a height below −1000 m or above 15383.5 m is unavailable." */
const MIN_HEIGHT_M = -1000;
const MAX_HEIGHT_M = 15383.5;

/** TERR-1: height = R·256 + G + B/256 − 32768 m, from the exact RGB values. */
export function terrariumHeight(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/**
 * RGBA of 512 x 512 px to heights, row by row from the top left; alpha is not read. A height is
 * a multiple of 1/256 m below 2^15 m, so a Float32Array holds it exactly.
 *
 * Throws where TERR-1 calls the tile unavailable: on another size (NETW-6: an unreadable answer)
 * and on a height below −1000 m or above 15383.5 m.
 */
export function decodeTerrarium(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Float32Array {
  if (width !== TILE_PX || height !== TILE_PX) {
    throw new Error(`an elevation tile is ${TILE_PX} x ${TILE_PX} px, this one is ${width} x ${height} px (TERR-1)`);
  }
  const pixels = TILE_PX * TILE_PX;
  if (rgba.length !== pixels * 4) {
    throw new Error(`an elevation tile holds ${pixels * 4} bytes of RGBA, this one ${rgba.length} (TERR-1)`);
  }
  const heights = new Float32Array(pixels);
  for (let i = 0, p = 0; i < pixels; i++, p += 4) {
    const h = terrariumHeight(rgba[p]!, rgba[p + 1]!, rgba[p + 2]!);
    if (h < MIN_HEIGHT_M || h > MAX_HEIGHT_M) {
      throw new Error(
        `an elevation tile holds heights from ${MIN_HEIGHT_M} m to ${MAX_HEIGHT_M} m, this one ${h} m at column ${i % TILE_PX}, row ${Math.floor(i / TILE_PX)} (TERR-1)`,
      );
    }
    heights[i] = h;
  }
  return heights;
}
