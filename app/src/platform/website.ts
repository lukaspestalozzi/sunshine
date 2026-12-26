import { computed, signal } from '@preact/signals';
import { Gate, LIMITS } from './gate';
import type { Port, TileSource } from './port';

/** SRC-1 */
const ADDRESSES: Record<TileSource, (tile: string) => string> = {
  map: (tile) => `https://tile.opentopomap.org/${tile}.png`,
  elevation: (tile) => `https://tiles.mapterhorn.com/${tile}.webp`,
};

/** The old website uses the same storage (AD-10). */
const STATE = 'sunshine2:state';

/** The website sends its requests itself, through one gate per server and tab (AD-4). */
export function website(): Port {
  const gates = { map: new Gate(LIMITS.map), elevation: new Gate(LIMITS.elevation) };
  const isOnline = signal(navigator.onLine);
  for (const change of ['online', 'offline']) {
    window.addEventListener(change, () => {
      isOnline.value = navigator.onLine;
    });
  }
  return {
    tile: (source, z, x, y, signal) => gates[source].get(ADDRESSES[source](`${z}/${x}/${y}`), signal),
    start: { isLaunch: true, kept: whereAllowed(() => localStorage?.getItem(STATE)) ?? null },
    keep: (state) => {
      whereAllowed(() => localStorage?.setItem(STATE, state));
    },
    isOnline,
    isSlowed: computed(() => gates.map.isSlowed.value || gates.elevation.isSlowed.value),
  };
}

/**
 * A browser may refuse the storage, have no room left, or give no storage at all, as a web view in another app. The
 * website then works without it (STATE-4).
 */
function whereAllowed<T>(use: () => T): T | undefined {
  try {
    return use();
  } catch (error) {
    if (error instanceof DOMException) return undefined;
    throw error;
  }
}
