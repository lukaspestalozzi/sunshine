// The camera, its rest, its motions, the start view and the last view (VIEW-6 to VIEW-9, EARTH-2,
// EARTH-4, LOOK-4, STATE-4; D4.10, D8 decision 6, D9 gap 3).
//
// - The camera is a centre and a fractional map zoom. Every change goes through `clamp`: the zoom stays
//   within 5 to 17 (EARTH-4), the latitude within ±85.0511287798°, the spec's literal (EARTH-2, D9 gap 3),
//   the longitude within ±180°. The map is always north up and flat: there is no bearing and no tilt.
// - The screen: pt of the map view (the box of `#map`), from its top left corner; the centre of the view
//   is the camera's centre, where the crosshair is (VIEW-7). The view's size comes from the map's box.
// - Motions (LOOK-4, D8 decision 6) run on `clock.animate`: a move to a place 300 ms, a zoom step 200 ms,
//   a fling at most 500 ms; with reduced motion each happens at once. A motion ends by S, so its end is
//   the same in every run.
// - Rest (VIEW-8): the camera is at rest 200 ms of S after its last move, by a timer, also while a finger
//   stays down; while a motion runs it is not. At rest the view is kept as the last view (STATE-4), and
//   also when a page opens or the page is hidden while it moves (VIEW-9: "at the latest when the app goes
//   to the background or opens a page").
// - The start view (VIEW-9): `Alps overview`, or the last view (`Last view` and `My location`; package 28
//   makes the one move of `My location`), or the Alps overview where there is none. A stored centre beyond
//   the latitude limit moves to the nearest valid latitude (EARTH-2).

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import {
  clampLatitude,
  MAX_ZOOM,
  MIN_ZOOM,
  metresPerPt as metresPerPtAt,
  project,
  unproject,
  worldSize,
  wrapLongitude,
} from '../core/earth.ts';
import type { LatLon } from '../core/types.ts';
import type { Kept, Settings } from '../data/settings-format.ts';
import type { TimerId } from '../platform/types.ts';

export interface Camera {
  readonly centre: LatLon;
  readonly zoom: number;
}

export interface CameraController {
  /** Every change. */
  readonly camera: ReadonlySignal<Camera>;
  /** VIEW-8: null while it moves. */
  readonly resting: ReadonlySignal<Camera | null>;
  readonly viewSize: ReadonlySignal<{ widthPt: number; heightPt: number }>;
  setViewSize(widthPt: number, heightPt: number): void;
  /** No motion. */
  jumpTo(to: Partial<Camera>): void;
  /** With the motion of LOOK-4, or at once with reduced motion. `aboutPt` keeps that screen point fixed.
   *  Added by package 21: `user` marks a move that the user made on the map itself (a tap, a double tap,
   *  the wheel, a key), as `movedByUser` counts it. */
  moveTo(to: Partial<Camera>, opts?: { aboutPt?: { x: number; y: number }; user?: boolean }): void;
  /** FIND-7 */
  fit(extent: readonly [west: number, north: number, east: number, south: number]): void;
  /** Gestures: the camera moves from the first call to `gestureEnd`; a fling goes on after it. */
  gestureMove(to: Camera): void;
  gestureEnd(fling?: { vxPtPerS: number; vyPtPerS: number }): void;
  screenToLatLon(xPt: number, yPt: number): LatLon;
  latLonToScreen(p: LatLon): { x: number; y: number };
  metresPerPt(): number;
  /** Added by package 21: where the camera is going, the end of the motion that runs, else the camera. The
   *  map wants the tiles of it, and a zoom step that follows another starts from it. */
  destination?(): Camera;
  /** Added by package 21: whether the user has moved the map since the launch, by a gesture, the wheel or a
   *  key on the map (VIEW-9 `My location`: "unless the user has moved the map before"). */
  readonly movedByUser?: ReadonlySignal<boolean>;
}

/** The Alps overview (VIEW-9). */
export const ALPS_OVERVIEW: Camera = Object.freeze({ centre: Object.freeze({ lat: 46.8182, lon: 8.2275 }), zoom: 10 });

/** VIEW-8, D8 decision 6: the camera is at rest this long after its last move. */
export const REST_MS = 200;
/** D8 decision 6: a move of the camera to a place. */
export const MOVE_MS = 300;
/** D8 decision 6: a zoom step (double tap, wheel notch, `+`, `-`). */
export const ZOOM_STEP_MS = 200;
/** D8 decision 6: a fling lasts at most this long. */
export const FLING_MAX_MS = 500;
/** A fling slows down with this time constant: the speed falls to 1/e in it. */
export const FLING_TAU_MS = 150;
/** A release slower than this is no fling; a fling ends when its speed has fallen to this. */
export const FLING_MIN_PT_PER_S = 200;

export interface ViewSize {
  readonly widthPt: number;
  readonly heightPt: number;
}

// --- pure geometry -----------------------------------------------------------------------------------

/** EARTH-2, EARTH-4: the zoom within 5 to 17, the latitude within the limit, the longitude within ±180°.
 *  A value that is not a number keeps that of `fallback`. */
export function clamp(c: Camera, fallback: Camera = ALPS_OVERVIEW): Camera {
  const zoom = Number.isFinite(c.zoom) ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, c.zoom)) : fallback.zoom;
  const lat = Number.isFinite(c.centre.lat) ? clampLatitude(c.centre.lat) : fallback.centre.lat;
  const lon = Number.isFinite(c.centre.lon) ? wrapLongitude(c.centre.lon) : fallback.centre.lon;
  return { centre: { lat, lon }, zoom };
}

/** VIEW-9: the view at launch, from the settings and the kept last view, which settings-format has read as
 *  valid or null. */
export function startView(startAt: Settings['startAt'], lastView: Kept['lastView']): Camera {
  if (startAt === 'alps-overview' || lastView === null) return ALPS_OVERVIEW;
  return clamp({ centre: { lat: lastView.lat, lon: lastView.lon }, zoom: lastView.zoom });
}

/** The position at a point of the view: unclamped, the longitude wrapped. */
export function screenToLatLonOf(c: Camera, size: ViewSize, xPt: number, yPt: number): LatLon {
  const w = project(c.centre, c.zoom);
  const p = unproject({ x: w.x + xPt - size.widthPt / 2, y: w.y + yPt - size.heightPt / 2 }, c.zoom);
  return { lat: p.lat, lon: wrapLongitude(p.lon) };
}

/** Where the view shows a position: of the world's copies side by side, the one nearest the centre. */
export function latLonToScreenOf(c: Camera, size: ViewSize, p: LatLon): { x: number; y: number } {
  const w = project(c.centre, c.zoom);
  const q = project(p, c.zoom);
  const world = worldSize(c.zoom);
  let dx = q.x - w.x;
  dx -= Math.round(dx / world) * world;
  return { x: size.widthPt / 2 + dx, y: size.heightPt / 2 + (q.y - w.y) };
}

/** The camera after the map's content has moved by (dx, dy) pt on the screen: the centre moves the other way. */
export function moveContent(c: Camera, dx: number, dy: number): Camera {
  const w = project(c.centre, c.zoom);
  const p = unproject({ x: w.x - dx, y: w.y - dy }, c.zoom);
  return clamp({ centre: p, zoom: c.zoom }, c);
}

/** The camera at another zoom that keeps the position under a point of the view at that point. The zoom is
 *  clamped first, so that the point stays where it is also at a limit. */
export function zoomAbout(c: Camera, zoom: number, at: { x: number; y: number }, size: ViewSize): Camera {
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const ox = at.x - size.widthPt / 2;
  const oy = at.y - size.heightPt / 2;
  const w = project(c.centre, c.zoom);
  const s = 2 ** (z - c.zoom);
  // The world point under `at`, at the new zoom, minus the point's offset from the centre.
  const centre = unproject({ x: (w.x + ox) * s - ox, y: (w.y + oy) * s - oy }, z);
  return clamp({ centre, zoom: z }, c);
}

/** FIND-7: the largest zoom at which the extent fits the whole view, without padding, and its middle. */
export function fitCamera(
  extent: readonly [west: number, north: number, east: number, south: number],
  size: ViewSize,
): Camera {
  const [west, north, east, south] = extent;
  const span = east >= west ? east - west : east - west + 360;
  const nw = project({ lat: clampLatitude(Math.max(north, south)), lon: 0 }, 0);
  const se = project({ lat: clampLatitude(Math.min(north, south)), lon: 0 }, 0);
  const wx = (span / 360) * worldSize(0);
  const wy = se.y - nw.y;
  const zx = wx > 0 ? Math.log2(size.widthPt / wx) : Number.POSITIVE_INFINITY;
  const zy = wy > 0 ? Math.log2(size.heightPt / wy) : Number.POSITIVE_INFINITY;
  let zoom = Math.min(zx, zy);
  if (!Number.isFinite(zoom)) zoom = zoom > 0 ? MAX_ZOOM : MIN_ZOOM;
  const centre = unproject({ x: ((west + span / 2 + 180) / 360) * worldSize(0), y: (nw.y + se.y) / 2 }, 0);
  return clamp({ centre, zoom });
}

/** Two cameras show the same view. */
export function sameCamera(a: Camera, b: Camera): boolean {
  return a.zoom === b.zoom && a.centre.lat === b.centre.lat && a.centre.lon === b.centre.lon;
}

/** A motion's course from one camera to another, by the share of it done (0 to 1): in the Web Mercator plane,
 *  the zoom linearly, the shorter way round the 180° meridian. */
export function between(from: Camera, to: Camera, share: number): Camera {
  if (share >= 1) return to;
  const a = project(from.centre, 0);
  const b = project(to.centre, 0);
  const world = worldSize(0);
  let dx = b.x - a.x;
  dx -= Math.round(dx / world) * world;
  const centre = unproject({ x: a.x + dx * share, y: a.y + (b.y - a.y) * share }, 0);
  return clamp({ centre, zoom: from.zoom + (to.zoom - from.zoom) * share }, to);
}

/** LOOK-4: motions ease out. */
export function easeOut(share: number): number {
  const s = Math.min(1, Math.max(0, share));
  return 1 - (1 - s) ** 3;
}

/** A fling: the distance travelled after `t` ms by a start speed of `v` pt/s, slowing down with FLING_TAU_MS. */
export function flingDistance(v: number, t: number): number {
  return (v / 1000) * FLING_TAU_MS * (1 - Math.exp(-t / FLING_TAU_MS));
}

/** How long a fling of start speed `speed` pt/s lasts: until its speed falls to FLING_MIN_PT_PER_S, 500 ms at most. */
export function flingDuration(speed: number): number {
  if (!(speed > FLING_MIN_PT_PER_S)) return 0;
  return Math.min(FLING_MAX_MS, FLING_TAU_MS * Math.log(speed / FLING_MIN_PT_PER_S));
}

// --- the controller ------------------------------------------------------------------------------------

export function createCameraController(ctx: AppContext): CameraController {
  const { clock, env } = ctx.platform;
  const settings = ctx.settings;

  const start = startView(settings.values.peek().startAt, settings.kept.peek().lastView);
  const camera = signal<Camera>(start);
  const resting = signal<Camera | null>(start);
  const viewSize = signal<ViewSize>({ widthPt: 0, heightPt: 0 });
  const movedByUser = signal(false);

  let restTimer: TimerId | null = null;
  /** The running motion: its end, and the function that stops it. */
  let motion: { readonly to: Camera; readonly stop: () => void } | null = null;

  const keepView = (c: Camera): void => {
    settings.keep('lastView', { lat: c.centre.lat, lon: c.centre.lon, zoom: c.zoom });
  };

  const armRest = (): void => {
    if (restTimer !== null) clock.clearTimeout(restTimer);
    restTimer = clock.setTimeout(
      () => {
        restTimer = null;
        if (motion !== null) return; // the motion's end arms it again
        const c = camera.peek();
        resting.value = c;
        keepView(c);
      },
      REST_MS,
      'camera rest',
    );
  };

  /** Shows a camera: every change of the view makes the camera move, and it rests REST_MS after the last. */
  const show = (c: Camera): void => {
    const next = clamp(c, camera.peek());
    if (sameCamera(next, camera.peek())) return;
    camera.value = next;
    if (resting.peek() !== null) resting.value = null;
    armRest();
  };

  const stopMotion = (): void => {
    const m = motion;
    motion = null;
    m?.stop();
  };

  /** Runs a motion of `ms` along `at(share)`, which gives `to` at 1; at once with reduced motion. */
  const run = (to: Camera, ms: number, at: (share: number) => Camera, label: string): void => {
    stopMotion();
    if (ms <= 0 || env.reducedMotion()) {
      show(to);
      return;
    }
    const t0 = clock.now();
    let running = true;
    const stop = clock.animate((now) => {
      if (!running) return false;
      const share = Math.min(1, (now - t0) / ms);
      if (share >= 1) {
        running = false;
        if (motion?.stop === stop) motion = null;
        show(to);
        armRest();
        return false;
      }
      show(at(share));
      return true;
    }, label);
    motion = { to, stop };
  };

  const size = (): ViewSize => viewSize.peek();
  const middle = (): { x: number; y: number } => ({ x: size().widthPt / 2, y: size().heightPt / 2 });

  const moveTo = (to: Partial<Camera>, opts: { aboutPt?: { x: number; y: number }; user?: boolean } = {}): void => {
    if (opts.user === true) movedByUser.value = true;
    const from = camera.peek();
    if (to.centre === undefined) {
      if (to.zoom === undefined) return;
      // A zoom step about a point of the view, which stays where it is all along.
      const about = opts.aboutPt ?? middle();
      const target = zoomAbout(from, to.zoom, about, size());
      run(
        target,
        ZOOM_STEP_MS,
        (s) => zoomAbout(from, from.zoom + (target.zoom - from.zoom) * easeOut(s), about, size()),
        'zoom',
      );
      return;
    }
    const target = clamp({ centre: to.centre, zoom: to.zoom ?? from.zoom }, from);
    run(target, MOVE_MS, (s) => between(from, target, easeOut(s)), 'camera move');
  };

  // VIEW-9: the view is kept at the latest when a page opens or the page goes to the background.
  ctx.router.page.subscribe((page) => {
    if (page !== 'map') keepView(motion?.to ?? camera.peek());
  });
  env.onVisible((visible) => {
    if (!visible) keepView(motion?.to ?? camera.peek());
  });

  return {
    camera,
    resting,
    viewSize,
    movedByUser,
    setViewSize(widthPt, heightPt): void {
      const now = viewSize.peek();
      if (now.widthPt === widthPt && now.heightPt === heightPt) return;
      viewSize.value = { widthPt, heightPt };
    },
    jumpTo(to): void {
      stopMotion();
      const from = camera.peek();
      show({ centre: to.centre ?? from.centre, zoom: to.zoom ?? from.zoom });
    },
    moveTo,
    fit(extent): void {
      const target = fitCamera(extent, size());
      moveTo({ centre: target.centre, zoom: target.zoom });
    },
    gestureMove(to): void {
      stopMotion();
      movedByUser.value = true;
      show(to);
    },
    gestureEnd(fling): void {
      if (fling === undefined) return;
      const speed = Math.hypot(fling.vxPtPerS, fling.vyPtPerS);
      const ms = flingDuration(speed);
      if (ms <= 0) return;
      const from = camera.peek();
      const ux = fling.vxPtPerS / speed;
      const uy = fling.vyPtPerS / speed;
      const at = (share: number): Camera => {
        const d = flingDistance(speed, share * ms);
        return moveContent(from, ux * d, uy * d);
      };
      run(at(1), ms, at, 'fling');
    },
    screenToLatLon: (xPt, yPt) => screenToLatLonOf(camera.value, viewSize.value, xPt, yPt),
    latLonToScreen: (p) => latLonToScreenOf(camera.value, viewSize.value, p),
    metresPerPt: () => metresPerPtAt(camera.value.centre.lat, camera.value.zoom),
    destination: () => motion?.to ?? camera.peek(),
  };
}
