// Time zones, wall clocks, the selected day and its steps (DOM-15 to DOM-19), through
// Intl.DateTimeFormat only. Pure: the zone is always a parameter (the device's zone is read by
// platform/zone.ts).

const MIN = 60_000;
const DAY = 86_400_000;

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(zone: string): Intl.DateTimeFormat {
  let f = fmtCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
    fmtCache.set(zone, f);
  }
  return f;
}

/** A wall-clock reading: calendar date and time of day in a zone. */
export interface Wall {
  year: number;
  month: number; // 1–12
  day: number; // 1–31
  hour: number; // 0–23
  minute: number;
  second: number;
  weekday: number; // 0 = Monday … 6 = Sunday
}

const WEEKDAYS: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** The zone's wall clock at an instant (whole seconds; milliseconds are dropped). */
export function wallOf(instant: number, zone: string): Wall {
  const parts = fmt(zone).formatToParts(new Date(instant));
  const w: Wall = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0, weekday: 0 };
  for (const p of parts) {
    switch (p.type) {
      case 'year': w.year = +p.value; break;
      case 'month': w.month = +p.value; break;
      case 'day': w.day = +p.value; break;
      case 'hour': w.hour = +p.value; break;
      case 'minute': w.minute = +p.value; break;
      case 'second': w.second = +p.value; break;
      case 'weekday': w.weekday = WEEKDAYS[p.value]; break;
    }
  }
  return w;
}

/**
 * The zone's UTC offset at an instant, in seconds (positive east of Greenwich): exact, also for
 * the offsets with seconds that some zones had before 1972 (e.g. Africa/Monrovia, −0:44:30).
 */
export function offsetSeconds(instant: number, zone: string): number {
  const whole = Math.floor(instant / 1000) * 1000;
  const w = wallOf(whole, zone);
  const naive = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((naive - whole) / 1000);
}

/** The zone's UTC offset at an instant, to the nearest minute, for texts (DOM-18). */
export function offsetMinutes(instant: number, zone: string): number {
  return Math.round(offsetSeconds(instant, zone) / 60);
}

/** A calendar date. */
export interface CalendarDate {
  year: number;
  month: number; // 1–12
  day: number;
}

/** Parses `YYYY-MM-DD`. */
export function parseDate(text: string): CalendarDate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) throw new Error(`bad date ${text}`);
  return { year: +m[1], month: +m[2], day: +m[3] };
}

/** The date after a date. */
export function nextDate(d: CalendarDate): CalendarDate {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day) + DAY);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

/** The wall-clock date of an instant in a zone. */
export function dateOf(instant: number, zone: string): CalendarDate {
  const w = wallOf(instant, zone);
  return { year: w.year, month: w.month, day: w.day };
}

/**
 * The instant at which the zone's clock shows a wall-clock time on a date (DOM-16): a time that
 * the zone skips (spring-forward gap) moves forward by the length of the gap; one that occurs
 * twice (fall-back) means its first occurrence.
 */
export function instantOfWall(d: CalendarDate, hour: number, minute: number, second = 0, zone: string): number {
  const naive = Date.UTC(d.year, d.month - 1, d.day, hour, minute, second);
  const before = offsetSeconds(naive - DAY, zone);
  const after = offsetSeconds(naive + DAY, zone);
  const candidates: number[] = [];
  for (const o of before === after ? [before] : [before, after]) {
    const instant = naive - o * 1000;
    if (offsetSeconds(instant, zone) === o) candidates.push(instant);
  }
  if (candidates.length) return Math.min(...candidates);
  // A time in a gap: read with the offset before the gap, it lies after the transition, where the
  // clock shows the wall time moved forward by the length of the gap.
  return naive - before * 1000;
}

/** The selected day of a date (DOM-17): [00:00 of the date, 00:00 of the next date) on the real timeline. */
export interface Day {
  start: number;
  end: number;
}

export function dayOf(d: CalendarDate, zone: string): Day {
  return { start: instantOfWall(d, 0, 0, 0, zone), end: instantOfWall(nextDate(d), 0, 0, 0, zone) };
}

/** The selected day that contains an instant. */
export function dayContaining(instant: number, zone: string): Day {
  return dayOf(dateOf(instant, zone), zone);
}

/** The step sizes of DOM-19, in minutes. */
export const STEP_SIZES = [5, 10, 15, 20, 30] as const;

/** Number of steps of a day (DOM-19): every whole k ≥ 0 with k · s below the day's length. */
export function stepCount(day: Day, stepMinutes: number): number {
  return Math.ceil((day.end - day.start) / (stepMinutes * MIN));
}

/** The instants of the steps of a day (DOM-19). */
export function steps(day: Day, stepMinutes: number): number[] {
  const n = stepCount(day, stepMinutes);
  const out = new Array<number>(n);
  for (let k = 0; k < n; k++) out[k] = day.start + k * stepMinutes * MIN;
  return out;
}

/**
 * Rounds an instant to a step of its day (DOM-19, TIME-13): to the nearest step by real time since
 * the day's start, a time exactly halfway to the later step, a time after the last step to the last
 * step (and one before the day's start to the first).
 */
export function roundToStep(instant: number, day: Day, stepMinutes: number): number {
  const s = stepMinutes * MIN;
  const last = stepCount(day, stepMinutes) - 1;
  const k = Math.min(last, Math.max(0, Math.floor((instant - day.start) / s + 0.5)));
  return day.start + k * s;
}

/** A UTC offset as text (DOM-18): `UTC`, `UTC+H`, `UTC-H`, `UTC+H:MM`, `UTC-H:MM`. */
export function offsetText(minutes: number): string {
  if (minutes === 0) return 'UTC';
  const a = Math.abs(minutes);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return `UTC${minutes < 0 ? '-' : '+'}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`;
}

/** Whether the zone's UTC offset at the day's start differs from the one at the next day's start (TIME-2). */
export function offsetChangesOn(day: Day, zone: string): boolean {
  return offsetMinutes(day.start, zone) !== offsetMinutes(day.end, zone);
}
