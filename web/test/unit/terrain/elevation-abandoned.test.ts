/**
 * A tile load that every reader gave up is abandoned (aborted); a reader that comes before its
 * clean-up must start a new load, not join the aborted one (ELEV-8, ELEV-11: the altitude of the
 * location where the crosshair rests is determined).
 */
import { describe, expect, it } from 'vitest';
import { packHeights } from '../../../src/core/elevation/dem-heights';
import { ElevationService, type TileState } from '../../../src/core/elevation/elevation';

const SIZE = 4;
const KEY = { z: 12, x: 2137, y: 1445 };

describe('an abandoned tile load (ELEV-8)', () => {
  it('is not joined by a reader that comes right after it was given up', async () => {
    let loads = 0;
    const source = (_key: unknown, signal?: AbortSignal): Promise<TileState> => {
      loads++;
      return new Promise((resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
        // The second load is answered; the first is only ever abandoned.
        if (loads === 2)
          resolve({ kind: 'heights', heights: packHeights(new Float64Array(SIZE * SIZE).fill(500), SIZE) });
      });
    };
    const elevation = new ElevationService({ source, tileSize: SIZE });
    const first = new AbortController();
    const gone = elevation.tile(KEY, first.signal);
    first.abort(new Error('moved on'));
    const again = elevation.tile(KEY, new AbortController().signal);
    await expect(gone).rejects.toThrow('moved on');
    const heights = await again;
    expect(heights).not.toBeNull();
    expect(loads).toBe(2);
  });
});
