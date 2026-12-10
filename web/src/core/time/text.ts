/**
 * Times as the app writes them: UTC offsets (DOM-18), minutes of the wall clock (DOM-33 nearest
 * minute and truncation), `HH:mm` (DOM-32) and the date and time chips (TIME-2).
 */
import { dateAt, dayWindow, weekdayOf, type CalendarDate } from './day';
import { MINUTE_MS, SECOND_MS, type Instant } from './instant';
import { offsetAt, wallTimeAt } from './zone';

/**
 * An offset as DOM-18 writes it: `UTC`, `UTC+H`, `UTC-H`, `UTC+H:MM`, `UTC-H:MM`; an offset with
 * seconds rounded to whole minutes half away from zero (−0:44:30 → `UTC-0:45`).
 */
export function formatUtcOffset(offsetMs: number): string {
  const seconds = Math.round(offsetMs / SECOND_MS); // offsets hold whole seconds
  const minutes = Math.sign(seconds) * Math.floor((Math.abs(seconds) + 30) / 60);
  if (minutes === 0) return 'UTC';
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${minutes < 0 ? '-' : '+'}${h}${m === 0 ? '' : `:${String(m).padStart(2, '0')}`}`;
}

/** Milliseconds of `at` past the minute of the zone's wall clock (whose offset may hold seconds). */
function intoMinute(zone: string, at: Instant): number {
  const wall = at + offsetAt(zone, at);
  return ((wall % MINUTE_MS) + MINUTE_MS) % MINUTE_MS;
}

/** DOM-33 "down" to the minute of the wall clock: the current time at launch and on `Now` (TIME-4). */
export function truncateToMinute(zone: string, at: Instant): Instant {
  return at - intoMinute(zone, at);
}

/** DOM-33 "nearest minute" of the wall clock: 30 s and more round up, from the exact instant. */
export function roundToNearestMinute(zone: string, at: Instant): Instant {
  const into = intoMinute(zone, at);
  return into >= 30 * SECOND_MS ? at - into + MINUTE_MS : at - into;
}

/** The wall-clock time of `at` as `HH:mm` (DOM-32), seconds dropped. */
export function clockText(zone: string, at: Instant): string {
  const w = wallTimeAt(zone, at);
  return `${String(w.hour).padStart(2, '0')}:${String(w.minute).padStart(2, '0')}`;
}

/** TIME-2: whether the offset at the day's start differs from the offset at the next day's start. */
export function offsetChangesOn(zone: string, date: CalendarDate): boolean {
  const day = dayWindow(date, zone);
  return offsetAt(zone, day.start) !== offsetAt(zone, day.end);
}

/** The time chip (TIME-2): `HH:mm`, and the offset in effect only on a day whose offset changes. */
export function timeChipText(zone: string, selected: Instant): string {
  const text = clockText(zone, selected);
  return offsetChangesOn(zone, dateAt(zone, selected))
    ? `${text} ${formatUtcOffset(offsetAt(zone, selected))}`
    : text;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/**
 * The date chip (TIME-2): `<weekday> <day> <month>`, and ` <year>` when the selected date's year
 * differs from the current year in the device's zone.
 */
export function dateChipText(zone: string, selected: Instant, now: Instant): string {
  const d = dateAt(zone, selected);
  const text = `${WEEKDAYS[weekdayOf(d)] ?? ''} ${d.day} ${MONTHS[d.month - 1] ?? ''}`;
  return d.year === dateAt(zone, now).year ? text : `${text} ${String(d.year).padStart(4, '0')}`;
}
