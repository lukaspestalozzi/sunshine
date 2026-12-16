import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signal } from '@preact/signals';
import type { AppContext } from '../../app/context.ts';
import { DEFAULT_KEPT, DEFAULT_SETTINGS, type Kept, type Settings } from '../../data/settings-format.ts';
import { createFakePlatform } from '../../platform/testing.ts';
import { createCameraController } from '../../state/camera.ts';
import { createMapGestures, DOUBLE_TAP_MS, type Point, releaseSpeed, wheelLevels, wheelPixels } from './gestures.ts';

const W = 400;
const H = 850;
const C: Point = { x: W / 2, y: H / 2 };
const TOUCH = { mouse: false, button: 0 };
const MOUSE = { mouse: true, button: 0 };

const near = (a: number, b: number, eps: number, what = ''): void =>
  assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not within ${eps} of ${b}`);

function make(zoom = 12) {
  const platform = createFakePlatform();
  const ctx = {
    platform,
    settings: {
      values: signal<Settings>({ ...DEFAULT_SETTINGS }),
      kept: signal<Kept>({ ...DEFAULT_KEPT, lastView: { lat: 46.6863, lon: 7.8632, zoom } }),
      set() {},
      keep() {},
      unsaved: false,
    },
    router: { page: signal('map') },
  } as unknown as AppContext;
  const camera = createCameraController(ctx);
  camera.setViewSize(W, H);
  const gestures = createMapGestures({ clock: platform.clock, camera });
  /** A drag of one finger from a point by an offset, in moves of at most 20 pt, all at one instant. */
  const drag = (from: Point, dx: number, dy: number, id = 1, kind = TOUCH): void => {
    gestures.down(id, from, kind);
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 20));
    for (let i = 1; i <= n; i++) gestures.move(id, { x: from.x + (dx * i) / n, y: from.y + (dy * i) / n });
    gestures.up(id, { x: from.x + dx, y: from.y + dy });
  };
  const tap = (at: Point, kind = TOUCH): void => {
    gestures.down(9, at, kind);
    gestures.up(9, at);
  };
  return { platform, camera, gestures, drag, tap };
}

test('a drag pans by its length and ends without a fling (VIEW-6)', () => {
  const { platform, camera, drag } = make();
  drag(C, -100, 0);
  near(camera.camera.value.centre.lon, 7.880366, 0.000002);
  near(camera.camera.value.centre.lat, 46.6863, 1e-9);
  platform.advance(1000);
  near(camera.camera.value.centre.lon, 7.880366, 0.000002, 'no fling');
  assert.equal(camera.camera.value.zoom, 12);
  const up = make();
  up.drag(C, 0, -100);
  near(up.camera.camera.value.centre.lat, 46.674523, 0.000002);
});

test('a held drag follows the finger from its first move beyond the slop', () => {
  const { camera, gestures } = make(16);
  gestures.down(1, C, TOUCH);
  gestures.move(1, { x: C.x + 10, y: C.y });
  for (let x = 10; x >= -103; x -= 20) gestures.move(1, { x: C.x + Math.max(x, -103), y: C.y });
  gestures.move(1, { x: C.x - 103, y: C.y });
  near(camera.camera.value.centre.lon, 7.864305, 0.000002);
});

test('a single tap centres when the double-tap window has passed (VIEW-6, D8 decision 7)', () => {
  const { platform, camera, tap } = make();
  tap({ x: C.x + 100, y: C.y });
  platform.advance(DOUBLE_TAP_MS - 1);
  assert.equal(camera.camera.value.centre.lon, 7.8632);
  platform.advance(1000);
  near(camera.camera.value.centre.lon, 7.880366, 0.000002);
  assert.equal(camera.camera.value.zoom, 12);
  const off = make();
  off.tap({ x: C.x + 80, y: C.y - 40 });
  off.platform.advance(1000);
  near(off.camera.camera.value.centre.lat, 46.69101, 0.000002);
  near(off.camera.camera.value.centre.lon, 7.876933, 0.000002);
});

test('a double tap zooms in by one level about its point; a click and a double click too', () => {
  for (const kind of [TOUCH, MOUSE]) {
    const { platform, camera, tap } = make();
    tap({ x: C.x + 100, y: C.y }, kind);
    tap({ x: C.x + 100, y: C.y }, kind);
    platform.advance(1000);
    assert.equal(camera.camera.value.zoom, 13);
    near(camera.camera.value.centre.lon, 7.871783, 0.000002);
  }
  const top = make(17);
  top.tap(C);
  top.tap(C);
  top.platform.advance(1000);
  assert.equal(top.camera.camera.value.zoom, 17);
  // Two taps farther apart than the window are two single taps.
  const two = make();
  two.tap({ x: C.x + 100, y: C.y });
  two.platform.advance(DOUBLE_TAP_MS + 1);
  two.tap({ x: C.x + 100, y: C.y });
  two.platform.advance(1000);
  assert.equal(two.camera.camera.value.zoom, 12);
});

/** Two fingers, each moved in its own event, as a touch screen delivers them. */
function twoFingers(gestures: ReturnType<typeof make>['gestures'], pairs: readonly (readonly [Point, Point])[]): void {
  gestures.down(1, pairs[0]![0], TOUCH);
  gestures.down(2, pairs[0]![1], TOUCH);
  for (const [a, b] of pairs.slice(1)) {
    gestures.move(1, a);
    gestures.move(2, b);
  }
  const [a, b] = pairs[pairs.length - 1]!;
  gestures.up(1, a);
  gestures.up(2, b);
}

test('a pinch zooms about its middle, within 5 to 17', () => {
  const { platform, camera, gestures } = make();
  const pinch = (from: number, to: number): void => {
    const pairs: [Point, Point][] = [];
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const d = from + ((to - from) * i) / n;
      pairs.push([
        { x: C.x - d / 2, y: C.y },
        { x: C.x + d / 2, y: C.y },
      ]);
    }
    twoFingers(gestures, pairs);
  };
  pinch(40, 80);
  near(camera.camera.value.zoom, 13, 1e-9);
  near(camera.camera.value.centre.lon, 7.8632, 1e-9);
  near(camera.camera.value.centre.lat, 46.6863, 1e-9);
  pinch(160, 40);
  near(camera.camera.value.zoom, 11, 1e-9);
  platform.advance(1000);
  near(camera.camera.value.zoom, 11, 1e-9, 'no fling after a pinch');
  pinch(40, 4000);
  assert.equal(camera.camera.value.zoom, 17);
});

test('two fingers that turn or move together neither rotate, tilt nor pan the map', () => {
  const { camera, gestures } = make();
  const turn: [Point, Point][] = [];
  for (let deg = 0; deg <= 45; deg += 5) {
    const a = (deg * Math.PI) / 180;
    const dx = 50 * Math.cos(a);
    const dy = 50 * Math.sin(a);
    turn.push([
      { x: C.x - dx, y: C.y - dy },
      { x: C.x + dx, y: C.y + dy },
    ]);
  }
  twoFingers(gestures, turn);
  near(camera.camera.value.zoom, 12, 1e-9);
  const tilt: [Point, Point][] = [];
  for (let up = 0; up <= 100; up += 20) {
    tilt.push([
      { x: C.x - 40, y: C.y - up },
      { x: C.x + 40, y: C.y - up },
    ]);
  }
  twoFingers(gestures, tilt);
  near(camera.camera.value.zoom, 12, 1e-9);
  near(camera.camera.value.centre.lat, 46.6863, 1e-9);
  near(camera.camera.value.centre.lon, 7.8632, 1e-9);
});

test('a fling: speed measured on S at the release, the map goes on by itself', () => {
  const { platform, camera, gestures } = make();
  gestures.down(1, C, TOUCH);
  gestures.move(1, { x: C.x - 20, y: C.y });
  for (let i = 2; i <= 5; i++) {
    platform.advance(5);
    gestures.move(1, { x: C.x - 20 * i, y: C.y });
  }
  const atRelease = camera.camera.value.centre.lon;
  gestures.up(1, { x: C.x - 100, y: C.y });
  platform.advance(1000);
  assert.ok(camera.camera.value.centre.lon > atRelease + 0.001, 'it flung on to the east');
});

test('the speed of a release', () => {
  assert.equal(releaseSpeed([{ t: 0, x: 0, y: 0 }], 0), null, 'no time passed');
  assert.deepEqual(
    releaseSpeed(
      [
        { t: 0, x: 0, y: 0 },
        { t: 20, x: -80, y: 0 },
      ],
      20,
    ),
    { x: -4000, y: 0 },
  );
  assert.equal(
    releaseSpeed(
      [
        { t: 0, x: 0, y: 0 },
        { t: 20, x: -80, y: 0 },
      ],
      300,
    ),
    null,
    'the finger stood still',
  );
});

test('the wheel: a notch is at most one level, a trackpad pinch follows the fingers', () => {
  assert.equal(wheelLevels(-100, false), 1);
  assert.equal(wheelLevels(100, false), -1);
  assert.equal(wheelLevels(-250, false), 1);
  near(wheelLevels(-100 * Math.LN2, true), 1, 1e-12);
  assert.equal(wheelPixels(3, 1), 100);
  const { platform, camera, gestures } = make();
  gestures.wheel({ x: C.x + 100, y: C.y }, -100, false);
  platform.advance(1000);
  assert.equal(camera.camera.value.zoom, 13);
  near(camera.camera.value.centre.lon, 7.871783, 0.000002);
  gestures.wheel(C, -100, false);
  gestures.wheel(C, -100, false);
  platform.advance(1000);
  assert.equal(camera.camera.value.zoom, 15);
  const parts = 7;
  for (let i = 0; i < parts; i++) gestures.wheel(C, (100 * Math.LN2 * 2) / parts, true);
  near(camera.camera.value.zoom, 13, 1e-9);
});

test('the right button does nothing', () => {
  const { platform, camera, drag } = make();
  drag(C, 100, 0, 1, { mouse: true, button: 2 });
  platform.advance(1000);
  assert.equal(camera.camera.value.centre.lon, 7.8632);
});
