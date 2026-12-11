/**
 * The map's pointer gestures (MAP-1, MAP-4, MAP-8, WEB-11), touch and mouse alike, recognised from
 * pointer events (architecture section 3):
 *
 * - drag: one pointer moving more than TAP_SLOP_PT pans the map by its whole way from the down point;
 * - fling: a drag released at RELEASE_SPEED pt/s or more, measured over the last VELOCITY_WINDOW_MS
 *   of real time, with its last move at most FLING_MAX_IDLE_MS before the release;
 * - pinch: two pointers zoom about their midpoint by the ratio of their distances and pan with it;
 *   their rotation and a common vertical drag (the tilt gestures of map libraries) neither rotate
 *   nor tilt the map (MAP-4); no fling follows a gesture that had two pointers;
 * - tap: a pointer down and up within TAP_SLOP_PT; a second tap within DOUBLE_TAP_MS of S and
 *   DOUBLE_TAP_SLOP_PT is a double tap (zoom), else the tap centres once DOUBLE_TAP_MS of S have
 *   passed (MAP-8: a double tap does not centre; architecture D6). The taps of one test step are
 *   simultaneous on S, so S decides the double tap and real time decides velocities.
 *
 * Only the primary button of a mouse acts: drags with another button (rotation in map libraries)
 * do nothing. Environment-free: positions in pt, times in ms, S from the clock port.
 */
import type { Clock, TimerHandle } from '../../ports/clock';

export const TAP_SLOP_PT = 6;
export const DOUBLE_TAP_MS = 250;
export const DOUBLE_TAP_SLOP_PT = 30;
export const RELEASE_SPEED = 300;
export const VELOCITY_WINDOW_MS = 80;
export const FLING_MAX_IDLE_MS = 50;

export interface PointerInput {
  readonly id: number;
  /** pt from the map's top-left corner. */
  readonly x: number;
  readonly y: number;
  /** Real time, ms. */
  readonly t: number;
  /** 0: the primary button (also every touch). */
  readonly button: number;
}

export interface GestureTarget {
  /** A pointer went down: running motions stop. */
  pointerDown(): void;
  /** A drag or pinch begins; the camera moves until `end`. */
  begin(): void;
  /** The map's content moves by (dx, dy) pt. */
  pan(dx: number, dy: number): void;
  /** Zoom by `levels` about the point (x, y). */
  zoomBy(levels: number, x: number, y: number): void;
  /** The drag or pinch ends, flinging with this velocity (pt/s) or not. */
  end(fling: { vx: number; vy: number } | null): void;
  /** A tap or click that is not part of a double tap, once DOUBLE_TAP_MS of S have passed. */
  tap(x: number, y: number): void;
  /** A double tap or double click at the point of its first tap. */
  doubleTap(x: number, y: number): void;
  /** A tap was recognised (ABOUT-1: the first tap on the map acts at once). */
  tapped(): void;
}

interface Tracked {
  x: number;
  y: number;
  readonly startX: number;
  readonly startY: number;
}

type Mode = 'idle' | 'pending' | 'drag' | 'pinch';

export class GestureRecognizer {
  private readonly pointers = new Map<number, Tracked>();
  private mode: Mode = 'idle';
  private multi = false;
  private samples: { t: number; x: number; y: number }[] = [];
  private lastX = 0;
  private lastY = 0;
  private pinchDistance = 0;
  private pinchMidX = 0;
  private pinchMidY = 0;
  private pendingTap: { x: number; y: number; timer: TimerHandle } | null = null;
  /** The first tap of a possible double tap, while its second pointer is down. */
  private firstTap: { x: number; y: number } | null = null;

  constructor(
    private readonly clock: Clock,
    private readonly target: GestureTarget,
  ) {}

  /** Whether a pointer is down on the map. */
  get active(): boolean {
    return this.pointers.size > 0;
  }

  down(p: PointerInput): void {
    if (p.button !== 0 || this.pointers.has(p.id)) return;
    this.target.pointerDown();
    this.pointers.set(p.id, { x: p.x, y: p.y, startX: p.x, startY: p.y });
    if (this.pointers.size === 1) {
      this.mode = 'pending';
      this.multi = false;
      this.samples = [{ t: p.t, x: p.x, y: p.y }];
      this.firstTap = null;
      const pending = this.pendingTap;
      if (pending !== null) {
        this.clock.clearTimeout(pending.timer);
        this.pendingTap = null;
        if (Math.hypot(p.x - pending.x, p.y - pending.y) <= DOUBLE_TAP_SLOP_PT) this.firstTap = pending;
      }
      return;
    }
    if (this.pointers.size === 2) {
      if (this.mode === 'pending') this.target.begin();
      this.mode = 'pinch';
      this.multi = true;
      this.firstTap = null;
      this.startPinch();
    }
  }

  move(p: PointerInput): void {
    const tracked = this.pointers.get(p.id);
    if (tracked === undefined) return;
    tracked.x = p.x;
    tracked.y = p.y;
    switch (this.mode) {
      case 'pending':
        if (Math.hypot(p.x - tracked.startX, p.y - tracked.startY) <= TAP_SLOP_PT) return;
        this.mode = 'drag';
        this.firstTap = null;
        this.target.begin();
        this.target.pan(p.x - tracked.startX, p.y - tracked.startY);
        this.lastX = p.x;
        this.lastY = p.y;
        this.sample(p);
        return;
      case 'drag':
        this.target.pan(p.x - this.lastX, p.y - this.lastY);
        this.lastX = p.x;
        this.lastY = p.y;
        this.sample(p);
        return;
      case 'pinch':
        this.updatePinch();
        return;
      case 'idle':
        return;
    }
  }

  up(p: PointerInput): void {
    const tracked = this.pointers.get(p.id);
    if (tracked === undefined) return;
    // The release's own position counts as the last move (a pending pointer may turn into a drag).
    if ((this.mode === 'drag' || this.mode === 'pending') && (p.x !== tracked.x || p.y !== tracked.y)) this.move(p);
    this.pointers.delete(p.id);
    switch (this.mode) {
      case 'pending': {
        this.mode = 'idle';
        this.target.tapped();
        const first = this.firstTap;
        this.firstTap = null;
        if (first !== null) {
          this.target.doubleTap(first.x, first.y);
          return;
        }
        const x = tracked.startX;
        const y = tracked.startY;
        const timer = this.clock.setTimeout(() => {
          if (this.pendingTap?.timer !== timer) return;
          this.pendingTap = null;
          this.target.tap(x, y);
        }, DOUBLE_TAP_MS);
        this.pendingTap = { x, y, timer };
        return;
      }
      case 'drag':
        this.mode = 'idle';
        this.target.end(this.multi ? null : this.flingVelocity(p.t));
        return;
      case 'pinch': {
        const rest = [...this.pointers.values()];
        if (rest.length === 1) {
          // The remaining pointer drags on; a gesture that had two pointers does not fling.
          const r = rest[0] as Tracked;
          this.mode = 'drag';
          this.lastX = r.x;
          this.lastY = r.y;
          this.samples = [];
        } else if (rest.length >= 2) {
          this.startPinch();
        } else {
          this.mode = 'idle';
          this.target.end(null);
        }
        return;
      }
      case 'idle':
        return;
    }
  }

  cancel(id: number): void {
    if (!this.pointers.delete(id)) return;
    if (this.pointers.size > 0) {
      if (this.mode === 'pinch' && this.pointers.size === 1) {
        const r = [...this.pointers.values()][0] as Tracked;
        this.mode = 'drag';
        this.lastX = r.x;
        this.lastY = r.y;
        this.samples = [];
      }
      return;
    }
    if (this.mode === 'drag' || this.mode === 'pinch') this.target.end(null);
    this.mode = 'idle';
    this.firstTap = null;
  }

  /** Forgets a tap that waits for its double-tap time (the map is left, or moved by other means). */
  dropPendingTap(): void {
    if (this.pendingTap !== null) this.clock.clearTimeout(this.pendingTap.timer);
    this.pendingTap = null;
  }

  private sample(p: PointerInput): void {
    this.samples.push({ t: p.t, x: p.x, y: p.y });
    const oldest = p.t - 4 * VELOCITY_WINDOW_MS;
    while (this.samples.length > 2 && (this.samples[0] as { t: number }).t < oldest) this.samples.shift();
  }

  private flingVelocity(releaseT: number): { vx: number; vy: number } | null {
    const recent = this.samples.filter((s) => s.t >= releaseT - VELOCITY_WINDOW_MS);
    const last = recent[recent.length - 1];
    const first = recent[0];
    if (last === undefined || first === undefined || recent.length < 2) return null;
    if (releaseT - last.t > FLING_MAX_IDLE_MS) return null;
    const dt = (last.t - first.t) / 1000;
    if (dt <= 0) return null;
    const vx = (last.x - first.x) / dt;
    const vy = (last.y - first.y) / dt;
    return Math.hypot(vx, vy) >= RELEASE_SPEED ? { vx, vy } : null;
  }

  private twoPointers(): [Tracked, Tracked] {
    const [a, b] = [...this.pointers.values()];
    return [a as Tracked, b as Tracked];
  }

  private startPinch(): void {
    const [a, b] = this.twoPointers();
    this.pinchDistance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    this.pinchMidX = (a.x + b.x) / 2;
    this.pinchMidY = (a.y + b.y) / 2;
  }

  private updatePinch(): void {
    const [a, b] = this.twoPointers();
    const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const levels = Math.log2(distance / this.pinchDistance);
    if (levels !== 0) this.target.zoomBy(levels, this.pinchMidX, this.pinchMidY);
    if (midX !== this.pinchMidX || midY !== this.pinchMidY) {
      this.target.pan(midX - this.pinchMidX, midY - this.pinchMidY);
    }
    this.pinchDistance = distance;
    this.pinchMidX = midX;
    this.pinchMidY = midY;
  }
}
