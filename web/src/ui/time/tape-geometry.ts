/**
 * The time tape's geometry (TIME-8 to TIME-11, UI-19): where an instant is drawn, which step the
 * needle selects, where the needle rests, and the hour ticks. Pure: no DOM.
 *
 * The scale runs on the real timeline, 70 pt per hour, so a 23 h or 25 h day is 1610 pt or 1750 pt
 * long and its hour labels skip or repeat a wall-clock hour (TIME-9).
 */
import type { DayWindow, Instant } from '../../core/time';
import { HOUR_MS, MINUTE_MS, stepCount, wallTimeAt } from '../../core/time';

/** UI-19: 70 pt per hour. */
export const PT_PER_HOUR = 70;
export const PT_PER_MS = PT_PER_HOUR / HOUR_MS;

export interface TapeDay {
  readonly day: DayWindow;
  readonly stepMinutes: number;
}

export function stepMs(t: TapeDay): number {
  return t.stepMinutes * MINUTE_MS;
}

export function steps(t: TapeDay): number {
  return stepCount(t.day, t.stepMinutes);
}

export function stepTime(t: TapeDay, k: number): Instant {
  return t.day.start + k * stepMs(t);
}

/** The day's last step (DOM-19). */
export function lastStep(t: TapeDay): Instant {
  return stepTime(t, Math.max(0, steps(t) - 1));
}

/** The needle's time clamped to the tape: from the first to the last step (TIME-10 edges, TIME-11). */
export function clampToSteps(t: TapeDay, at: Instant): Instant {
  return Math.min(Math.max(at, t.day.start), lastStep(t));
}

/** The fractional step index of an instant: k for step k, k + 0.5 halfway to the next. */
export function stepPosition(t: TapeDay, at: Instant): number {
  return (at - t.day.start) / stepMs(t);
}

/** TIME-10: the step nearest to the needle; exactly halfway selects the later step; within the day. */
export function nearestStep(t: TapeDay, at: Instant): number {
  const k = Math.floor(stepPosition(t, at) + 0.5);
  return Math.min(Math.max(k, 0), steps(t) - 1);
}

/**
 * The steps that a needle passes on its way from the fractional position `from` to the step `to`,
 * in order, ending with `to` (TIME-10: the selected time changes at every step the needle passes).
 */
export function stepsPassed(from: number, to: number): number[] {
  const out: number[] = [];
  if (to > from) for (let k = Math.floor(from) + 1; k <= to; k++) out.push(k);
  else if (to < from) for (let k = Math.ceil(from) - 1; k >= to; k--) out.push(k);
  return out;
}

/** The x of an instant, in pt from the needle (later times to the right). */
export function offsetOf(needle: Instant, at: Instant): number {
  return (at - needle) * PT_PER_MS;
}

/** The instant drawn `dx` pt right of the needle. */
export function timeAtOffset(needle: Instant, dx: number): Instant {
  return needle + dx / PT_PER_MS;
}

export interface HourTick {
  readonly at: Instant;
  /** The wall-clock hour at that instant, `0` … `23` (TIME-9). */
  readonly label: string;
}

/** TIME-9: a tick every 60 minutes on the real timeline from the day's start. */
export function hourTicks(day: DayWindow, zone: string): HourTick[] {
  const ticks: HourTick[] = [];
  for (let at = day.start; at < day.end; at += HOUR_MS) ticks.push({ at, label: String(wallTimeAt(zone, at).hour) });
  return ticks;
}
