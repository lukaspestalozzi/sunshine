/** The dealt shards of the web scenarios (support/shard.ts, change speed-up-ci-scenarios). */
import { describe, expect, test } from 'vitest';
import { outsideShard } from '../support/shard';

const inShard = (tests: number[], current: number, total: number): number[] => {
  const out = new Set(outsideShard(tests, { current, total }));
  return tests.filter((t) => !out.has(t));
};

describe('dealing the tests out to shards', () => {
  test.each([
    [1545, 4],
    [1528, 4],
    [10, 3],
    [3, 4],
    [0, 4],
    [7, 1],
  ])('%i tests in %i shards: each test in exactly one shard, sizes within 1', (n, total) => {
    const tests = Array.from({ length: n }, (_, k) => k);
    const shards = Array.from({ length: total }, (_, i) => inShard(tests, i + 1, total));
    expect(shards.flat().sort((a, b) => a - b)).toEqual(tests);
    const sizes = shards.map((s) => s.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
  test('consecutive tests go to different shards', () => {
    const tests = Array.from({ length: 12 }, (_, k) => k);
    expect(inShard(tests, 1, 4)).toEqual([0, 4, 8]);
    expect(inShard(tests, 4, 4)).toEqual([3, 7, 11]);
  });
});
