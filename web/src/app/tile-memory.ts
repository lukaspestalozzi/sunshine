/**
 * The debug box's `Memory` (DEBUG-5): what the elevation tiles kept in memory take now, the sum of
 * every part that keeps them, each reported by its owner when it changes:
 *
 * - `held files`: the compressed files and 404s held on the main thread (services/tiles/dem-bytes);
 * - `altitude`: the main thread's decoded zoom-12 tiles (app/terrain.ts);
 * - `worker F`: engine worker F's decoded tiles, reported by its host (`onMemory`);
 * - other workers add their own part the same way, such as the overlay's worker B.
 */
export interface TileMemory {
  /** The bytes one part keeps now. */
  set(part: string, bytes: number): void;
  /** The sum of all parts now. */
  total(): number;
}

export function createTileMemory(onTotal: (bytes: number) => void): TileMemory {
  const parts = new Map<string, number>();
  let sum = 0;
  return {
    set(part, bytes) {
      sum += bytes - (parts.get(part) ?? 0);
      parts.set(part, bytes);
      onTotal(sum);
    },
    total: () => sum,
  };
}
