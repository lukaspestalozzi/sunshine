// The map's pointer gestures: drag, pinch, tap, double tap, fling, wheel (VIEW-6, VIEW-7, SITE-4,
// LOOK-4; D4.11, D8 decisions 6 and 7, D5.3 item 15).
//
// - All timing is on Platform.clock (S in the tests): the double-tap window, the wait before a single tap
//   acts, the speed of a release. Never `event.timeStamp`.
// - One finger (or the mouse's left button) pans: the map's content follows it, from the point where it
//   touched down, once it has moved more than TAP_SLOP_PT; a release with speed flings.
// - Two fingers zoom by the change of their distance, about the point midway between them where they
//   touched down. They never rotate or tilt the map, and their moving together does not pan it (VIEW-6,
//   read literally: "rotation and tilt gestures do nothing").
// - A tap acts when the double-tap window has passed: it centres the map on the tapped point (VIEW-6,
//   SITE-4 "a click centres"). A second tap within 250 ms of S and 24 pt of the first is a double tap,
//   which zooms in by one level about its point (D8 decision 7). A double click is two clicks.
// - The wheel: with Ctrl (a trackpad pinch, as browsers deliver one) it zooms with the fingers, by
//   −deltaY / (100 · ln 2) levels; without, each event zooms by −deltaY / 100 levels, at most one level a
//   notch (SITE-4), with the motion of a zoom step; both about the pointer.
// - The right and middle buttons do nothing: the mouse gestures with which map libraries rotate or tilt
//   a map (step 220) leave it north up and flat.

import type { Clock, TimerId } from '../../platform/types.ts';
import { type Camera, type CameraController, moveContent, zoomAbout } from '../../state/camera.ts';

/** A finger that moves less than this is still a tap; a drag moves the map once it is farther. */
export const TAP_SLOP_PT = 8;
/** D8 decision 7: a second tap within this time and distance of the first is a double tap. */
export const DOUBLE_TAP_MS = 250;
export const DOUBLE_TAP_PT = 24;
/** The speed of a release is measured over the moves of this last span of time. */
export const VELOCITY_WINDOW_MS = 100;
/** A finger that stood still this long before its release releases without speed. */
export const STILL_MS = 50;
/** A wheel's notch in pixels of `deltaY` (SITE-4: one notch zooms by at most one level). */
export const NOTCH_PX = 100;
/** A trackpad pinch by a factor f comes as `wheel` events with Ctrl whose `deltaY` add up to −100 · ln f. */
export const PINCH_PX = 100;
/** `deltaY` in lines and in pages, as pixels. */
export const LINE_PX = NOTCH_PX / 3;
export const PAGE_PX = 800;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** What the gestures need: the clock and the camera. */
export interface GestureDeps {
  readonly clock: Pick<Clock, 'now' | 'setTimeout' | 'clearTimeout'>;
  readonly camera: Pick<
    CameraController,
    'camera' | 'viewSize' | 'gestureMove' | 'gestureEnd' | 'moveTo' | 'screenToLatLon' | 'destination'
  >;
}

export interface MapGestures {
  down(id: number, at: Point, kind: { mouse: boolean; button: number }): void;
  move(id: number, at: Point): void;
  up(id: number, at: Point): void;
  cancel(id: number): void;
  /** A `wheel` event, its delta in pixels. */
  wheel(at: Point, deltaPx: number, ctrl: boolean): void;
  dispose(): void;
}

/** The speed of a release in pt/s from the samples of the finger (time of S, place), or null. */
export function releaseSpeed(samples: readonly { t: number; x: number; y: number }[], now: number): Point | null {
  const last = samples[samples.length - 1];
  if (last === undefined || now - last.t > STILL_MS) return null;
  const first = samples.find((s) => s.t >= now - VELOCITY_WINDOW_MS);
  if (first === undefined) return null;
  const dt = last.t - first.t;
  if (dt <= 0) return null;
  return { x: ((last.x - first.x) / dt) * 1000, y: ((last.y - first.y) / dt) * 1000 };
}

/** The levels that one `wheel` event zooms by: with Ctrl as the fingers of a trackpad pinch, else at most one. */
export function wheelLevels(deltaPx: number, ctrl: boolean): number {
  if (ctrl) return -deltaPx / (PINCH_PX * Math.LN2);
  return Math.max(-1, Math.min(1, -deltaPx / NOTCH_PX));
}

/** A `wheel` event's `deltaY` in pixels, whatever its `deltaMode`. */
export function wheelPixels(deltaY: number, deltaMode: number): number {
  if (deltaMode === 1) return deltaY * LINE_PX;
  if (deltaMode === 2) return deltaY * PAGE_PX;
  return deltaY;
}

const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

type Mode =
  | { readonly kind: 'idle' }
  /** One finger down that has not moved beyond the slop: maybe a tap. */
  | { readonly kind: 'press'; readonly id: number; readonly from: Point }
  | { readonly kind: 'pan'; readonly id: number; readonly from: Point; readonly start: Camera }
  | { readonly kind: 'pinch'; readonly start: Camera; readonly mid: Point; readonly distance: number };

export function createMapGestures(deps: GestureDeps): MapGestures {
  const { clock, camera } = deps;
  const pointers = new Map<number, Point>();
  let mode: Mode = { kind: 'idle' };
  /** More than one finger since the first touched down: no tap. */
  let several = false;
  let samples: { t: number; x: number; y: number }[] = [];
  let pendingTap: { readonly at: Point; readonly t: number; readonly timer: TimerId } | null = null;

  const size = () => camera.viewSize.peek();

  const clearPending = (): void => {
    if (pendingTap !== null) clock.clearTimeout(pendingTap.timer);
    pendingTap = null;
  };

  const startPinch = (): void => {
    const [a, b] = [...pointers.values()] as [Point, Point];
    mode = {
      kind: 'pinch',
      start: camera.camera.peek(),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: distance(a, b),
    };
  };

  const startPan = (id: number, from: Point): void => {
    mode = { kind: 'pan', id, from, start: camera.camera.peek() };
    samples = [{ t: clock.now(), x: from.x, y: from.y }];
  };

  const tap = (at: Point): void => {
    const now = clock.now();
    if (pendingTap !== null && now - pendingTap.t <= DOUBLE_TAP_MS && distance(pendingTap.at, at) <= DOUBLE_TAP_PT) {
      clearPending();
      const zoom = (camera.destination?.() ?? camera.camera.peek()).zoom + 1;
      camera.moveTo({ zoom }, { aboutPt: at, user: true });
      return;
    }
    clearPending();
    // The tapped position, now: the single tap centres there when the window has passed.
    const place = camera.screenToLatLon(at.x, at.y);
    const timer = clock.setTimeout(
      () => {
        pendingTap = null;
        camera.moveTo({ centre: place }, { user: true });
      },
      DOUBLE_TAP_MS,
      'tap on the map',
    );
    pendingTap = { at, t: now, timer };
  };

  const release = (id: number, at: Point): void => {
    if (!pointers.has(id)) return;
    pointers.delete(id);
    const m = mode;
    if (m.kind === 'press' && m.id === id) {
      mode = { kind: 'idle' };
      if (!several && pointers.size === 0) tap(at);
    } else if (m.kind === 'pan' && m.id === id) {
      mode = { kind: 'idle' };
      samples.push({ t: clock.now(), x: at.x, y: at.y });
      const v = releaseSpeed(samples, clock.now());
      samples = [];
      camera.gestureEnd(v === null ? undefined : { vxPtPerS: v.x, vyPtPerS: v.y });
    } else if (m.kind === 'pinch') {
      if (pointers.size === 1) {
        // The finger that stays pans from where it is.
        const [[other, p]] = [...pointers.entries()] as [[number, Point]];
        startPan(other, p);
      } else {
        mode = { kind: 'idle' };
        camera.gestureEnd();
      }
    }
    if (pointers.size === 0) several = false;
  };

  return {
    down(id, at, kind) {
      if (kind.mouse && kind.button !== 0) return;
      pointers.set(id, at);
      if (pointers.size === 1) {
        // A touch stops a motion that runs, such as a fling.
        const dest = camera.destination?.();
        const now = camera.camera.peek();
        if (dest !== undefined && dest !== now) camera.gestureMove(now);
        mode = { kind: 'press', id, from: at };
        return;
      }
      several = true;
      if (pointers.size === 2) {
        if (mode.kind === 'pan') camera.gestureEnd();
        startPinch();
      }
    },

    move(id, at) {
      if (!pointers.has(id)) return;
      pointers.set(id, at);
      const m = mode;
      switch (m.kind) {
        case 'press':
          if (m.id === id && distance(m.from, at) > TAP_SLOP_PT) {
            clearPending();
            startPan(id, m.from);
            camera.gestureMove(moveContent(camera.camera.peek(), at.x - m.from.x, at.y - m.from.y));
            samples.push({ t: clock.now(), x: at.x, y: at.y });
          }
          return;
        case 'pan':
          if (m.id !== id) return;
          camera.gestureMove(moveContent(m.start, at.x - m.from.x, at.y - m.from.y));
          samples.push({ t: clock.now(), x: at.x, y: at.y });
          if (samples.length > 64) samples = samples.slice(-32);
          return;
        case 'pinch': {
          const [a, b] = [...pointers.values()] as [Point, Point];
          const d = distance(a, b);
          if (!(m.distance > 0) || !(d > 0)) return;
          camera.gestureMove(zoomAbout(m.start, m.start.zoom + Math.log2(d / m.distance), m.mid, size()));
          return;
        }
        case 'idle':
          return;
      }
    },

    up: release,

    cancel(id) {
      if (!pointers.has(id)) return;
      if (mode.kind === 'press' && mode.id === id) several = true; // a cancelled press is no tap
      samples = [];
      const m = mode;
      if (m.kind === 'pan' && m.id === id) {
        pointers.delete(id);
        mode = { kind: 'idle' };
        camera.gestureEnd();
        if (pointers.size === 0) several = false;
        return;
      }
      release(id, pointers.get(id)!);
    },

    wheel(at, deltaPx, ctrl) {
      const levels = wheelLevels(deltaPx, ctrl);
      if (levels === 0 || !Number.isFinite(levels)) return;
      if (ctrl) {
        const c = camera.camera.peek();
        camera.gestureMove(zoomAbout(c, c.zoom + levels, at, size()));
        return;
      }
      const base = (camera.destination?.() ?? camera.camera.peek()).zoom;
      camera.moveTo({ zoom: base + levels }, { aboutPt: at, user: true });
    },

    dispose() {
      clearPending();
      pointers.clear();
      mode = { kind: 'idle' };
    },
  };
}

/** Wires the gestures to the map's element: pointer and wheel events, at points of its box. Returns the
 *  function that removes them. */
export function attachGestures(element: HTMLElement, gestures: MapGestures): () => void {
  const at = (event: { clientX: number; clientY: number }): Point => {
    const box = element.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onDown = (event: PointerEvent): void => {
    const mouse = event.pointerType === 'mouse';
    if (mouse && event.button !== 0) return;
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is gone already: its events still come.
    }
    gestures.down(event.pointerId, at(event), { mouse, button: event.button });
  };
  const onMove = (event: PointerEvent): void => gestures.move(event.pointerId, at(event));
  const onUp = (event: PointerEvent): void => gestures.up(event.pointerId, at(event));
  const onCancel = (event: PointerEvent): void => gestures.cancel(event.pointerId);
  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    gestures.wheel(at(event), wheelPixels(event.deltaY, event.deltaMode), event.ctrlKey);
  };
  const onMenu = (event: Event): void => event.preventDefault();
  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointermove', onMove);
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onCancel);
  element.addEventListener('wheel', onWheel, { passive: false });
  element.addEventListener('contextmenu', onMenu);
  return () => {
    element.removeEventListener('pointerdown', onDown);
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerup', onUp);
    element.removeEventListener('pointercancel', onCancel);
    element.removeEventListener('wheel', onWheel);
    element.removeEventListener('contextmenu', onMenu);
    gestures.dispose();
  };
}
