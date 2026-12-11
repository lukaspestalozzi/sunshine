/**
 * The time tape's fling (TIME-10): after a fast release the scale keeps moving, slows down like a
 * scrolling list and stops on a step. It runs on real time, frame by frame (STEPS.md 5.1 allows it),
 * and holds a work token until it ends, so that the tests wait for it (STEPS.md 5.2). A hidden page
 * draws no frames: the fling then jumps to its end.
 *
 * Under the reduce-motion setting it runs the same: a fling follows the finger and is no animation in
 * UI-52's sense.
 */
import type { Work } from '../../ports/work';

/** Velocities below this at release are a drag that stops, not a fling (pt/s). */
export const FLING_MIN_PT_PER_S = 300;
/** A release later than this after the last move is a drag held still (the input contract). */
export const FLING_MAX_IDLE_MS = 50;
/** The pointer samples that decide the release velocity (ms). */
export const VELOCITY_WINDOW_MS = 80;
/** How far a fling carries per pt/s of release velocity: the time constant of its slowing down (s). */
export const FLING_TIME_CONSTANT_S = 0.325;

export interface Sample {
  /** Real time of the event, ms (`Event.timeStamp`). */
  readonly t: number;
  readonly x: number;
}

/** The release velocity in pt/s (positive: to the right), or 0 when the release is no fling. */
export function releaseVelocity(samples: readonly Sample[], releasedAt: number): number {
  const last = samples[samples.length - 1];
  if (last === undefined || releasedAt - last.t > FLING_MAX_IDLE_MS) return 0;
  const recent = samples.filter((s) => last.t - s.t <= VELOCITY_WINDOW_MS);
  const first = recent[0];
  if (first === undefined || last.t - first.t <= 0) return 0;
  const v = ((last.x - first.x) / (last.t - first.t)) * 1000;
  return Math.abs(v) >= FLING_MIN_PT_PER_S ? v : 0;
}

/** The fraction of a fling's way covered at the fraction `u` of its duration: it slows to a stop. */
export function easeOut(u: number): number {
  const v = Math.min(Math.max(u, 0), 1);
  return 1 - (1 - v) ** 3;
}

/** A duration whose start speed is the release speed: an ease-out of cubic shape starts at 3 × average. */
export function flingDurationMs(distancePt: number, speedPtPerS: number): number {
  if (speedPtPerS <= 0) return 0;
  return Math.min(1200, Math.max(150, ((3 * Math.abs(distancePt)) / speedPtPerS) * 1000));
}

export interface Motion {
  /** Ends the motion at once at its end. */
  finish(): void;
  /** Stops the motion where it is, without reaching its end. */
  cancel(): void;
}

/**
 * Runs `frame(fraction)` on every displayed frame for `durationMs` of real time, the last call with
 * 1, then `done()`. `jumpToEnd` makes it skip to the end (a hidden page).
 */
export function runMotion(
  work: Work,
  label: string,
  durationMs: number,
  frame: (fraction: number) => void,
  done: () => void,
): Motion {
  const end = work.begin(label);
  let start: number | null = null;
  let handle = 0;
  let over = false;
  const stop = (reachEnd: boolean) => {
    if (over) return;
    over = true;
    cancelAnimationFrame(handle);
    if (reachEnd) frame(1);
    done();
    end();
  };
  const tick = (now: number) => {
    if (over) return;
    start ??= now;
    const u = durationMs <= 0 ? 1 : (now - start) / durationMs;
    if (u >= 1) {
      stop(true);
      return;
    }
    frame(u);
    handle = requestAnimationFrame(tick);
  };
  handle = requestAnimationFrame(tick);
  return { finish: () => stop(true), cancel: () => stop(false) };
}
