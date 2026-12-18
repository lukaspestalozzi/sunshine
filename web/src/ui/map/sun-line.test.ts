import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTROL_MARGIN, entryDistance, SYMBOL_RADIUS, sunLineLength } from './sun-line.ts';

const VIEW = { widthPt: 400, heightPt: 850 };
const near = (a: number, b: number, e = 1e-9): boolean => Math.abs(a - b) <= e;

test('a ray enters a box at its near edge; inside it is 0; a miss is Infinity', () => {
  const box = { x: 100, y: -10, w: 20, h: 20 };
  assert.ok(near(entryDistance(0, 0, 1, 0, box), 100));
  assert.equal(entryDistance(110, 0, 1, 0, box), 0);
  assert.equal(entryDistance(0, 0, -1, 0, box), Number.POSITIVE_INFINITY);
  assert.equal(entryDistance(0, 0, 0, 1, box), Number.POSITIVE_INFINITY);
  assert.ok(near(entryDistance(0, 0, Math.SQRT1_2, Math.SQRT1_2, { x: 50, y: 50, w: 10, h: 10 }), 50 * Math.SQRT2));
});

test('the sun line is two ninths of the shorter side long without controls in its way (INFO-10)', () => {
  for (const azimuth of [0, 90, 127, 180, 270]) assert.ok(near(sunLineLength(VIEW, azimuth, []), (400 * 2) / 9));
  assert.ok(near(sunLineLength({ widthPt: 850, heightPt: 400 }, 180, []), (400 * 2) / 9));
});

test('the sun line stops before a control, with room for its symbol (INFO-10)', () => {
  const panel = { x: 0, y: 500, w: 400, h: 350 }; // from 75 pt below the crosshair
  const room = SYMBOL_RADIUS + CONTROL_MARGIN;
  assert.ok(near(sunLineLength(VIEW, 180, [panel]), 75 - room));
  assert.ok(near(sunLineLength(VIEW, 0, [panel]), (400 * 2) / 9), 'a control behind the line is no limit');
  const top = { x: 8, y: 8, w: 384, h: 410 }; // ends 7 pt above the crosshair
  assert.equal(sunLineLength(VIEW, 0, [top]), 0, 'no room: no line');
  assert.ok(near(sunLineLength(VIEW, 90, [panel, { x: 8, y: 8, w: 384, h: 200 }]), (400 * 2) / 9));
});
