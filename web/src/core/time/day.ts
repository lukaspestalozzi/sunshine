/**
 * Calendar dates, the selected day (DOM-17) and its steps (DOM-19, TIME-8, TIME-12, TIME-13).
 */
import { DAY_MS, MINUTE_MS, type Instant } from './instant';
import { resolveWallTime, wallFromMs, wallTimeAt } from './zone';

/** A calendar date: the selected date (DOM-16). Months and days count from 1. */
export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** Days since 1970-01-01 of a date (proleptic Gregorian). */
export function epochDay(d: CalendarDate): number {
  const t = new Date(0);
  t.setUTCFullYear(d.year, d.month - 1, d.day);
  return Math.round(t.getTime() / DAY_MS);
}

/** The date `days` days after `d`. */
export function addDays(d: CalendarDate, days: number): CalendarDate {
  const w = wallFromMs((epochDay(d) + days) * DAY_MS);
  return { year: w.year, month: w.month, day: w.day };
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayOf(d: CalendarDate): number {
  return (((epochDay(d) + 3) % 7) + 7) % 7; // 1970-01-01 was a Thursday
}

/** `YYYY-MM-DD` → a real calendar date, or undefined. */
export function parseIsoDate(text: string): CalendarDate | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m === null) return undefined;
  const d = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  const back = addDays(d, 0);
  return back.year === d.year && back.month === d.month && back.day === d.day ? d : undefined;
}

/** A date as `YYYY-MM-DD`. */
export function isoDate(d: CalendarDate): string {
  const p = (n: number, w: number): string => String(n).padStart(w, '0');
  return `${p(d.year, 4)}-${p(d.month, 2)}-${p(d.day, 2)}`;
}

/** The wall-clock date of an instant in the zone: the selected date of a selected time (DOM-16). */
export function dateAt(zone: string, at: Instant): CalendarDate {
  const w = wallTimeAt(zone, at);
  return { year: w.year, month: w.month, day: w.day };
}

/** The selected day (DOM-17): from `start` up to, not including, `end`, on the real timeline. */
export interface DayWindow {
  readonly start: Instant;
  readonly end: Instant;
}

/** 00:00 of a date in the zone, a skipped or repeated midnight resolved as DOM-16 says. */
export function midnight(date: CalendarDate, zone: string): Instant {
  return resolveWallTime(zone, { ...date, hour: 0, minute: 0, second: 0, millisecond: 0 });
}

/** The selected day of a date (DOM-17): 24 h, or 23 h, 25 h or another length on a transition day. */
export function dayWindow(date: CalendarDate, zone: string): DayWindow {
  return { start: midnight(date, zone), end: midnight(addDays(date, 1), zone) };
}

// --- steps (DOM-19) ------------------------------------------------------------------------------

/** The step sizes of DOM-19, in minutes. */
export const STEP_MINUTES = [5, 10, 15, 20, 30] as const;
export type StepMinutes = (typeof STEP_MINUTES)[number];

export function isStepMinutes(n: number): n is StepMinutes {
  return (STEP_MINUTES as readonly number[]).includes(n);
}

/** The number of steps of the day: every k ≥ 0 with k · s below the day's length (DOM-19). */
export function stepCount(day: DayWindow, stepMinutes: number): number {
  return Math.ceil((day.end - day.start) / (stepMinutes * MINUTE_MS));
}

/** Step k of the day: k · s after the day's start on the real timeline. */
export function stepAt(day: DayWindow, stepMinutes: number, k: number): Instant {
  return day.start + k * stepMinutes * MINUTE_MS;
}

/** Every step of the day, in order. */
export function daySteps(day: DayWindow, stepMinutes: number): Instant[] {
  return Array.from({ length: stepCount(day, stepMinutes) }, (_, k) => stepAt(day, stepMinutes, k));
}

/**
 * The index of the step a time rounds to (DOM-19, TIME-13): by real time elapsed since the day's
 * start, to the nearest step, a time exactly halfway to the later step, a time after the last
 * step to the last step (and one before the day to the first).
 */
export function nearestStepIndex(day: DayWindow, stepMinutes: number, at: Instant): number {
  const s = stepMinutes * MINUTE_MS;
  const k = Math.floor((at - day.start + s / 2) / s);
  return Math.min(Math.max(k, 0), stepCount(day, stepMinutes) - 1);
}

/** A time rounded to a step of its day (DOM-19, TIME-13). */
export function roundToStep(day: DayWindow, stepMinutes: number, at: Instant): Instant {
  return stepAt(day, stepMinutes, nearestStepIndex(day, stepMinutes, at));
}

/** TIME-12 `Earlier`: the latest step before the time, or the first step. */
export function stepBefore(day: DayWindow, stepMinutes: number, at: Instant): Instant {
  const s = stepMinutes * MINUTE_MS;
  const k = Math.ceil((at - day.start) / s) - 1;
  return stepAt(day, stepMinutes, Math.min(Math.max(k, 0), stepCount(day, stepMinutes) - 1));
}

/** TIME-12 `Later`: the earliest step after the time, or the last step. */
export function stepAfter(day: DayWindow, stepMinutes: number, at: Instant): Instant {
  const s = stepMinutes * MINUTE_MS;
  const k = Math.floor((at - day.start) / s) + 1;
  return stepAt(day, stepMinutes, Math.min(Math.max(k, 0), stepCount(day, stepMinutes) - 1));
}
