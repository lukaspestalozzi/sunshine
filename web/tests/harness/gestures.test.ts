import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as g from './gestures.ts';

const near = (actual: number, expected: number, tolerance = 1e-9): void => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected} ±${tolerance}`);
};
const length = (a: g.ScreenPoint, b: g.ScreenPoint): number => Math.hypot(b.x - a.x, b.y - a.y);

test('a segment moves in equal steps of at most 20 pt and ends exactly at its end', () => {
  const to = { x: 200, y: 325 };
  const points = g.segment({ x: 200, y: 425 }, to);
  assert.equal(points.length, 5);
  assert.deepEqual(points.at(-1), to);
  let at = { x: 200, y: 425 };
  for (const p of points) {
    assert.ok(length(at, p) <= g.MAX_MOVE_PT + 1e-9);
    at = p;
  }
  assert.equal(g.segment({ x: 0, y: 0 }, { x: 50, y: 0 }).length, 3);
  assert.equal(g.segment({ x: 0, y: 0 }, { x: 20, y: 0 }).length, 1);
  assert.equal(g.segment({ x: 0, y: 0 }, { x: 20.0001, y: 0 }).length, 2);
  // A move of length 0 is one event at the same point.
  assert.deepEqual(g.segment({ x: 3, y: 4 }, { x: 3, y: 4 }), [{ x: 3, y: 4 }]);
});

test('the moves of a path pass through each of its points', () => {
  const path = [
    { x: 0, y: 0 },
    { x: 30, y: 0 },
    { x: 30, y: 30 },
  ];
  const points = g.moves(path);
  assert.equal(points.length, 4);
  assert.deepEqual(points[1], { x: 30, y: 0 });
  assert.deepEqual(points.at(-1), { x: 30, y: 30 });
});

test('two fingers move together, each by at most 20 pt', () => {
  const steps = g.pairMoves(
    [
      { x: 180, y: 0 },
      { x: 220, y: 0 },
    ],
    [
      { x: 120, y: 0 },
      { x: 240, y: 0 },
    ],
  );
  assert.equal(steps.length, 3);
  assert.deepEqual(steps.at(-1), [
    { x: 120, y: 0 },
    { x: 240, y: 0 },
  ]);
});

test('a pinch keeps its centre and changes the distance of the fingers by the factor', () => {
  const window = { width: 400, height: 850 };
  const centre = { x: 200, y: 425 };
  for (const factor of [2, 4, 0.5, 0.125, 2 ** 0.25]) {
    const f = g.pinchFingers(centre, factor, window);
    assert.ok(f !== null);
    near(length(f.end[0], f.end[1]) / length(f.start[0], f.start[1]), factor, 1e-12);
    for (const pair of [f.start, f.end]) {
      near((pair[0].x + pair[1].x) / 2, centre.x);
      near((pair[0].y + pair[1].y) / 2, centre.y);
      for (const p of pair) assert.ok(g.inside(p, window));
    }
  }
  // One level in: from 40 pt to 80 pt, horizontally.
  assert.deepEqual(g.pinchFingers(centre, 2, window), {
    start: [
      { x: 180, y: 425 },
      { x: 220, y: 425 },
    ],
    end: [
      { x: 160, y: 425 },
      { x: 240, y: 425 },
    ],
  });
  // Where the window is too narrow for 16 times 40 pt, the fingers start nearer or turn vertical.
  const wide = g.pinchFingers(centre, 16, window);
  assert.ok(wide !== null);
  assert.ok(length(wide.end[0], wide.end[1]) <= 400);
  // Into a corner nothing fits.
  assert.equal(g.pinchFingers({ x: 5, y: 5 }, 32, window), null);
  assert.throws(() => g.pinchFingers(centre, 0, window), /factor above 0/);
});

test('a trackpad pinch is -100 ln(factor) of deltaY in parts of at most 10', () => {
  const parts = g.trackpadPinch(2);
  near(
    parts.reduce((a, b) => a + b, 0),
    -100 * Math.LN2,
    1e-9,
  );
  assert.equal(parts.length, 7);
  for (const part of parts) assert.ok(Math.abs(part) <= g.TRACKPAD_PART_PX);
  near(
    g.trackpadPinch(0.25).reduce((a, b) => a + b, 0),
    200 * Math.LN2,
    1e-9,
  );
});

test('two fingers turn by 45° about the centre in turns of 5° at a constant distance', () => {
  const centre = { x: 200, y: 425 };
  const pairs = g.rotation(centre, 50, 45);
  assert.equal(pairs.length, 10);
  for (const [a, b] of pairs) near(length(a, b), 100, 1e-9);
  const [a, b] = pairs.at(-1)!;
  near(a.x, 200 - 50 * Math.SQRT1_2);
  near(a.y, 425 - 50 * Math.SQRT1_2);
  near(b.x, 200 + 50 * Math.SQRT1_2);
  near(b.y, 425 + 50 * Math.SQRT1_2);
});

test('the directions of {dir} are those in which the finger moves', () => {
  assert.deepEqual(g.direction('left'), { x: -1, y: 0 });
  assert.deepEqual(g.direction('up'), { x: 0, y: -1 });
  assert.deepEqual(g.direction('down'), { x: 0, y: 1 });
  assert.throws(() => g.direction('north'), /no \{dir\}/);
});

test('a planned drag shorter than 20 pt goes 20 pt and comes back to its end', () => {
  assert.deepEqual(g.plannedPath({ x: 10, y: 10 }, { x: 30, y: 0 }), [
    { x: 10, y: 10 },
    { x: 40, y: 10 },
  ]);
  assert.deepEqual(g.plannedPath({ x: 10, y: 10 }, { x: -5, y: 0 }), [
    { x: 10, y: 10 },
    { x: -10, y: 10 },
    { x: 5, y: 10 },
  ]);
  assert.deepEqual(g.plannedPath({ x: 10, y: 10 }, { x: 0, y: 0 }), []);
});

test('a drag of a pan is centred on the crosshair and moves the finger against the offset', () => {
  const c = { x: 200, y: 425 };
  assert.deepEqual(g.panDrag(c, { x: 100, y: 0 }, 160), [
    { x: 250, y: 425 },
    { x: 150, y: 425 },
  ]);
  // Longer than the limit: the limit, in the same direction.
  const path = g.panDrag(c, { x: 300, y: 400 }, 100);
  near(length(path[0]!, path.at(-1)!), 100);
  near(path.at(-1)!.x - path[0]!.x, -60);
  near(path.at(-1)!.y - path[0]!.y, -80);
});

test('a drag on the tape is centred on the needle where the visible strip allows', () => {
  const visible = { left: 28, right: 372 };
  assert.equal(g.tapeDragStart(200, 100, visible), 250);
  assert.equal(g.tapeDragStart(200, -100, visible), 150);
  // Near the edge it is pushed inside: the finger moves from 365 to 35.
  assert.equal(g.tapeDragStart(200, 330, visible), 365);
  // A short drag needs the room of 20 pt.
  assert.equal(g.tapeDragStart(200, 8, visible), 210);
  // Longer than the strip: from its edge.
  assert.equal(g.tapeDragStart(200, 400, visible), 370);
  assert.equal(g.tapeDragStart(200, -400, visible), 30);
});

test('a drag longer than the visible strip lies within the tape where it fits there', () => {
  // At 00:05 the day's strip starts 8 pt left of the needle: it is visible from 192 to 372.
  const visible = { left: 192, right: 372 };
  const tape = { left: 28, right: 372 };
  // 300 pt to the right: from 50 to 350, centred on the needle, within the tape and the window.
  assert.equal(g.tapeDragStart(200, -300, visible, tape), 50);
  // 330 pt to the left: centred on the needle where the tape allows, from 365 to 35.
  assert.equal(g.tapeDragStart(200, 330, visible, tape), 365);
  // A drag that fits in the strip stays there.
  assert.equal(g.tapeDragStart(200, -100, visible, tape), 194);
  // Longer than the tape too: from the strip's edge, as before.
  assert.equal(g.tapeDragStart(200, -400, visible, tape), 194);
});

// The tape of 2025-12-21 in Zurich: 288 steps of 5 min, 8 pt each, the needle at 12:00 on x 200.
const DAY = Date.UTC(2025, 11, 20, 23, 0, 0);
const STEP = 300_000;
const iso = (t: number): string => new Date(t).toISOString().replace('.000Z', 'Z');
const read = (overrides: Partial<g.TapeRead> = {}): g.TapeRead => ({
  window: { width: 400, height: 850 },
  tape: { x: 28, y: 600, width: 344, height: 48 },
  strip: { x: 200 - 144 * 8, y: 608, width: 288 * 8, height: 32 },
  needle: { x: 199, y: 600, width: 2, height: 48 },
  steps: JSON.stringify(Array.from({ length: 288 }, (_, i) => ({ start: iso(DAY + i * STEP), state: 'sun' }))),
  needleTime: '2025-12-21T11:00:00Z',
  ...overrides,
});

test('the tape is read from its boxes and its readable states', () => {
  const state = g.tapeState(read());
  assert.equal(state.dayStart, DAY);
  assert.equal(state.dayEnd, DAY + 86_400_000);
  assert.equal(state.stepMs, STEP);
  near(state.scale, 8 / STEP, 1e-15);
  assert.deepEqual(state.visible, { left: 28, right: 372 });
  assert.deepEqual(state.tape, { left: 28, right: 372 });
  assert.equal(state.y, 624);
  assert.equal(state.needleX, 200);
  assert.equal(state.needleTime, Date.UTC(2025, 11, 21, 11, 0, 0));
  near(g.tapeX(state, state.needleTime), 200);
  // 12:11 is drawn 17.6 pt right of the needle; the middle of its step, 12:12:30, 20 pt.
  const t = g.tapeInstant(state, { h: 12, min: 11, s: 0, offsetMin: null }, 'Europe/Zurich');
  near(g.tapeX(state, t), 217.6);
  near(g.stepMiddle(state, t), 220);
  near(g.stepMiddle(state, g.tapeInstant(state, { h: 12, min: 20, s: 0, offsetMin: null }, 'Europe/Zurich')), 236);
  assert.deepEqual(g.selectedDate(state, 'Europe/Zurich'), { y: 2025, m: 12, d: 21 });
});

test('the steps are read as objects, as pairs or as instants alone', () => {
  const starts = Array.from({ length: 3 }, (_, i) => iso(DAY + i * STEP));
  for (const steps of [starts, starts.map((s) => [s, 'sun']), starts.map((start) => ({ start }))]) {
    assert.deepEqual(g.tapeState(read({ steps: JSON.stringify(steps) })).starts, [DAY, DAY + STEP, DAY + 2 * STEP]);
  }
});

test('a tape that the harness cannot read fails, naming what is missing', () => {
  assert.throws(() => g.tapeState(read({ strip: 'is not on the screen' })), /`#time-tape-strip` is not on the screen/);
  assert.throws(() => g.tapeState(read({ steps: null })), /no readable state `steps`/);
  assert.throws(() => g.tapeState(read({ steps: 'steps' })), /no JSON/);
  assert.throws(() => g.tapeState(read({ steps: '[]' })), /holds no steps/);
  assert.throws(() => g.tapeState(read({ steps: JSON.stringify([{ at: 1 }, { at: 2 }]) })), /has no start/);
  assert.throws(
    () => g.tapeState(read({ steps: JSON.stringify([iso(DAY), iso(DAY + STEP), iso(DAY + 3 * STEP)]) })),
    /not equally long/,
  );
  assert.throws(() => g.tapeState(read({ needleTime: null })), /no readable state `needle-time`/);
  assert.throws(() => g.tapeState(read({ needleTime: 'noon' })), /no instant/);
  assert.throws(() => g.tapeState(read({ strip: { x: 500, y: 608, width: 100, height: 32 } })), /no part/);
});

test('a time of the tape is of the selected day, also on the day the clocks go back', () => {
  // 2025-10-26 in Zurich: 25 h, 300 steps; 02:30 occurs twice and needs its offset.
  const start = Date.UTC(2025, 9, 25, 22, 0, 0);
  const steps = JSON.stringify(Array.from({ length: 300 }, (_, i) => iso(start + i * STEP)));
  const state = g.tapeState(read({ steps, needleTime: '2025-10-26T11:00:00Z' }));
  assert.equal(state.dayEnd - state.dayStart, 25 * 3_600_000);
  assert.equal(
    g.tapeInstant(state, { h: 2, min: 30, s: 0, offsetMin: 60 }, 'Europe/Zurich'),
    Date.UTC(2025, 9, 26, 1, 30, 0),
  );
  assert.throws(() => g.tapeInstant(state, { h: 2, min: 30, s: 0, offsetMin: null }, 'Europe/Zurich'), /twice/);
  // A time with an offset that leaves the day is not on it.
  assert.throws(
    () => g.tapeInstant(state, { h: 23, min: 30, s: 0, offsetMin: -600 }, 'Europe/Zurich'),
    /not on the selected day/,
  );
});
