/**
 * The bytes of the decoded tiles an elevation service keeps (DEBUG-5's `Memory`): told at each
 * change of the kept set, not at each read.
 */
import { describe, expect, it } from 'vitest';
import { packHeights } from '../../../src/core/elevation/dem-heights';
import { ElevationService, type TileState } from '../../../src/core/elevation/elevation';

const SIZE = 4;

describe('the bytes of kept decoded tiles (DEBUG-5)', () => {
  it('follows each tile kept and each tile dropped for capacity, and not the reads', async () => {
    const source = (): Promise<TileState> =>
      Promise.resolve({ kind: 'heights', heights: packHeights(new Float64Array(SIZE * SIZE).fill(500), SIZE) });
    const reports: number[] = [];
    const elevation = new ElevationService({
      source,
      tileSize: SIZE,
      capacity: 2,
      onHeldBytes: (bytes) => reports.push(bytes),
    });
    const tile = (x: number) => elevation.tile({ z: 12, x, y: 1 });
    const one = (await tile(1))?.values.byteLength ?? 0;
    expect(one).toBeGreaterThan(0);
    await tile(2);
    await tile(1);
    await tile(3);
    expect(reports).toEqual([one, 2 * one, 2 * one]);
  });
});
