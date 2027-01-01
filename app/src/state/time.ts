import { signal } from '@preact/signals';
import { type CalendarDate, clockMinutes, type Day, instantOf, isSameDate, nearestStep, neighbourStep } from '../core/time';
import type { Interval } from '../core/sun';
import { stepMs } from './resolution';
import { next } from '../trial';

const MINUTE_MS = 60_000;

/** The dates that can be chosen (INFO-4). */
export const FIRST_DATE: CalendarDate = { year: 2000, month: 1, day: 1 };
export const LAST_DATE: CalendarDate = { year: 2100, month: 12, day: 31 };

/** The current time to the minute (INFO-4). */
const now = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;

/** The selected time (CLOCK-2). A launch selects the current one (STATE-3). */
export const selectedTime = signal(now());

export function selectNow(): void {
  next();
  lookAgain();
  selectedTime.value = now();
}

/** The time when somebody last looked at the page: what counts as today (INFO-4). */
export const lookedAt = signal(Date.now());

/** To call when the page is seen again, and before it shows a calendar. */
export function lookAgain(): void {
  lookedAt.value = Date.now();
}

/** Selects the step nearest to an instant, within a part of the day (CLOCK-4). */
export function selectNearest(day: Day, { start, end }: Interval, instant: number): void {
  selectedTime.value = nearestStep(day, Math.min(end, Math.max(start, instant)), stepMs.peek());
}

export function selectNeighbour(day: Day, direction: 'earlier' | 'later'): void {
  selectedTime.value = neighbourStep(day, selectedTime.peek(), stepMs.peek(), direction);
}

/** Selects a date at the same wall-clock time (INFO-4). The date that is already selected changes nothing. */
export function selectDate(day: Day, date: CalendarDate): void {
  if (isSameDate(date, day.date)) return;
  selectedTime.value = instantOf(date, clockMinutes(day, selectedTime.peek()), day.zone);
}

/** Selects a wall-clock time of the day. The one that is already selected keeps the instant (INFO-4). */
export function selectClock(day: Day, minutes: number): void {
  if (minutes === clockMinutes(day, selectedTime.peek())) return;
  selectedTime.value = instantOf(day.date, minutes, day.zone);
}
