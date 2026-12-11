/**
 * What the user's pointer, wheel and keys do to the camera (MAP-1, MAP-8, WEB-11, UI-52), and the
 * real-time motions that some of them start:
 *
 * - drags and pinches move the camera with the fingers; a fling glides on, slowing exponentially;
 * - a double tap zooms in one level about its point, a single tap centres its point, each animated
 *   within DOUBLE_TAP_ANIMATION_MS / TAP_ANIMATION_MS of real time;
 * - the wheel zooms about the pointer, WHEEL_LEVELS_PER_NOTCH per notch, animated within
 *   WHEEL_ANIMATION_MS; with Ctrl (a trackpad pinch) it follows the gesture at once;
 * - on the focused map the arrow keys pan by 25 % of the map's width or height and `+`, `=` and `-`
 *   zoom by one level about the centre, at once (UI-52 lists no keyboard motion; architecture D8).
 *
 * Every gesture, tap, wheel event and key counts as the user's action on the map (ABOUT-1, MAP-5).
 * The camera stays within its limits (MAP-1, DOM-2) through `MapState.set`.
 */
import { clampZoom, centreOn, panBy, zoomAbout } from '../../app/camera';
import type { MapState } from '../../app/map';
import type { Clock } from '../../ports/clock';
import type { Work } from '../../ports/work';
import type { Motion } from '../motion';
import { animate } from '../motion';
import type { GestureTarget } from './gestures';
import { GestureRecognizer } from './gestures';

export const TAP_ANIMATION_MS = 250;
export const DOUBLE_TAP_ANIMATION_MS = 250;
export const WHEEL_ANIMATION_MS = 150;
/** One wheel notch (100 px of `deltaY`, INPUT.wheelNotchDeltaY) zooms half a level (WEB-11: at most one). */
export const WHEEL_LEVELS_PER_NOTCH = 0.5;
export const WHEEL_NOTCH_PX = 100;
/** A fling's time constant: it travels its release speed times this, slowing exponentially. */
export const FLING_TIME_CONSTANT_MS = 250;
/** WEB-11: the arrow keys pan by this part of the map's width or height. */
export const KEY_PAN_PART = 0.25;

/** `deltaY` of a wheel event in px, whatever its `deltaMode` (lines: 3 to a notch; pages: a screen). */
export function wheelDeltaPx(deltaY: number, deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return (deltaY * WHEEL_NOTCH_PX) / 3;
  if (deltaMode === 2) return deltaY * pageHeight;
  return deltaY;
}

/**
 * Zoom levels of one wheel event: a wheel (forward, negative `deltaY`: in) zooms in proportion to
 * its notches; a trackpad pinch, which Chromium sends with Ctrl and `deltaY` = −100 · ln(scale),
 * follows its scale exactly.
 */
export function wheelLevels(deltaPx: number, ctrlKey: boolean): number {
  if (ctrlKey) return -deltaPx / (100 * Math.LN2);
  return (-deltaPx / WHEEL_NOTCH_PX) * WHEEL_LEVELS_PER_NOTCH;
}

/** WEB-11: what a key does on the focused map, or null for another key. */
export function keyMove(key: string): { pan: [number, number] } | { zoom: 1 | -1 } | null {
  switch (key) {
    case 'ArrowRight':
      return { pan: [KEY_PAN_PART, 0] };
    case 'ArrowLeft':
      return { pan: [-KEY_PAN_PART, 0] };
    case 'ArrowDown':
      return { pan: [0, KEY_PAN_PART] };
    case 'ArrowUp':
      return { pan: [0, -KEY_PAN_PART] };
    case '+':
    case '=':
      return { zoom: 1 };
    case '-':
      return { zoom: -1 };
    default:
      return null;
  }
}

export interface InteractionDeps {
  readonly map: MapState;
  readonly clock: Clock;
  readonly work: Work;
  /** UI-52: the reduce-motion setting. */
  reducedMotion(): boolean;
}

export class MapInteraction implements GestureTarget {
  readonly gestures: GestureRecognizer;
  private motion: Motion | null = null;
  private endGestureMove: (() => void) | null = null;
  /** The zoom a running wheel animation goes to, so that further notches add to it. */
  private wheelTarget: number | null = null;

  constructor(private readonly deps: InteractionDeps) {
    this.gestures = new GestureRecognizer(deps.clock, this);
    deps.map.onInterrupt(() => this.stopMotion());
  }

  /** Stops a running motion where it is. */
  stopMotion(): void {
    const motion = this.motion;
    this.motion = null;
    this.wheelTarget = null;
    motion?.cancel();
  }

  /** Jumps a running motion to its end (the page turns hidden: no more frames). */
  finishMotion(): void {
    const motion = this.motion;
    this.motion = null;
    this.wheelTarget = null;
    motion?.finish();
  }

  // --- GestureTarget ---------------------------------------------------------------------------

  pointerDown(): void {
    this.stopMotion();
  }

  begin(): void {
    this.deps.map.userAction();
    this.endGestureMove?.();
    this.endGestureMove = this.deps.map.beginMove();
  }

  pan(dx: number, dy: number): void {
    const { map } = this.deps;
    map.set(panBy(map.camera.peek(), dx, dy));
  }

  zoomBy(levels: number, x: number, y: number): void {
    const { map } = this.deps;
    const camera = map.camera.peek();
    const [ax, ay] = this.fromCentre(x, y);
    map.set(zoomAbout(camera, camera.zoom + levels, ax, ay));
  }

  end(fling: { vx: number; vy: number } | null): void {
    const endGesture = this.endGestureMove;
    this.endGestureMove = null;
    // The fling's move begins before the gesture's ends, so the camera does not rest in between.
    if (fling !== null) this.fling(fling.vx, fling.vy);
    endGesture?.();
  }

  tapped(): void {
    this.deps.map.userAction();
  }

  tap(x: number, y: number): void {
    const { map } = this.deps;
    const start = map.camera.peek();
    const [ax, ay] = this.fromCentre(x, y);
    this.run(TAP_ANIMATION_MS, this.deps.reducedMotion(), (p) => map.set(centreOn(start, ax * p, ay * p)));
  }

  doubleTap(x: number, y: number): void {
    const { map } = this.deps;
    const start = map.camera.peek();
    const [ax, ay] = this.fromCentre(x, y);
    const target = clampZoom(start.zoom + 1);
    this.run(DOUBLE_TAP_ANIMATION_MS, this.deps.reducedMotion(), (p) =>
      map.set(zoomAbout(start, p >= 1 ? target : start.zoom + (target - start.zoom) * p, ax, ay)),
    );
  }

  // --- wheel and keys ----------------------------------------------------------------------------

  wheel(deltaPx: number, ctrlKey: boolean, x: number, y: number): void {
    const { map } = this.deps;
    map.userAction();
    map.wheelTick();
    const levels = wheelLevels(deltaPx, ctrlKey);
    if (levels === 0) return;
    const [ax, ay] = this.fromCentre(x, y);
    if (ctrlKey) {
      this.stopMotion();
      this.at(() => this.zoomBy(levels, x, y));
      return;
    }
    const base = this.wheelTarget ?? map.camera.peek().zoom;
    const target = clampZoom(base + levels);
    this.stopMotion();
    const start = map.camera.peek();
    this.run(WHEEL_ANIMATION_MS, this.deps.reducedMotion(), (p) =>
      map.set(zoomAbout(start, p >= 1 ? target : start.zoom + (target - start.zoom) * p, ax, ay)),
    );
    if (this.motion !== null) this.wheelTarget = target;
  }

  /** Returns whether the key acted on the map. */
  key(key: string): boolean {
    const move = keyMove(key);
    if (move === null) return false;
    const { map } = this.deps;
    map.userAction();
    this.stopMotion();
    const camera = map.camera.peek();
    const { width, height } = map.size.peek();
    this.at(() =>
      map.set(
        'zoom' in move
          ? zoomAbout(camera, camera.zoom + move.zoom, 0, 0)
          : centreOn(camera, move.pan[0] * width, move.pan[1] * height),
      ),
    );
    return true;
  }

  // --- motions -------------------------------------------------------------------------------------

  /** A change at once: one move of the camera, at rest again right after. */
  private at(change: () => void): void {
    const end = this.deps.map.beginMove();
    try {
      change();
    } finally {
      end();
    }
  }

  private run(durationMs: number, reduced: boolean, apply: (progress: number) => void, easing?: (t: number) => number) {
    this.stopMotion();
    const endMove = this.deps.map.beginMove();
    // A reduced motion ends inside `animate`, before it returns.
    let motion: Motion | null = null;
    motion = animate({
      work: this.deps.work,
      label: 'map: motion',
      durationMs,
      reduced,
      apply,
      ...(easing === undefined ? {} : { easing }),
      onEnd: () => {
        endMove();
        if (motion !== null && this.motion === motion) {
          this.motion = null;
          this.wheelTarget = null;
        }
      },
    });
    if (motion.running) this.motion = motion;
  }

  private fling(vx: number, vy: number): void {
    const { map } = this.deps;
    const tau = FLING_TIME_CONSTANT_MS / 1000;
    const dx = vx * tau;
    const dy = vy * tau;
    const travel = Math.hypot(dx, dy);
    if (travel < 1) return;
    // It glides until less than half a pt is left of its way.
    const durationMs = FLING_TIME_CONSTANT_MS * Math.log(travel / 0.5);
    const k = durationMs / FLING_TIME_CONSTANT_MS;
    const norm = 1 - Math.exp(-k);
    const start = map.camera.peek();
    // UI-52: a fling follows the finger and is no animation: it glides under reduce motion too.
    this.run(
      durationMs,
      false,
      (p) => map.set(panBy(start, dx * p, dy * p)),
      (t) => (1 - Math.exp(-k * t)) / norm,
    );
  }

  private fromCentre(x: number, y: number): [number, number] {
    const { width, height } = this.deps.map.size.peek();
    return [x - width / 2, y - height / 2];
  }
}
