import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Box, distance, edge, gapOn, grow, intersect, overlap, overlaps } from './boxes.ts';

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });

test('the gap on each side is measured between the facing edges', () => {
  const a = box(10, 10, 48, 48);
  const b = box(10, 100, 48, 48);
  assert.equal(gapOn(a, 'above', b), 42);
  assert.equal(gapOn(b, 'below', a), 42);
  assert.ok(gapOn(a, 'below', b) < 0);
  assert.equal(gapOn(box(0, 0, 10, 10), 'left of', box(18, 0, 5, 5)), 8);
  assert.equal(gapOn(box(18, 0, 5, 5), 'right of', box(0, 0, 10, 10)), 8);
});

test('the distance is the straight line between boxes, and negative where they overlap', () => {
  assert.equal(distance(box(0, 0, 10, 10), box(18, 0, 10, 10)), 8);
  assert.equal(distance(box(0, 0, 10, 10), box(13, 14, 10, 10)), 5);
  assert.equal(distance(box(0, 0, 10, 10), box(10, 0, 10, 10)), 0);
  assert.equal(distance(box(0, 0, 10, 10), box(7, 2, 10, 10)), -3);
});

test('boxes overlap only by more than the edge tolerance in both directions', () => {
  assert.equal(overlap(box(0, 0, 10, 10), box(10, 0, 10, 10)), false);
  assert.equal(overlap(box(0, 0, 10, 10), box(9.6, 0, 10, 10)), false);
  assert.equal(overlap(box(0, 0, 10, 10), box(9, 0, 10, 10)), true);
  assert.equal(overlap(box(0, 0, 10, 10), box(5, 9.8, 10, 10)), false);
  assert.deepEqual(overlaps(box(0, 0, 10, 10), box(4, 20, 10, 10)), { x: 6, y: -10 });
});

test('edges, intersections and grown boxes', () => {
  const b = box(2, 3, 10, 20);
  assert.deepEqual(
    ['left', 'top', 'right', 'bottom'].map((w) => edge(b, w as 'left')),
    [2, 3, 12, 23],
  );
  assert.deepEqual(intersect(b, box(10, 0, 10, 10)), box(10, 3, 2, 7));
  assert.equal(intersect(b, box(12, 0, 10, 10)), null);
  assert.deepEqual(grow(b, 8), box(-6, -5, 26, 36));
});
