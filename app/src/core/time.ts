import type { Interval } from './sun';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** A date of the calendar, the month from 1 to 12. */
export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** A selected day (CLOCK-3) in a time zone, with what the zone's clocks are ahead of UTC in it. */
export interface Day extends Interval {
  readonly date: CalendarDate;
  readonly zone: string;
  /** In ms, at the start of the day. */
  readonly offset: number;
  /** The moment in the day, or at its end, from which the clocks have another offset. No zone has two of them that close. */
  readonly change: { readonly at: number; readonly offset: number } | null;
}

const formats = new Map<string, Intl.DateTimeFormat>();

/** By how many ms the clocks of a zone are ahead of UTC at an instant. */
function offsetAt(instant: number, zone: string): number {
  let format = formats.get(zone);
  if (!format) {
    const numeric = { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' } as const;
    format = new Intl.DateTimeFormat('en-US', { timeZone: zone, calendar: 'gregory', hourCycle: 'h23', ...numeric });
    formats.set(zone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  const { year, month, day, hour, minute } = parts as Record<'year' | 'month' | 'day' | 'hour' | 'minute', number>;
  return Date.UTC(year, month - 1, day, hour, minute) - Math.floor(instant / MINUTE_MS) * MINUTE_MS;
}

/**
 * The first of some names that is a time zone here, and UTC when none is. A phone may know a zone that is newer than its
 * web view, and a browser says `Etc/Unknown` on a system without a zone (CLOCK-1).
 */
export function knownZone(...names: string[]): string {
  for (const name of names) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: name });
      return name;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  return 'UTC';
}

const utcOf = ({ year, month, day }: CalendarDate) => Date.UTC(year, month - 1, day);

/** The date that lies `days` after another one. */
export function addDays(date: CalendarDate, days: number): CalendarDate {
  const utc = new Date(utcOf(date) + days * DAY_MS);
  return { year: utc.getUTCFullYear(), month: utc.getUTCMonth() + 1, day: utc.getUTCDate() };
}

/**
 * The instant at which the clocks show this time, in minutes from midnight. A time that a clock change skips moves
 * forward by the gap, and one that occurs twice means its first occurrence (CLOCK-2).
 */
export function instantOf(date: CalendarDate, minutes: number, zone: string): number {
  const clock = utcOf(date) + minutes * MINUTE_MS;
  const before = offsetAt(clock - DAY_MS, zone);
  const after = offsetAt(clock + DAY_MS, zone);
  const isRight = (offset: number) => offsetAt(clock - offset, zone) === offset;
  return clock - (isRight(before) || !isRight(after) ? before : after);
}

/** The day of a date: from its 00:00 up to that of the next date (CLOCK-3). */
export function dayOf(date: CalendarDate, zone: string): Day {
  const start = instantOf(date, 0, zone);
  const end = instantOf(addDays(date, 1), 0, zone);
  const [offset, last] = [offsetAt(start, zone), offsetAt(end, zone)];
  if (offset === last) return { date, zone, start, end, offset, change: null };
  let [before, at] = [start / MINUTE_MS, end / MINUTE_MS];
  while (at - before > 1) {
    const middle = Math.floor((before + at) / 2);
    if (offsetAt(middle * MINUTE_MS, zone) === offset) before = middle;
    else at = middle;
  }
  return { date, zone, start, end, offset, change: { at: at * MINUTE_MS, offset: last } };
}

/** The day that an instant belongs to. */
export function dayAt(instant: number, zone: string): Day {
  const date = addDays({ year: 1970, month: 1, day: 1 + Math.floor((instant + offsetAt(instant, zone)) / DAY_MS) }, 0);
  const day = dayOf(date, zone);
  // Where the clocks go back from just after midnight, the evening before comes once more, and belongs to this date.
  return instant < day.end ? day : dayOf(addDays(date, 1), zone);
}

/** Whether the clocks change within the day, and not at its end, from which on they belong to the next one (INFO-4). */
export const changesOffset = ({ change, end }: Day) => change !== null && change.at < end;

/** The offset of the day's clocks at an instant from its start to its end, both included. */
export const offsetIn = ({ offset, change }: Day, instant: number) =>
  change && instant >= change.at ? change.offset : offset;

/** What the day's clocks show at an instant, in minutes from midnight. */
export const clockMinutes = (day: Day, instant: number) =>
  Math.floor(((instant + offsetIn(day, instant)) % DAY_MS) / MINUTE_MS);

/** The instants of the full hours that the day's clocks show, with the hour. A clock change skips or repeats one (INFO-5). */
export function hoursOf(day: Day): { readonly instant: number; readonly hour: number }[] {
  const hours: { instant: number; hour: number }[] = [];
  // The clocks of every zone are ahead by whole quarters of an hour, but a change can come at any minute.
  const changes = day.change ? [day.change.at] : [];
  const quarter = 15 * MINUTE_MS;
  for (let instant = Math.ceil(day.start / quarter) * quarter; instant < day.end; instant += quarter) changes.push(instant);
  for (const instant of [...new Set(changes)].sort((a, b) => a - b)) {
    const minutes = clockMinutes(day, instant);
    if (minutes % 60 === 0) hours.push({ instant, hour: minutes / 60 });
  }
  return hours;
}

/** The number of steps of a day (CLOCK-4). */
export const stepCount = ({ start, end }: Interval, stepMs: number) => Math.ceil((end - start) / stepMs);

/** The step of the day that is nearest to an instant (CLOCK-4). */
export function nearestStep(day: Interval, instant: number, stepMs: number): number {
  const step = Math.round((instant - day.start) / stepMs);
  return day.start + Math.min(stepCount(day, stepMs) - 1, Math.max(0, step)) * stepMs;
}

/** The step before or after an instant. The day ends at its first and at its last one, and a time after the last one stays. */
export function neighbourStep(day: Interval, instant: number, stepMs: number, direction: 'earlier' | 'later'): number {
  const steps = (instant - day.start) / stepMs;
  const step = direction === 'later' ? Math.floor(steps) + 1 : Math.ceil(steps) - 1;
  const neighbour = day.start + Math.min(stepCount(day, stepMs) - 1, Math.max(0, step)) * stepMs;
  return direction === 'later' ? Math.max(instant, neighbour) : neighbour;
}

const two = (value: number) => String(value).padStart(2, '0');

/** `HH:mm`, rounded to the minute, with the offset where it differs from the one at `reference` (INFO-7). */
export function timeText(day: Day, instant: number, reference?: number): string {
  const rounded = Math.round(instant / MINUTE_MS) * MINUTE_MS;
  const minutes = clockMinutes(day, rounded);
  const time = `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  const offset = offsetIn(day, rounded);
  return reference === undefined || offset === offsetIn(day, reference) ? time : `${time} ${offsetText(offset)}`;
}

/** `8 h 26 min` (INFO-9) */
export function durationText(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** `UTC`, `UTC+1`, `UTC-3:30` (INFO-4) */
export function offsetText(offset: number): string {
  if (offset === 0) return 'UTC';
  const minutes = Math.abs(offset) / MINUTE_MS;
  const rest = minutes % 60 ? `:${two(minutes % 60)}` : '';
  return `UTC${offset < 0 ? '-' : '+'}${Math.floor(minutes / 60)}${rest}`;
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/** The day of the week, 0 for Monday. */
export const weekdayOf = (date: CalendarDate) => (new Date(utcOf(date)).getUTCDay() + 6) % 7;

export const isSameDate = (a: CalendarDate, b: CalendarDate) => utcOf(a) === utcOf(b);

/** `2025-12-21` */
export const isoDate = ({ year, month, day }: CalendarDate) => `${year}-${two(month)}-${two(day)}`;

/** `Sun 21 Dec`, with the year where it isn't the current one (INFO-4). */
export function dateText(date: CalendarDate, currentYear: number): string {
  const text = `${WEEKDAYS[weekdayOf(date)]} ${date.day} ${MONTHS[date.month - 1]?.slice(0, 3)}`;
  return date.year === currentYear ? text : `${text} ${date.year}`;
}
