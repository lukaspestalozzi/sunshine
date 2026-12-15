// The time tape's geometry and gestures: drag, fling, tap and the keys of `Earlier` and `Later` (INFO-5,
// SITE-4, LOOK-4; D4.11, D8 decisions 6 and 10). Plain code without the DOM, so that the unit tests run it;
// `TimeTape.tsx` gives it the pointer's positions and draws what it says.
//
// The strip spans the selected day linearly: from the start of its first step to the end of its last,
// PT_PER_MIN pt per minute of real time; the needle is fixed in the middle of the tape. A drag moves the
// strip under the needle (to the left: later) from where the finger went down, and the needle stops at the
// day's first and last step; while the finger is down the needle shows the exact time under it, and the
// selected time is the step nearest to it. A release without speed leaves the selected step under the
// needle. A release with speed flings: the tape glides on, slowing down evenly, for FLING_MS of the
// device's clock, and stops on a step; with reduced motion it is there at once. The speed is measured on
// the device's clock S, so a drag whose moves arrive at one instant has none. A touch that moves less than
// TAP_SLOP_PT is a tap: it selects the step nearest the tapped point.

import { signal } from '@preact/signals';
import { nearestStep, toLocal, type ZoneRules } from '../../core/time.ts';
import type { Instant } from '../../core/types.ts';
import type { Clock } from '../../platform/types.ts';
import { earlierStep, laterStep } from '../../state/selection.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;

/** The tape's scale: pt of the strip per minute of real time (an hour is 60 pt). */
export const PT_PER_MIN = 1;
/** ms of real time per pt of the strip. */
export const MS_PER_PT = MINUTE_MS / PT_PER_MIN;
/** A touch that moves less than this is a tap. */
export const TAP_SLOP_PT = 6;
/** The speed at release from which a drag flings, in pt per s. */
export const FLING_MIN_PT_PER_S = 300;
/** D8 decision 6: a fling of the tape lasts at most 500 ms. */
export const FLING_MS = 500;
/** The speed at release is measured over the moves of this last span of S. */
export const VELOCITY_WINDOW_MS = 100;
/** A finger that has stood still this long before the release has no speed. */
export const STILL_MS = 50;

/** The day as the tape shows it: its steps and the length of a step. */
export interface TapeDay {
  readonly steps: readonly Instant[];
  readonly stepMin: number;
}

/** The start of the strip: the first step. */
export const stripStart = (day: TapeDay): Instant => day.steps[0] ?? 0;

/** The strip's width in pt: every step, the last one to its end. */
export const stripWidth = (day: TapeDay): number => (day.steps.length * day.stepMin * MINUTE_MS) / MS_PER_PT;

/** The needle's time for a selected time: the time itself, but at the day's first and last step at most (a
 *  time between steps is shown at its exact position, a time after the last step at the last step). */
export function needleFor(t: Instant, day: TapeDay): Instant {
  const first = day.steps[0];
  const last = day.steps[day.steps.length - 1];
  if (first === undefined || last === undefined) return t;
  return Math.min(Math.max(t, first), last);
}

/** Where the strip draws an instant, in pt from its left edge. */
export const xOf = (t: Instant, day: TapeDay): number => (t - stripStart(day)) / MS_PER_PT;

/** The instant that the strip draws at x pt from its left edge. */
export const timeAt = (x: number, day: TapeDay): Instant => stripStart(day) + x * MS_PER_PT;

/** The step nearest to an instant (CLOCK-4); the instant itself for a day without steps. */
export function stepNear(t: Instant, day: TapeDay): Instant {
  const i = nearestStep(t, day.steps, day.stepMin);
  return i < 0 ? t : (day.steps[i] as Instant);
}

/** INFO-5: hour ticks every 60 real minutes from the day's start, each with its wall-clock hour. */
export function hourTicks(span: { start: Instant; end: Instant }, z: ZoneRules): { at: Instant; label: string }[] {
  const ticks: { at: Instant; label: string }[] = [];
  for (let at = span.start; at < span.end; at += HOUR_MS) ticks.push({ at, label: String(toLocal(at, z).h) });
  return ticks;
}

/** LOOK-5, VIEW-11: an hour label is shown only while it lies wholly inside the tape, which clips the moving
 *  strip; one that reaches past an edge is hidden, its tick stays. Boxes in pt of the window. */
export const labelShown = (label: { left: number; right: number }, tape: { left: number; right: number }): boolean =>
  label.left >= tape.left && label.right <= tape.right;

/** A position of the finger at an instant of S. */
export interface Sample {
  readonly t: Instant;
  readonly x: number;
}

/** The finger's speed at its release, in pt per s of S (negative: to the left), from the moves of the last
 *  VELOCITY_WINDOW_MS; 0 where S has not moved between them or the finger stood still before the release. */
export function releaseVelocity(samples: readonly Sample[], releaseAt: Instant): number {
  const recent = samples.filter((s) => s.t >= releaseAt - VELOCITY_WINDOW_MS && s.t <= releaseAt);
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (first === undefined || last === undefined) return 0;
  if (releaseAt - last.t > STILL_MS) return 0;
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return ((last.x - first.x) / dt) * 1000;
}

/** Where a fling from `from` with the finger's speed v (pt per s) comes to rest: it slows down evenly over
 *  FLING_MS, so it goes v · FLING_MS / 2 further, then to the nearest step within the day. */
export function flingTarget(from: Instant, v: number, day: TapeDay): Instant {
  const pt = (v * FLING_MS) / 1000 / 2;
  // The finger moving left pulls later times under the needle.
  return stepNear(needleFor(from - pt * MS_PER_PT, day), day);
}

/** The fling's time after `elapsed` ms: slowing down evenly from its start to its end. */
export function flingAt(from: Instant, to: Instant, elapsed: number): Instant {
  const p = Math.min(1, Math.max(0, elapsed / FLING_MS));
  return from + (to - from) * (1 - (1 - p) * (1 - p));
}

/** What the tape needs of the app. */
export interface TapeHost {
  readonly clock: Clock;
  reducedMotion(): boolean;
  day(): TapeDay;
  /** The selected time. */
  time(): Instant;
  setTime(t: Instant): void;
}

export interface TapeController {
  /** The time under the needle while a finger or a fling moves the tape; null: the selected time's. */
  readonly moving: { readonly value: Instant | null };
  /** A finger touches the tape at x (any frame of reference that `up` and `move` share). */
  down(id: number, x: number): void;
  move(id: number, x: number): void;
  /** The finger lifts; `timeAtX` gives the instant drawn at x, for a tap. */
  up(id: number, x: number, timeAtX: (x: number) => Instant): void;
  /** The gesture is cancelled: the needle goes to the selected step. */
  cancel(id: number): void;
  /** `Earlier` and `Later` (INFO-5, SITE-4). */
  step(direction: 'earlier' | 'later'): void;
  /** Ends a gesture or a fling without a change of the selected time: the needle goes back to it. */
  stop(): void;
}

export function createTapeController(host: TapeHost): TapeController {
  const moving = signal<Instant | null>(null);
  let finger: { id: number; x0: number; t0: Instant; dragging: boolean; samples: Sample[] } | null = null;
  let fling: { stop: () => void; to: Instant } | null = null;

  /** The selected time follows the needle to its nearest step (INFO-5: "during a drag the selected time
   *  is the step nearest the needle"). */
  const follow = (needle: Instant): void => {
    const step = stepNear(needle, host.day());
    if (step !== host.time()) host.setTime(step);
  };

  const endFling = (at: Instant | null): void => {
    if (fling === null) return;
    const f = fling;
    fling = null;
    f.stop();
    if (at !== null) follow(at);
  };

  const startFling = (from: Instant, v: number): void => {
    const day = host.day();
    const to = flingTarget(from, v, day);
    if (host.reducedMotion() || to === from) {
      moving.value = null;
      follow(to);
      return;
    }
    const start = host.clock.now();
    moving.value = from;
    const stop = host.clock.animate((now) => {
      const elapsed = now - start;
      if (elapsed >= FLING_MS) {
        fling = null;
        follow(to);
        moving.value = null;
        return false;
      }
      const t = flingAt(from, to, elapsed);
      moving.value = t;
      follow(t);
      return true;
    }, 'time tape: fling');
    fling = { stop, to };
  };

  return {
    moving,
    down(id, x) {
      if (finger !== null) return;
      // A finger on a gliding tape stops it where it is.
      const current = moving.value;
      if (fling !== null) endFling(current);
      const t0 = current ?? needleFor(host.time(), host.day());
      moving.value = null;
      finger = { id, x0: x, t0, dragging: false, samples: [{ t: host.clock.now(), x }] };
    },
    move(id, x) {
      if (finger === null || finger.id !== id) return;
      finger.samples.push({ t: host.clock.now(), x });
      if (finger.samples.length > 64) finger.samples.splice(0, finger.samples.length - 32);
      if (!finger.dragging && Math.abs(x - finger.x0) < TAP_SLOP_PT) return;
      finger.dragging = true;
      const needle = needleFor(finger.t0 + (finger.x0 - x) * MS_PER_PT, host.day());
      moving.value = needle;
      follow(needle);
    },
    up(id, x, timeAtX) {
      if (finger === null || finger.id !== id) return;
      const f = finger;
      finger = null;
      if (!f.dragging) {
        moving.value = null;
        const day = host.day();
        host.setTime(stepNear(needleFor(timeAtX(x), day), day));
        return;
      }
      const now = host.clock.now();
      const v = releaseVelocity([...f.samples, { t: now, x }], now);
      const needle = moving.value ?? f.t0;
      if (Math.abs(v) >= FLING_MIN_PT_PER_S) {
        startFling(needle, v);
        return;
      }
      moving.value = null;
      follow(needle);
    },
    cancel(id) {
      if (finger === null || finger.id !== id) return;
      finger = null;
      moving.value = null;
    },
    step(direction) {
      const current = moving.value;
      if (fling !== null) endFling(current);
      finger = null;
      moving.value = null;
      const day = host.day();
      const t = host.time();
      const next = direction === 'earlier' ? earlierStep(t, day.steps) : laterStep(t, day.steps);
      if (next !== null && next !== t) host.setTime(next);
    },
    stop() {
      endFling(null);
      finger = null;
      moving.value = null;
    },
  };
}
