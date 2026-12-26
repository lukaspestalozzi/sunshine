import { Gate, MAP_LIMITS } from './gate';
import type { Port } from './port';

/** The website sends its requests itself, through one gate per server and tab (AD-4). */
export function website(): Port {
  const gates = { map: new Gate(MAP_LIMITS) };
  return {
    tile: (source, z, x, y, signal) =>
      gates[source].get(`https://tile.opentopomap.org/${z}/${x}/${y}.png`, signal),
  };
}
