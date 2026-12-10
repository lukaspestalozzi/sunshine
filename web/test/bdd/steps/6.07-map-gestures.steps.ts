/**
 * STEPS.md 6.7 Map gestures: steps 62–73 and 220. The finger (or the mouse after step 47) acts on
 * the map and the map's content follows it. Touch: Chromium's emulated touch screen through CDP
 * (several fingers, fractional points); in Firefox and WebKit only taps are touches and the other
 * gestures use the mouse (step 216).
 */
import { INPUT } from '../../../src/e2e/test-api';
import { when } from '../support/define';
import { GESTURE } from '../support/limits';
import type { Dir, Point, Position } from '../support/params';
import type { ScenarioWorld, XY } from '../support/world';

const UNIT: Record<Dir, XY> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};

const plus = (a: XY, d: XY, n = 1): XY => ({ x: a.x + d.x * n, y: a.y + d.y * n });

when(62, 'the user drags the map {n} pt {dir}', async (w, { p: [n, dir] }) => {
  // One drag from the crosshair, without a fling.
  const c = await w.crosshair();
  await w.drag(c, plus(c, UNIT[dir as Dir], n as number));
  await w.sigma();
});

when(63, 'the user drags the map from {point} to {point}', async (w, { p: [a, b] }) => {
  await w.drag(await w.point(a as Point), await w.point(b as Point));
  await w.sigma();
});

/** The camera's centre now. */
const centre = (w: ScenarioWorld): Promise<{ lat: number; lon: number }> => w.seam((api) => api.camera.get(), null);

when(64, 'the user pans the map to {position}', async (w, { p: [pos] }) => {
  // As many drags as needed until the map centre is the position (±0.0001°); the zoom stays. A
  // drag moves the content with the finger, so a drag by (crosshair − where the position is drawn)
  // brings it under the crosshair; far positions take several drags inside the window. A correction
  // shorter than 15 pt is made of two drags (out 50 pt, back), so that no drag is a tap (MAP-8).
  const target = pos as Position;
  for (let i = 0; i < 40; i += 1) {
    const c = await centre(w);
    if (Math.abs(c.lat - target.lat) <= 0.0001 && Math.abs(c.lon - target.lon) <= 0.0001) {
      await w.sigma();
      return;
    }
    const cross = await w.crosshair();
    const at = await w.seam((api, t) => api.camera.project(t), { lat: target.lat, lon: target.lon });
    let v = { x: cross.x - at.x, y: cross.y - at.y };
    // Within the window: at most 40 % of its size per drag.
    const maxX = w.dev.width * 0.4;
    const maxY = w.dev.height * 0.4;
    const f = Math.min(1, maxX / Math.max(Math.abs(v.x), 1e-9), maxY / Math.max(Math.abs(v.y), 1e-9));
    v = { x: v.x * f, y: v.y * f };
    if (Math.hypot(v.x, v.y) < 15) {
      await w.drag(cross, { x: cross.x + v.x + 50, y: cross.y + v.y });
      await w.idle();
      await w.drag(cross, { x: cross.x - 50, y: cross.y });
    } else await w.drag(cross, plus(cross, v));
    await w.idle();
  }
  throw new Error(`40 drags did not bring the map centre to ${target.written} (±0.0001°)`);
});

when(65, 'the user flings the map {dir}', async (w, { p: [dir] }) => {
  // A fast swipe from the crosshair (at least 2000 pt/s at release); the map moves on and stops by
  // itself, which σ's wait for idle covers.
  await w.fling(await w.crosshair(), UNIT[dir as Dir], INPUT.mapFlingPtPerS);
  await w.sigma();
});

when(
  66,
  'the user pinches the map to zoom in/out by {n} level/levels( about {point})',
  async (w, { alt: [inOut], p: [n, at] }) => {
    // A pinch of scale 2^n about the point (default: the crosshair).
    const levels = (n as number) * (inOut === 'in' ? 1 : -1);
    const c = at === undefined ? await w.crosshair() : await w.point(at as Point);
    await w.pinch(c, levels);
    await w.sigma();
  },
);

when(67, 'the user double-taps the map at {point}', async (w, { p: [at] }) => {
  await w.doubleTapAt(await w.point(at as Point));
  await w.sigma();
});

when(68, 'the user taps the map at {point}', async (w, { p: [at] }) => {
  await w.tapAt(await w.point(at as Point));
  await w.sigma();
});

when(69, 'the user tries to rotate/tilt the map with two fingers', async (w, { alt: [what] }) => {
  // On the web with two touch points of the emulated touch screen (MAP-4).
  const c = await w.crosshair();
  if (what === 'rotate') {
    // A two-finger rotation by 45° about the crosshair, the fingers 120 pt apart.
    const r = 60;
    const at = (deg: number): [XY, XY] => {
      const a = (deg * Math.PI) / 180;
      return [
        { x: c.x - r * Math.cos(a), y: c.y - r * Math.sin(a) },
        { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) },
      ];
    };
    await w.twoFingers(at(0), at(45));
  } else {
    // A two-finger vertical drag by 100 pt (up), the fingers 80 pt apart side by side.
    const from: [XY, XY] = [
      { x: c.x - 40, y: c.y + 50 },
      { x: c.x + 40, y: c.y + 50 },
    ];
    await w.twoFingers(from, [plus(from[0], UNIT.up, 100), plus(from[1], UNIT.up, 100)]);
  }
  await w.sigma();
});

when(70, 'the user starts dragging the map at {point}', async (w, { p: [at] }) => {
  // Finger down and a first move of 10 pt to the right; the finger stays down.
  const a = await w.point(at as Point);
  await w.pressAt(a);
  const b = plus(a, UNIT.right, GESTURE.heldDragFirstMovePt);
  await w.moveHeld(a, b);
  w.held = { kind: 'map', at: b };
});

when(71, 'the user moves the finger {n} pt {dir}', async (w, { p: [n, dir] }) => {
  if (!w.held || w.held.kind === 'slider') throw new Error('no drag of step 70 or 76 is held');
  const to = plus(w.held.at, UNIT[dir as Dir], n as number);
  await w.moveHeld(w.held.at, to);
  w.held.at = to;
});

when(72, 'the user lifts the finger', async (w) => {
  if (!w.held || w.held.kind === 'slider') throw new Error('no drag of step 70 or 76 is held');
  w.held = null;
  await w.liftHeld();
  await w.sigma();
});

when(
  73,
  'the user scrolls the mouse wheel {n} notch/notches forward/backward over {point}',
  async (w, { p: [n, at], alt: [, dir] }) => {
    // WEB-11; forward zooms in. A mouse, also without step 47.
    if (!Number.isInteger(n) || (n as number) < 1) throw new Error('a whole number of notches');
    await w.wheel(await w.point(at as Point), n as number, dir === 'forward');
    await w.sigma();
  },
);

when(220, 'the user tries to rotate/tilt the map with the mouse', async (w, { alt: [what] }) => {
  // The mouse gestures with which map libraries rotate or tilt a map (MAP-4), each from the
  // crosshair: a drag with the right button held, then the same with the left button and Ctrl.
  const c = await w.crosshair();
  const to = what === 'rotate' ? plus(c, UNIT.right, 100) : plus(c, UNIT.up, 100);
  const mouse = w.dev.input;
  w.dev.input = 'mouse';
  try {
    await w.drag(c, to, { button: 'right' });
    await w.idle();
    const c2 = await w.crosshair();
    await w.drag(c2, what === 'rotate' ? plus(c2, UNIT.right, 100) : plus(c2, UNIT.up, 100), { ctrl: true });
  } finally {
    w.dev.input = mouse;
  }
  await w.sigma();
});
