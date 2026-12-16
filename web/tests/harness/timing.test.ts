import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COUNTED_RUNS,
  differentTiles,
  elevationTilesOf,
  median,
  UNCOUNTED_RUNS,
  unreportedTiles,
  zoomOfTile,
} from './timing.ts';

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

test('BUDGET-5: the elevation tiles of the request log, in the order sent', () => {
  const elevation = (z: number, x: number, y: number) => ({ tile: { tiles: 'elevation' as const, key: { z, x, y } } });
  const log = [
    elevation(12, 2137, 1445),
    { tile: { tiles: 'map' as const, key: { z: 14, x: 1, y: 2 } } },
    { tile: null },
    elevation(11, 1068, 722),
    elevation(12, 2137, 1445),
  ];
  assert.deepEqual(elevationTilesOf(log), ['12/2137/1445', '11/1068/722', '12/2137/1445']);
  assert.deepEqual(elevationTilesOf([]), []);
});

test('step 198: every tile that the cold run asked for must be reported as read', () => {
  assert.deepEqual(unreportedTiles(['12/1/1', '12/1/2', '12/1/1'], ['12/1/2', '12/1/1']), []);
  assert.deepEqual(unreportedTiles([], []), []);
  // Tiles that the work held already are read without a request.
  assert.deepEqual(unreportedTiles(['12/1/1', '12/9/9'], ['12/1/1']), []);
  // A work that reports fewer tiles than it asked for: its own count would pass a limit that the log does not.
  assert.deepEqual(unreportedTiles(['12/1/1'], ['12/1/1', '12/1/2', '11/0/0', '12/1/2']), ['12/1/2', '11/0/0']);
  assert.deepEqual(unreportedTiles([], ['12/1/1']), ['12/1/1']);
});
