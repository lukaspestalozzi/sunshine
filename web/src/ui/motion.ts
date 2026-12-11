/**
 * Real-time motions (UI-52): the few moves that animate, driven by the browser's frames. They run on
 * real time, not on S (STEPS.md 5.1 allows it), and each holds a work token from its start to its
 * end, so that a step waits for it in real time (architecture section 4). Under the reduce-motion
 * setting a motion jumps to its end at once; `finish` jumps to the end too (a page that turns
 * hidden draws no frames), `cancel` stops where the motion is (another gesture takes over).
 */
import type { Work } from '../ports/work';

export interface Motion {
  /** Jumps to the end now. */
  finish(): void;
  /** Stops where it is. */
  cancel(): void;
  readonly running: boolean;
}

export interface MotionOptions {
  readonly work: Work;
  readonly label: string;
  /** Real-time length in ms. */
  readonly durationMs: number;
  /** UI-52: jump to the end at once. */
  readonly reduced: boolean;
  /** Maps 0…1 of the time to 0…1 of the way; ease-out by default. */
  readonly easing?: (t: number) => number;
  /** Applies the motion at `progress` (0…1 of the way). */
  apply(progress: number): void;
  /** Called once, when the motion ends in any way. */
  onEnd?(): void;
}

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

export function animate(options: MotionOptions): Motion {
  const easing = options.easing ?? easeOutCubic;
  let running = true;
  let frame = 0;
  const endWork = options.work.begin(options.label);
  const end = () => {
    if (!running) return;
    running = false;
    if (frame !== 0) cancelAnimationFrame(frame);
    frame = 0;
    endWork();
    options.onEnd?.();
  };
  const motion: Motion = {
    finish() {
      if (!running) return;
      options.apply(1);
      end();
    },
    cancel: end,
    get running() {
      return running;
    },
  };
  if (options.reduced || options.durationMs <= 0) {
    motion.finish();
    return motion;
  }
  const start = performance.now();
  const tick = (now: number) => {
    frame = 0;
    if (!running) return;
    const t = Math.min(1, Math.max(0, (now - start) / options.durationMs));
    if (t >= 1) {
      motion.finish();
      return;
    }
    options.apply(easing(t));
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return motion;
}

/** The current real time in ms, for gesture velocities (event timestamps share its origin). */
export function realNow(): number {
  return performance.now();
}
