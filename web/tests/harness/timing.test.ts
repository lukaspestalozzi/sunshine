import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COUNTED_RUNS, differentTiles, median, UNCOUNTED_RUNS, zoomOfTile } from './timing.ts';

test('D6.3: 2 runs that do not count, then the median of 5', () => {
  assert.equal(UNCOUNTED_RUNS, 2);
  assert.equal(COUNTED_RUNS, 5);
  assert.equal(median([3, 9, 4, 1, 5]), 4);
  assert.equal(median([2, 1]), 1.5);
  assert.throws(() => median([]), /no values/);
});

test('BUDGET-5: the different tiles read, of the zooms given', () => {
  const read = ['12/2137/1445', '12/2137/1445', '13/4274/2890', '11/1068/722'];
  assert.deepEqual(differentTiles(read, null), ['12/2137/1445', '13/4274/2890', '11/1068/722']);
  assert.deepEqual(differentTiles(read, [12]), ['12/2137/1445']);
  assert.deepEqual(differentTiles(read, [12, 13]), ['12/2137/1445', '13/4274/2890']);
  assert.equal(zoomOfTile('14/1/2'), 14);
  assert.throws(() => zoomOfTile('elevation/14/1/2'), /no z\/x\/y/);
});
