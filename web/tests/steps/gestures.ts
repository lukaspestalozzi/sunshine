// The map's gestures (openspec/STEPS.md 6.7, 3.5, 5.3; D5.5): steps 62 to 73 and 220. Package 09.
//
// How each gesture is made, and what an app can rely on, is written at the head of
// `tests/harness/gestures.ts`. In short: touch by CDP in moves of at most 20 pt, all events of a
// gesture at one instant of S but a fling's; the mouse after step 47. A gesture of the touch
// screen other than a tap or a double tap needs CDP and so Chromium: in Firefox and WebKit such
// a step fails, naming the engine (D5.5); with the mouse (step 47) the steps run in every engine.

import { screenOf } from '../harness/geo.ts';
import { direction, panDrag, pointText, positionText, rotation, type ScreenPoint } from '../harness/gestures.ts';
import { alternatives, arg, num, optionals, type PointSpec, point, position, whole } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import type { World } from '../harness/world.ts';

const offset = (from: ScreenPoint, dir: string, n: number): ScreenPoint => {
  const u = direction(dir);
  return { x: from.x + u.x * n, y: from.y + u.y * n };
};

// 62: the user drags the map {n} pt {dir}
// From the crosshair, n pt in the direction, in moves of at most 20 pt; released at the instant of its last
// move: without a fling.
defineStep(62, async (world, call) => {
  const from = await world.gestures.crosshair();
  await world.gestures.drag([from, offset(from, arg(call, 'dir'), num(arg(call, 'n')))]);
});

// 63: the user drags the map from {point} to {point}
// Both points are resolved before the finger touches down (3.5: where they are now).
defineStep(63, async (world, call) => {
  const from = await world.gestures.resolve(point(arg(call, 'point', 0)));
  const to = await world.gestures.resolve(point(arg(call, 'point', 1)));
  await world.gestures.drag([from, to]);
});

/** Step 64: at most this many drags. */
const PAN_DRAGS = 60;
/** Step 64: the position is reached when it is drawn this close to the crosshair. */
const PAN_DONE_PT = 0.01;
/** Step 64: the row's tolerance of the map centre, in degrees of latitude and of longitude. */
const PAN_TOLERANCE_DEG = 0.0001;

/** Whether the points of a drag lie on the map, so that the drag reaches it (3.5: a gesture acts where it is). */
async function onMap(world: World, points: readonly ScreenPoint[]): Promise<boolean> {
  return world.page.evaluate(
    (ps) =>
      ps.every((p) => {
        const hit = document.elementFromPoint(p.x, p.y);
        return hit?.closest('[data-testid="map"]') != null;
      }),
    points.map((p) => ({ x: p.x, y: p.y })),
  );
}

// 64: the user pans the map to {position}
// Drags until the map centre is the position. Each drag is centred on the crosshair and at most 0.4 of the
// map's shorter side long; it is halved until its ends lie on the map (not under a floating element). A drag
// shorter than 20 pt first goes 20 pt and comes back, so that a slop of the app cannot swallow it; drags
// move by fractions of a pt where needed. Between two drags the definition waits until the app is idle and
// reads the camera (`hook.camera()`); it ends when the position is drawn within 0.01 pt of the crosshair,
// or, after 60 drags, fails unless the centre is the position (±0.0001°). Two drags in a row that bring it
// no nearer fail the step: the map does not follow the drag. Every drag ends without a fling.
defineStep(64, async (world, call) => {
  const target = position(arg(call, 'position'));
  const gestures = world.gestures;
  let best = Number.POSITIVE_INFINITY;
  let stuck = 0;
  for (let drags = 0; ; drags++) {
    if (drags > 0) await world.idle();
    const camera = await world.hook.camera();
    const c = await gestures.crosshair();
    const at = screenOf(target, camera, c);
    const off = { x: at.x - c.x, y: at.y - c.y };
    const length = Math.hypot(off.x, off.y);
    const close =
      Math.abs(camera.centre.lat - target.lat) <= PAN_TOLERANCE_DEG &&
      Math.abs(camera.centre.lon - target.lon) <= PAN_TOLERANCE_DEG;
    if (length <= PAN_DONE_PT) return;
    if (drags >= PAN_DRAGS) {
      if (close) return;
      throw new Error(
        `after ${drags} drags the map centre is ${positionText(camera.centre)}, not ${positionText(target)}`,
      );
    }
    if (length < best - PAN_DONE_PT / 2) {
      best = length;
      stuck = 0;
    } else if (++stuck >= 2) {
      if (close) return;
      throw new Error(
        `the map does not follow the drags: ${positionText(target)} stays ${length.toFixed(2)} pt from the crosshair, at ${pointText(at)}`,
      );
    }
    const map = await world.page.evaluate(() => {
      const r = document.querySelector('[data-testid="map"]')?.getBoundingClientRect();
      return r ? Math.min(r.width, r.height) : 0;
    });
    let maxLength = Math.max(1, 0.4 * map);
    let path = panDrag(c, off, maxLength);
    while (!(await onMap(world, [path[0]!, path[path.length - 1]!]))) {
      maxLength /= 2;
      if (maxLength < 1) throw new Error(`no drag about the crosshair at ${pointText(c)} reaches the map`);
      path = panDrag(c, off, maxLength);
    }
    await gestures.drag(path);
  }
});

/** Step 65: the length of a fling. */
const FLING_PT = 100;

// 65: the user flings the map {dir}
// From the crosshair, 100 pt in the direction; its last four moves of 20 pt come 5 ms of S apart (4000 pt/s
// at the release), so S stands 20 ms later before the settle second (see the harness).
defineStep(65, async (world, call) => {
  const from = await world.gestures.crosshair();
  await world.gestures.fling(from, offset(from, arg(call, 'dir'), FLING_PT));
});

// 66: the user pinches the map to zoom in/out by {n} level/levels( about {point})
// Two fingers on a line through the point, whose distance grows (in) or shrinks (out) by 2^n; with the mouse
// a trackpad pinch (ctrl and the wheel) of the same factor at the point.
defineStep(66, async (world, call) => {
  const [inOut] = alternatives(call);
  const levels = num(arg(call, 'n'));
  const about: PointSpec =
    optionals(call)[0] === true ? point(arg(call, 'point')) : { kind: 'crosshair', dx: 0, dy: 0 };
  const centre = await world.gestures.resolve(about);
  await world.gestures.pinch(centre, 2 ** (inOut === 'in' ? levels : -levels));
});

// 67: the user double-taps the map at {point}
// Two taps at the point at one instant of S (inside D8's window of 250 ms); after step 47 a double click.
defineStep(67, async (world, call) => {
  await world.gestures.doubleTap(await world.gestures.resolve(point(arg(call, 'point'))));
});

// 68: the user taps the map at {point}
// One tap; the settle second lets the app's window for a double tap pass (5.1). After step 47 a click.
defineStep(68, async (world, call) => {
  await world.gestures.tap(await world.gestures.resolve(point(arg(call, 'point'))));
});

// 69: the user tries to rotate/tilt the map with two fingers
// Always two touch points by CDP, also after step 47, so Chromium only (D5.5). Rotate: two fingers 50 pt
// left and right of the crosshair turn by 45° clockwise about it, in turns of 5°. Tilt: two fingers 40 pt
// left and right of the crosshair move 100 pt up together, in moves of 20 pt.
defineStep(
  69,
  async (world, call) => {
    const c = await world.gestures.crosshair();
    if (alternatives(call)[0] === 'rotate') {
      await world.gestures.twoFingers(rotation(c, 50, 45));
      return;
    }
    const pairs: [ScreenPoint, ScreenPoint][] = [];
    for (let up = 0; up <= 100; up += 20) {
      pairs.push([
        { x: c.x - 40, y: c.y - up },
        { x: c.x + 40, y: c.y - up },
      ]);
    }
    await world.gestures.twoFingers(pairs);
  },
  { engines: ['chromium'] },
);

// 70: the user starts dragging the map at {point}
// The finger touches down at the point and moves 10 pt to the right; it stays down (S does not move).
defineStep(70, async (world, call) => {
  const at = await world.gestures.resolve(point(arg(call, 'point')));
  await world.gestures.drag([at, { x: at.x + 10, y: at.y }], { release: false, on: 'map' });
});

// 71: the user moves the finger {n} pt {dir}
// The finger of the held drag (step 70 or 76) moves, in moves of at most 20 pt, at the current S.
defineStep(71, async (world, call) => {
  const u = direction(arg(call, 'dir'));
  const n = num(arg(call, 'n'));
  await world.gestures.moveHeld(u.x * n, u.y * n);
});

// 72: the user lifts the finger
// At the instant of the last move, where the finger is: without a fling. Fails without a held drag.
defineStep(72, async (world) => {
  await world.gestures.lift();
});

// 73: the user scrolls the mouse wheel {n} notch/notches forward/backward over {point}
// The mouse, also on a touch device: it moves to the point, then one `wheel` event per notch, deltaY -100
// forward (zoom in) and +100 backward, at one instant of S.
defineStep(73, async (world, call) => {
  const notches = whole(arg(call, 'n'));
  if (notches < 1) throw new Error('a scroll of the wheel has at least 1 notch');
  const forward = alternatives(call)[1] === 'forward';
  const at = await world.gestures.resolve(point(arg(call, 'point')));
  await world.gestures.wheel(
    at,
    Array.from({ length: notches }, () => (forward ? -100 : 100)),
  );
});

// 220: the user tries to rotate/tilt the map with the mouse
// The mouse, also on a touch device, each drag from the crosshair in moves of at most 20 pt: rotate, 100 pt
// to the right with the right button, then with the left button and Ctrl; tilt, 100 pt up with the right
// button, then with the left button and Ctrl. Between the two drags the mouse goes back to the crosshair with
// no button held.
defineStep(220, async (world, call) => {
  const c = await world.gestures.crosshair();
  const to = alternatives(call)[0] === 'rotate' ? { x: c.x + 100, y: c.y } : { x: c.x, y: c.y - 100 };
  await world.gestures.mouseDrag([c, to], { button: 'right', ctrl: false });
  await world.gestures.mouseDrag([c, to], { button: 'left', ctrl: true });
});
