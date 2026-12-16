// Pointer gestures on the map and the tape, and the points of 3.5 (openspec/STEPS.md 6.7 and 6.8,
// D5.5). A tap on an element is `world.tapAt`. Package 02 wrote the interface; package 09 owns the
// file.
//
// What the harness does, and what an app can rely on (the contract of the map's and the tape's
// gesture code, packages 21 and 23):
//
// - Touch: Chromium's CDP `Input.dispatchTouchEvent`, one or two touch points, each finger moved
//   in steps of at most 20 pt (MAX_MOVE_PT). The page sees `pointerType: "touch"` pointer events
//   with fractional coordinates. A tap and a double tap are `page.touchscreen.tap`, which every
//   engine has; every other touch gesture needs the CDP session and fails in Firefox and WebKit
//   (D5.5), naming the engine. After step 47 the same gestures use the mouse (left button):
//   a tap is a click, a double tap a double click, a drag a mouse drag, a pinch a trackpad pinch.
// - Each event has reached the page before the harness sends the next one, moves S or reads the
//   page (`world.inputArrived`): so no two moves arrive as one, and none arrives late, whatever
//   the machine's load.
// - S: between the events of one gesture S does not move. So a drag ends with no speed: an app
//   that measures speed in S sees none at the release, and a drag never flings. A fling is the one
//   gesture that moves S while the finger is down: its first move of 20 pt comes at the instant
//   of the touch, and each of its next FLING_TIMED_MOVES moves of 20 pt comes FLING_MOVE_MS of S
//   after the one before (4000 pt/s), the release at the instant of the last move. S therefore
//   stands 20 ms later after a fling's action, before the settle second.
// - A double tap is two taps at one instant of S, at one point: inside D8's 250 ms and 24 pt.
// - A pinch: two fingers on a line through its centre, symmetric about it, whose distance changes
//   by the factor asked (2 per level), the centre fixed. The line is horizontal where the fingers
//   fit into the window, else vertical. With the mouse, a trackpad pinch as Chromium delivers one:
//   `wheel` events with `ctrlKey` whose `deltaY` add up to -100 * ln(factor) (TRACKPAD_PINCH_PX),
//   in parts of at most 10, at the centre.
// - A notch of the mouse wheel is one `wheel` event of `deltaY` -100 (forward) or +100 (backward)
//   in pixels, at the pointer (WHEEL_NOTCH_PX).
// - The crosshair is the centre of the box of `#map` (VIEW-7: the centre of the whole map view).
//   A map position is where `hook.camera()` and the harness's own Web Mercator (`geo.ts`) put it.
// - The tape: the box of `#time-tape-strip` spans the whole selected day, from its left edge at
//   the start of the day's first step to its right edge at the end of the last step, linearly in
//   time; `#time-tape` clips it to the visible span; the needle is the horizontal centre of the
//   box of `#time-tape-needle`. The steps are the readable state `steps` of the strip (10.3: a
//   JSON list of `{ "start": "<ISO instant>", "state": "..." }`, a list `[start, state]` or the
//   instant alone are read too); the needle's time is `needle-time` of `#time-tape`. A gesture on
//   the tape acts at the height of the strip's middle.

import type { Page } from '@playwright/test';
import type { Instant, LatLon, LocalDate } from '../../src/core/types.ts';
import { screenOf } from './geo.ts';
import { localOf, type PointSpec, targetText, type WallTime, wallInstant } from './params.ts';
import type { World, WorldPart } from './world.ts';

/** A point of the window in pt, from its top left corner. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** D5.5: the longest move of a finger between two touch events. */
export const MAX_MOVE_PT = 20;
/** A fling: the length of each move, the moves that carry the speed, and the S between them (4000 pt/s). */
export const FLING_MOVE_PT = 20;
export const FLING_TIMED_MOVES = 4;
export const FLING_MOVE_MS = 5;
/** The distance of the fingers of a pinch at its narrow end, where the window has room for it. */
export const PINCH_NARROW_PT = 40;
/** One notch of the mouse wheel, in pixels of `deltaY`. */
export const WHEEL_NOTCH_PX = 100;
/** A trackpad pinch by a factor f is `deltaY` -TRACKPAD_PINCH_PX * ln(f) in all (Chromium's conversion). */
export const TRACKPAD_PINCH_PX = 100;
/** The largest `deltaY` of one `wheel` event of a trackpad pinch. */
export const TRACKPAD_PART_PX = 10;
/** A drag that the definitions plan is at least this long, so that no slop of the app swallows it: a shorter
 *  one goes this far first and comes back. */
export const SHORT_DRAG_PT = 20;
/** How far inside the visible strip a drag on the tape starts and ends. */
export const TAPE_MARGIN_PT = 2;

export type HeldOn = 'map' | 'tape';

export interface Gestures extends WorldPart {
  /** The point of the window that a `{point}` names now (3.5). */
  resolve(point: PointSpec): Promise<ScreenPoint>;
  /** A drag with one pointer along the points, moved in steps of at most 20 pt. Without `release` the finger
   *  stays down: the drag is held (steps 70 and 76). */
  drag(path: readonly ScreenPoint[], options?: { readonly release?: boolean; readonly on?: HeldOn }): Promise<void>;
  /** A pinch with two pointers about a centre, by a factor of the distance between them. */
  pinch(centre: ScreenPoint, factor: number): Promise<void>;
  /** Two taps at one point. */
  doubleTap(at: ScreenPoint): Promise<void>;
  /** A touch that stays down for a duration of S. */
  longPress(at: ScreenPoint, ms: number): Promise<void>;

  /** One tap (a click after step 47). */
  tap(at: ScreenPoint): Promise<void>;
  /** A fast drag from a point to another; its last moves carry the speed (see the head of this file). */
  fling(from: ScreenPoint, to: ScreenPoint): Promise<void>;
  /** The held drag's finger moves by an offset, in steps of at most 20 pt. Fails without a held drag. */
  moveHeld(dx: number, dy: number): Promise<void>;
  /** Lifts the held drag's finger, at the instant of its last move: without a fling. */
  lift(): Promise<void>;
  /** Where the held drag's finger is, and on what it started; null without one. */
  readonly held: { readonly at: ScreenPoint; readonly on: HeldOn } | null;
  /** Two fingers that move together through the pairs of points, the first pair where they touch down. */
  twoFingers(pairs: readonly (readonly [ScreenPoint, ScreenPoint])[]): Promise<void>;
  /** A drag with the mouse, whatever the device's pointer: a button and Ctrl held (step 220). */
  mouseDrag(
    path: readonly ScreenPoint[],
    options: { readonly button: 'left' | 'right'; readonly ctrl: boolean },
  ): Promise<void>;
  /** `wheel` events with the mouse at a point, whatever the device's pointer (step 73). */
  wheel(at: ScreenPoint, deltas: readonly number[], options?: { readonly ctrl?: boolean }): Promise<void>;
  /** The crosshair: the centre of the box of `#map`. */
  crosshair(): Promise<ScreenPoint>;
  /** The tape as it stands now. */
  tape(): Promise<TapeState>;
}

// --- arithmetic without a browser -------------------------------------------------------------------

export const distance = (a: ScreenPoint, b: ScreenPoint): number => Math.hypot(b.x - a.x, b.y - a.y);

/** The points after `from` up to `to`, equally spaced, none more than `max` from the one before; the last is
 *  `to` exactly. A move of length 0 is one point. */
export function segment(from: ScreenPoint, to: ScreenPoint, max = MAX_MOVE_PT): ScreenPoint[] {
  const n = Math.max(1, Math.ceil(distance(from, to) / max - 1e-9));
  const out: ScreenPoint[] = [];
  for (let i = 1; i < n; i++)
    out.push({ x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
  out.push({ x: to.x, y: to.y });
  return out;
}

/** The moves of a path through its points: every point after the first, in steps of at most `max`. */
export function moves(path: readonly ScreenPoint[], max = MAX_MOVE_PT): ScreenPoint[] {
  const out: ScreenPoint[] = [];
  for (let i = 1; i < path.length; i++) out.push(...segment(path[i - 1]!, path[i]!, max));
  return out;
}

/** Two fingers that move from a pair of points to another together, each in steps of at most `max`. */
export function pairMoves(
  from: readonly [ScreenPoint, ScreenPoint],
  to: readonly [ScreenPoint, ScreenPoint],
  max = MAX_MOVE_PT,
): [ScreenPoint, ScreenPoint][] {
  const n = Math.max(1, Math.ceil(Math.max(distance(from[0], to[0]), distance(from[1], to[1])) / max - 1e-9));
  const at = (a: ScreenPoint, b: ScreenPoint, i: number): ScreenPoint =>
    i === n ? { x: b.x, y: b.y } : { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
  const out: [ScreenPoint, ScreenPoint][] = [];
  for (let i = 1; i <= n; i++) out.push([at(from[0], to[0], i), at(from[1], to[1], i)]);
  return out;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export const inside = (p: ScreenPoint, window: Size): boolean =>
  p.x >= 0 && p.y >= 0 && p.x <= window.width && p.y <= window.height;

/** The fingers of a pinch by `factor` about `centre`: where they touch down and where they lift, on a line
 *  through the centre, the narrow end PINCH_NARROW_PT apart where the window has room (less where it has
 *  not, down to 2 pt). Horizontal where they fit, else vertical; null where they fit neither way. */
export function pinchFingers(
  centre: ScreenPoint,
  factor: number,
  window: Size,
): { start: [ScreenPoint, ScreenPoint]; end: [ScreenPoint, ScreenPoint] } | null {
  if (!(factor > 0) || !Number.isFinite(factor)) throw new Error(`a pinch needs a factor above 0, not ${factor}`);
  const wide = Math.max(factor, 1 / factor);
  for (const axis of ['x', 'y'] as const) {
    const room = 2 * Math.min(centre[axis], (axis === 'x' ? window.width : window.height) - centre[axis]);
    const narrow = Math.min(PINCH_NARROW_PT, room / wide);
    if (narrow < 2) continue;
    const [d0, d1] = factor >= 1 ? [narrow, narrow * factor] : [narrow / factor, narrow];
    const pair = (d: number): [ScreenPoint, ScreenPoint] =>
      axis === 'x'
        ? [
            { x: centre.x - d / 2, y: centre.y },
            { x: centre.x + d / 2, y: centre.y },
          ]
        : [
            { x: centre.x, y: centre.y - d / 2 },
            { x: centre.x, y: centre.y + d / 2 },
          ];
    return { start: pair(d0), end: pair(d1) };
  }
  return null;
}

/** The `deltaY` of the `wheel` events of a trackpad pinch by a factor: -100 ln(factor) in all, in equal parts
 *  of at most TRACKPAD_PART_PX. */
export function trackpadPinch(factor: number): number[] {
  const total = -TRACKPAD_PINCH_PX * Math.log(factor);
  const n = Math.max(1, Math.ceil(Math.abs(total) / TRACKPAD_PART_PX - 1e-9));
  return Array.from({ length: n }, () => total / n);
}

/** Two fingers that turn about a centre by `degrees` (clockwise on the screen), `radius` from it, in turns of
 *  at most 5°. */
export function rotation(centre: ScreenPoint, radius: number, degrees: number): [ScreenPoint, ScreenPoint][] {
  const n = Math.max(1, Math.ceil(Math.abs(degrees) / 5));
  const out: [ScreenPoint, ScreenPoint][] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((degrees * i) / n) * (Math.PI / 180);
    const dx = radius * Math.cos(a);
    const dy = radius * Math.sin(a);
    out.push([
      { x: centre.x - dx, y: centre.y - dy },
      { x: centre.x + dx, y: centre.y + dy },
    ]);
  }
  return out;
}

/** The unit vector of a `{dir}`: the direction in which the finger moves. */
export function direction(dir: string): ScreenPoint {
  switch (dir) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'up':
      return { x: 0, y: -1 };
    case 'down':
      return { x: 0, y: 1 };
    default:
      throw new Error(`"${dir}" is no {dir} (openspec/STEPS.md 3.3)`);
  }
}

/** The path of a drag that the definitions plan, from `start` by `v`: straight, or, when shorter than
 *  SHORT_DRAG_PT, first SHORT_DRAG_PT on in its direction and back to its end, so that a slop of the app
 *  does not swallow it. A drag of length 0 has no path. */
export function plannedPath(start: ScreenPoint, v: ScreenPoint): ScreenPoint[] {
  const length = Math.hypot(v.x, v.y);
  const end = { x: start.x + v.x, y: start.y + v.y };
  if (length === 0) return [];
  if (length >= SHORT_DRAG_PT) return [start, end];
  const far = { x: start.x + (v.x / length) * SHORT_DRAG_PT, y: start.y + (v.y / length) * SHORT_DRAG_PT };
  return [start, far, end];
}

/** One drag of a pan (step 64): the finger's move that brings the point `offset` from the crosshair to it, at
 *  most `maxLength` long, centred on the crosshair. */
export function panDrag(crosshair: ScreenPoint, offset: ScreenPoint, maxLength: number): ScreenPoint[] {
  const length = Math.hypot(offset.x, offset.y);
  const share = length > maxLength ? maxLength / length : 1;
  // The map's content follows the finger: the finger moves by -offset.
  const v = { x: -offset.x * share, y: -offset.y * share };
  return plannedPath({ x: crosshair.x - v.x / 2, y: crosshair.y - v.y / 2 }, v);
}

/** Where a drag of the finger by `amount` pt to the left (to the right where negative) starts on the tape:
 *  as near as it can to centred on the needle, with the whole path within the visible strip where it fits.
 *  Where it does not, the drag is still one on the tape (step 74): the whole path lies within `tape`, the box of
 *  `#time-tape` within the window, where it fits there; else it starts at the strip's edge and ends beyond the
 *  other. */
export function tapeDragStart(
  needleX: number,
  amount: number,
  visible: { left: number; right: number },
  tape?: { left: number; right: number },
): number {
  // A drag shorter than SHORT_DRAG_PT goes that far first: it needs the room of one that long.
  const reach = Math.sign(amount) * Math.max(Math.abs(amount), SHORT_DRAG_PT);
  const within = (span: { left: number; right: number }): number | null => {
    const left = span.left + TAPE_MARGIN_PT;
    const right = span.right - TAPE_MARGIN_PT;
    // The finger moves from s to s - reach: s in [left + max(reach, 0), right + min(reach, 0)].
    const low = left + Math.max(reach, 0);
    const high = right + Math.min(reach, 0);
    if (low > high) return null;
    return Math.min(high, Math.max(low, needleX + reach / 2));
  };
  const inStrip = within(visible);
  if (inStrip !== null) return inStrip;
  const inTape = tape === undefined ? null : within(tape);
  if (inTape !== null) return inTape;
  return reach > 0 ? visible.right - TAPE_MARGIN_PT : visible.left + TAPE_MARGIN_PT;
}

// --- the tape -----------------------------------------------------------------------------------------

/** What the page shows of the tape: boxes in pt and the readable states, as read. */
export interface TapeRead {
  readonly window: Size;
  readonly tape: Box | string;
  readonly strip: Box | string;
  readonly needle: Box | string;
  readonly steps: string | null;
  readonly needleTime: string | null;
}

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TapeState {
  readonly window: Size;
  /** The day's steps: their starts in order, and the length of a step. */
  readonly starts: readonly Instant[];
  readonly stepMs: number;
  /** The start of the first step and the end of the last. */
  readonly dayStart: Instant;
  readonly dayEnd: Instant;
  /** The left edge of the strip's box: where the day's first step starts. */
  readonly stripLeft: number;
  /** pt per ms of the day. */
  readonly scale: number;
  /** The visible span of the strip, in pt of the window. */
  readonly visible: { readonly left: number; readonly right: number };
  /** The span of `#time-tape` within the window, in pt of the window. */
  readonly tape: { readonly left: number; readonly right: number };
  /** The height of the strip's middle. */
  readonly y: number;
  readonly needleX: number;
  readonly needleTime: Instant;
}

const startOf = (entry: unknown): string | null => {
  if (typeof entry === 'string') return entry;
  if (Array.isArray(entry) && typeof entry[0] === 'string') return entry[0];
  if (entry !== null && typeof entry === 'object' && typeof (entry as { start?: unknown }).start === 'string')
    return (entry as { start: string }).start;
  return null;
};

/** The tape from what the page shows; fails, naming what is missing or wrong. */
export function tapeState(read: TapeRead): TapeState {
  for (const [id, box] of [
    ['time-tape', read.tape],
    ['time-tape-strip', read.strip],
    ['time-tape-needle', read.needle],
  ] as const) {
    if (typeof box === 'string') throw new Error(`\`#${id}\` ${box}`);
  }
  const tape = read.tape as Box;
  const strip = read.strip as Box;
  const needle = read.needle as Box;
  if (read.steps === null) throw new Error('`#time-tape-strip` has no readable state `steps` (10.3)');
  let list: unknown;
  try {
    list = JSON.parse(read.steps);
  } catch {
    throw new Error(`the readable state \`steps\` of \`#time-tape-strip\` is no JSON: ${read.steps.slice(0, 80)}`);
  }
  if (!Array.isArray(list) || list.length < 2) {
    throw new Error(
      `the readable state \`steps\` of \`#time-tape-strip\` holds no steps of a day: ${read.steps.slice(0, 80)}`,
    );
  }
  const starts = list.map((entry) => {
    const start = startOf(entry);
    const t = start === null ? Number.NaN : Date.parse(start);
    if (!Number.isFinite(t)) throw new Error(`a step of \`#time-tape-strip\` has no start: ${JSON.stringify(entry)}`);
    return t;
  });
  const stepMs = starts[1]! - starts[0]!;
  for (let i = 1; i < starts.length; i++) {
    if (starts[i]! - starts[i - 1]! !== stepMs || stepMs <= 0) {
      throw new Error(
        `the steps of \`#time-tape-strip\` are not equally long: ${JSON.stringify(list.slice(i - 1, i + 1))}`,
      );
    }
  }
  if (read.needleTime === null) throw new Error('`#time-tape` has no readable state `needle-time` (10.3)');
  const needleTime = Date.parse(read.needleTime);
  if (!Number.isFinite(needleTime))
    throw new Error(`the needle-time of \`#time-tape\` is no instant: ${read.needleTime}`);
  const dayStart = starts[0]!;
  const dayEnd = starts[starts.length - 1]! + stepMs;
  if (!(strip.width > 0)) throw new Error('`#time-tape-strip` has no width');
  const left = Math.max(strip.x, tape.x, 0);
  const right = Math.min(strip.x + strip.width, tape.x + tape.width, read.window.width);
  if (right - left <= 0) throw new Error('no part of `#time-tape-strip` is visible in `#time-tape`');
  return {
    window: read.window,
    starts,
    stepMs,
    dayStart,
    dayEnd,
    stripLeft: strip.x,
    scale: strip.width / (dayEnd - dayStart),
    visible: { left, right },
    tape: { left: Math.max(tape.x, 0), right: Math.min(tape.x + tape.width, read.window.width) },
    y: strip.y + strip.height / 2,
    needleX: needle.x + needle.width / 2,
    needleTime,
  };
}

/** Where the strip draws an instant. */
export function tapeX(state: TapeState, t: Instant): number {
  return state.stripLeft + (t - state.dayStart) * state.scale;
}

/** The selected date: the date of the day's first step in the app's zone. */
export function selectedDate(state: TapeState, zone: string): LocalDate {
  const l = localOf(state.dayStart, zone);
  return { y: l.y, m: l.m, d: l.d };
}

/** A `{time}` of the selected day as an instant; fails when the selected day does not hold it. */
export function tapeInstant(state: TapeState, time: WallTime, zone: string): Instant {
  const t = wallInstant(selectedDate(state, zone), time, zone);
  if (t < state.dayStart || t >= state.dayEnd) {
    throw new Error(`${new Date(t).toISOString()} is not on the selected day of the tape`);
  }
  return t;
}

/** 3.5 `the time tape at {time}`: the middle of the step that holds the instant. */
export function stepMiddle(state: TapeState, t: Instant): number {
  const i = Math.min(state.starts.length - 1, Math.floor((t - state.dayStart) / state.stepMs));
  return tapeX(state, state.starts[i]! + state.stepMs / 2);
}

const plain = (n: number): string => String(Math.round(n * 100) / 100);
const pointText = (p: ScreenPoint): string => `(${plain(p.x)}, ${plain(p.y)}) pt`;

// --- the part of the world -------------------------------------------------------------------------

/** How a gesture's pointer touches the page: the fingers of the touch screen, or the mouse. */
interface Pointer {
  down(points: readonly ScreenPoint[]): Promise<void>;
  move(points: readonly ScreenPoint[]): Promise<void>;
  up(): Promise<void>;
}

/** The fingers, by CDP (Chromium only, D5.5). */
function touchPointer(world: World): Pointer {
  // Each event has reached the page before the next is sent, before S moves and before a read (inputArrived).
  const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', points: readonly ScreenPoint[]): Promise<void> => {
    await world.cdp.session('a touch gesture with CDP').send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: i + 1, radiusX: 1, radiusY: 1, force: 1 })),
    });
    await world.inputArrived();
  };
  return {
    down: async (points) => {
      await send('touchStart', points);
    },
    move: async (points) => {
      await send('touchMove', points);
    },
    up: async () => {
      await send('touchEnd', []);
    },
  };
}

/** The mouse with a button and, where asked, Ctrl held; each event has reached the page before the next. */
function mousePointer(world: World, button: 'left' | 'right' = 'left', ctrl = false): Pointer {
  const page = world.page;
  return {
    async down(points) {
      if (points.length !== 1) throw new Error('the mouse has one pointer: a gesture of two fingers needs a touch');
      await page.mouse.move(points[0]!.x, points[0]!.y);
      if (ctrl) await page.keyboard.down('Control');
      await page.mouse.down({ button });
      await world.inputArrived();
    },
    async move(points) {
      await page.mouse.move(points[0]!.x, points[0]!.y);
      await world.inputArrived();
    },
    async up() {
      await page.mouse.up({ button });
      if (ctrl) await page.keyboard.up('Control');
      await world.inputArrived();
    },
  };
}

export function createGestures(world: World): Gestures {
  let held: { at: ScreenPoint; on: HeldOn; pointer: Pointer } | null = null;
  // The pointer of a drag that was held when its page went: the browser still counts it as down, so it is
  // lifted before the next gesture starts.
  let stale: Pointer | null = null;

  const page = (): Page => world.page;
  const windowSize = async (): Promise<Size> =>
    page().viewportSize() ?? (await page().evaluate(() => ({ width: innerWidth, height: innerHeight })));
  /** Fails unless every point lies in the window: a finger cannot touch outside the screen. */
  const within = async (points: readonly ScreenPoint[]): Promise<void> => {
    const size = await windowSize();
    for (const p of points) {
      if (!inside(p, size)) {
        throw new Error(
          `the gesture would touch ${pointText(p)}, outside the window of ${size.width} × ${size.height} pt`,
        );
      }
    }
  };
  const free = async (): Promise<void> => {
    if (held !== null) throw new Error('a drag is held (step 70 or 76): the finger is lifted first (step 72)');
    const gone = stale;
    stale = null;
    if (gone !== null) await gone.up().catch(() => {});
  };
  const pointer = (): Pointer => (world.device.pointer === 'mouse' ? mousePointer(world) : touchPointer(world));

  const box = async (id: string): Promise<Box> => {
    const found = await page().evaluate((testId) => {
      const all = document.querySelectorAll(`[data-testid="${testId}"]`);
      if (all.length !== 1) return all.length;
      const r = all[0]!.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, id);
    if (typeof found === 'number') {
      throw new Error(
        found === 0
          ? `\`#${id}\` is not on the screen`
          : `\`#${id}\` is on the screen ${found} times: a target is unique (3.2)`,
      );
    }
    return found;
  };

  const crosshair = async (): Promise<ScreenPoint> => {
    const map = await box('map');
    if (map.width <= 0 || map.height <= 0) throw new Error('`#map` has no box: the crosshair is nowhere');
    return { x: map.x + map.width / 2, y: map.y + map.height / 2 };
  };

  const tape = async (): Promise<TapeState> => {
    const read: TapeRead = await page().evaluate(() => {
      const one = (id: string): { x: number; y: number; width: number; height: number } | string => {
        const all = document.querySelectorAll(`[data-testid="${id}"]`);
        if (all.length === 0) return 'is not on the screen';
        if (all.length > 1) return `is on the screen ${all.length} times: a target is unique (3.2)`;
        const r = all[0]!.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      };
      return {
        window: { width: innerWidth, height: innerHeight },
        tape: one('time-tape'),
        strip: one('time-tape-strip'),
        needle: one('time-tape-needle'),
        steps: document.querySelector('[data-testid="time-tape-strip"]')?.getAttribute('data-steps') ?? null,
        needleTime: document.querySelector('[data-testid="time-tape"]')?.getAttribute('data-needle-time') ?? null,
      };
    });
    return tapeState(read);
  };

  const zone = (): string => world.device.appZone ?? world.device.zone;

  /** Runs a gesture of one pointer along a path; the moves all come at one instant of S. */
  const run = async (p: Pointer, path: readonly ScreenPoint[], release: boolean): Promise<ScreenPoint> => {
    if (path.length === 0) throw new Error('a drag needs a point to start at');
    await within(path);
    await p.down([path[0]!]);
    let at = path[0]!;
    for (const next of moves(path)) {
      await p.move([next]);
      at = next;
    }
    if (release) await p.up();
    return at;
  };

  const gestures: Gestures = {
    get held() {
      return held === null ? null : { at: held.at, on: held.on };
    },

    async resolve(point) {
      switch (point.kind) {
        case 'crosshair': {
          const c = await crosshair();
          return { x: c.x + point.dx, y: c.y + point.dy };
        }
        case 'map-position': {
          const camera = await world.hook.camera();
          return screenOf(point.position, camera, await crosshair());
        }
        case 'tape-time': {
          const state = await tape();
          return { x: stepMiddle(state, tapeInstant(state, point.time, zone())), y: state.y };
        }
        case 'needle': {
          const state = await tape();
          return { x: state.needleX + point.dx, y: state.y };
        }
        case 'centre': {
          const locator = await world.one(point.target);
          const b = await locator.boundingBox();
          if (b === null) throw new Error(`${targetText(point.target)} has no box on the screen`);
          return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        }
      }
    },

    async drag(path, options = {}) {
      await free();
      const p = pointer();
      const release = options.release ?? true;
      const at = await run(p, path, release);
      if (!release) held = { at, on: options.on ?? 'map', pointer: p };
    },

    async moveHeld(dx, dy) {
      if (held === null) throw new Error('no drag is held: the finger is put down first (step 70 or 76)');
      const to = { x: held.at.x + dx, y: held.at.y + dy };
      await within([to]);
      for (const next of segment(held.at, to)) {
        await held.pointer.move([next]);
        held.at = next;
      }
    },

    async lift() {
      if (held === null) throw new Error('no drag is held: no finger is down (step 70 or 76)');
      const { pointer: p } = held;
      held = null;
      await p.up();
    },

    async fling(from, to) {
      await free();
      const p = pointer();
      const path = segment(from, to, FLING_MOVE_PT);
      await within([from, ...path]);
      await p.down([from]);
      // The first moves come at the instant of the touch; the last FLING_TIMED_MOVES carry the speed.
      const untimed = Math.max(0, path.length - FLING_TIMED_MOVES);
      for (const [i, next] of path.entries()) {
        if (i >= untimed) await world.clock.advance(FLING_MOVE_MS);
        await p.move([next]);
      }
      await p.up();
    },

    async pinch(centre, factor) {
      await free();
      if (world.device.pointer === 'mouse') {
        await within([centre]);
        await gestures.wheel(centre, trackpadPinch(factor), { ctrl: true });
        return;
      }
      const size = await windowSize();
      const fingers = pinchFingers(centre, factor, size);
      if (fingers === null) {
        throw new Error(`a pinch by ${plain(factor)} about ${pointText(centre)} does not fit into the window`);
      }
      await gestures.twoFingers([fingers.start, ...pairMoves(fingers.start, fingers.end)]);
    },

    async twoFingers(pairs) {
      await free();
      if (pairs.length === 0) throw new Error('two fingers need a place to touch down');
      await within(pairs.flat());
      const p = touchPointer(world);
      await p.down(pairs[0]!);
      for (const pair of pairs.slice(1)) await p.move(pair);
      await p.up();
    },

    async doubleTap(at) {
      await free();
      await within([at]);
      if (world.device.pointer === 'mouse') await page().mouse.dblclick(at.x, at.y);
      else {
        await page().touchscreen.tap(at.x, at.y);
        await page().touchscreen.tap(at.x, at.y);
      }
      await world.inputArrived();
    },

    async tap(at) {
      await free();
      await within([at]);
      await world.tapAt(at.x, at.y);
    },

    async longPress(at, ms) {
      await free();
      await within([at]);
      const p = pointer();
      await p.down([at]);
      await world.clock.advance(ms);
      await p.up();
    },

    async mouseDrag(path, options) {
      await free();
      await run(mousePointer(world, options.button, options.ctrl), path, true);
    },

    async wheel(at, deltas, options = {}) {
      await free();
      await within([at]);
      const mouse = page().mouse;
      await mouse.move(at.x, at.y);
      if (options.ctrl) await page().keyboard.down('Control');
      try {
        // One event at a time: the page would take two that wait for one frame as one.
        for (const deltaY of deltas) {
          await mouse.wheel(0, deltaY);
          await world.inputArrived();
        }
      } finally {
        if (options.ctrl) await page().keyboard.up('Control');
      }
    },

    crosshair,
    tape,

    pageGone() {
      // The page is gone, and with it the held drag; the browser's pointer is lifted before the next gesture.
      if (held !== null) stale = held.pointer;
      held = null;
    },
  };
  return gestures;
}

/** For messages: a position as the steps write it. */
export function positionText(p: LatLon): string {
  const lat = `${Math.abs(p.lat).toFixed(6)}° ${p.lat < 0 ? 'S' : 'N'}`;
  return `${lat}, ${Math.abs(p.lon).toFixed(6)}° ${p.lon < 0 ? 'W' : 'E'}`;
}

export { plain, pointText };
