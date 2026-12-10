/**
 * The debug box's `Memory` (DEBUG-5): the bytes of the elevation tiles kept now, summed over every
 * part that keeps them (held files, the altitude's decoded tiles, each worker's decoded tiles).
 */
import { describe, expect, it } from 'vitest';
import { createTileMemory } from '../../../src/app/tile-memory';

describe('the memory of kept elevation tiles (DEBUG-5)', () => {
  it('sums the latest bytes of every part, at each report', () => {
    const totals: number[] = [];
    const memory = createTileMemory((bytes) => totals.push(bytes));
    memory.set('held files', 1000);
    memory.set('worker F', 524_288);
    memory.set('worker F', 1_048_576);
    memory.set('worker B', 262_144);
    memory.set('held files', 0);
    expect(totals).toEqual([1000, 525_288, 1_049_576, 1_311_720, 1_310_720]);
    expect(memory.total()).toBe(1_310_720);
  });
});
