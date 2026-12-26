import { Gate, LIMITS } from './gate';
import type { Port, TileSource } from './port';

/** SRC-1 */
const ADDRESSES: Record<TileSource, (tile: string) => string> = {
  map: (tile) => `https://tile.opentopomap.org/${tile}.png`,
  elevation: (tile) => `https://tiles.mapterhorn.com/${tile}.webp`,
};

/** The website sends its requests itself, through one gate per server and tab (AD-4). */
export function website(): Port {
  const gates = { map: new Gate(LIMITS.map), elevation: new Gate(LIMITS.elevation) };
  return {
    tile: (source, z, x, y, signal) => gates[source].get(ADDRESSES[source](`${z}/${x}/${y}`), signal),
  };
}
