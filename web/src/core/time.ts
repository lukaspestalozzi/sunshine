// Zone rules, the selected day, steps and wall-clock formats (CLOCK-1 to CLOCK-4, INFO-4, INFO-9;
// D4.1). This is the only module of core/ that uses Intl, and only in `zoneRules`: every other
// function takes the zone's rules as an argument and reads no clock and no device zone.
//
// A wall-clock reading is handled as "wall milliseconds": the instant at which a UTC clock would
// show the same reading. So wall = t + offset(t).

import type { Instant, LocalDate, LocalTime } from './types.ts';

export interface ZoneRules {
  readonly id: string;
  /** minutes east of UTC at t */
  offsetAt(t: Instant): number;
}

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** A Date for wall milliseconds or an instant: a conversion, never the current time. */
const utc = (ms: number): Date => new Date(ms);

/** The wall milliseconds of a date and time, read as UTC. */
function wallOf(y: number, m: number, d: number, h = 0, min = 0, s = 0): number {
  const date = utc(0);
  date.setUTCFullYear(y, m - 1, d);
  date.setUTCHours(h, min, s, 0);
  return date.getTime();
}

// --- the zone's rules from Intl --------------------------------------------------------------------

/** The zone's offset in milliseconds at an instant, read from Intl at the instant's whole second. */
function intlOffset(format: Intl.DateTimeFormat, t: number): number {
  const whole = Math.floor(t / SECOND_MS) * SECOND_MS;
  const part: Record<string, number> = {};
  let beforeChrist = false;
  for (const p of format.formatToParts(whole)) {
    if (p.type === 'era') beforeChrist = p.value.startsWith('B');
    else if (p.type !== 'literal') part[p.type] = Number(p.value);
  }
  const year = beforeChrist ? 1 - (part.year ?? 0) : (part.year ?? 0);
  const hour = (part.hour ?? 0) % 24;
  return wallOf(year, part.month ?? 1, part.day ?? 1, hour, part.minute ?? 0, part.second ?? 0) - whole;
}

/** One UTC day of a zone: its offset at the start, and where it changes within the day, if it does. */
interface DayRule {
  readonly before: number;
  readonly change: number;
  readonly after: number;
}

const zones = new Map<string, ZoneRules>();

/**
 * The rules of an IANA time zone (CLOCK-1), from Intl with an explicit `timeZone`: the offset is
 * read at the start and the end of each UTC day that is asked for; where they differ, the change is
 * found by bisection to the second. Both are cached. A zone changes its offset at most once within
 * a day. Throws a RangeError for an id that this engine does not know.
 */
export function zoneRules(id: string): ZoneRules {
  const known = zones.get(id);
  if (known) return known;
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: id,
    calendar: 'iso8601',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    era: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const days = new Map<number, DayRule>();
  const dayRule = (day: number): DayRule => {
    let rule = days.get(day);
    if (rule) return rule;
    const start = day * DAY_MS;
    const end = start + DAY_MS;
    const before = intlOffset(format, start);
    const after = intlOffset(format, end);
    let change = end;
    if (before !== after) {
      // the first whole second in (start, end] that has the later offset
      let lo = start / SECOND_MS;
      let hi = end / SECOND_MS;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (intlOffset(format, mid * SECOND_MS) === before) lo = mid;
        else hi = mid;
      }
      change = hi * SECOND_MS;
    }
    rule = { before, change, after };
    days.set(day, rule);
    return rule;
  };
  const rules: ZoneRules = {
    id,
    offsetAt(t: Instant): number {
      const rule = dayRule(Math.floor(t / DAY_MS));
      return (t < rule.change ? rule.before : rule.after) / MINUTE_MS;
    },
  };
  zones.set(id, rules);
  return rules;
}

// --- instants and wall-clock time ------------------------------------------------------------------

const offsetMs = (t: Instant, z: ZoneRules): number => z.offsetAt(t) * MINUTE_MS;

/** The wall-clock date and time of an instant in a zone, to the second (the milliseconds are dropped). */
export function toLocal(t: Instant, z: ZoneRules): LocalTime {
  const date = utc(t + offsetMs(t, z));
  return {
    y: date.getUTCFullYear(),
    m: date.getUTCMonth() + 1,
    d: date.getUTCDate(),
    h: date.getUTCHours(),
    min: date.getUTCMinutes(),
    s: date.getUTCSeconds(),
  };
}

/**
 * Every instant at which the zone's clock shows the wall milliseconds `w`, earliest first: none
 * where a clock change skips the reading, two where one repeats it. Also the offset in effect
 * before a change near `w`, for a skipped reading.
 */
function occurrences(w: number, z: ZoneRules): { at: number[]; earlier: number } {
  // The instants that read `w` lie within a day of it; a zone changes its offset at most once there.
  const earlier = offsetMs(w - DAY_MS, z);
  const offsets = new Set([earlier, offsetMs(w + DAY_MS, z)]);
  for (const o of [...offsets]) offsets.add(offsetMs(w - o, z));
  const at = new Set<number>();
  for (const o of offsets) if (w - o + offsetMs(w - o, z) === w) at.add(w - o);
  return { at: [...at].sort((a, b) => a - b), earlier };
}

/** The first instant after `from` whose offset differs from the offset at `from`; `to` if none does before it. */
function nextChange(from: number, to: number, z: ZoneRules): number {
  const first = z.offsetAt(from);
  if (z.offsetAt(to) === first) return to;
  let lo = from;
  let hi = to;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (z.offsetAt(mid) === first) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** CLOCK-2: a skipped wall-clock time moves forward by the gap; a repeated one is its first occurrence. */
export function fromLocal(l: LocalTime, z: ZoneRules): Instant {
  const w = wallOf(l.y, l.m, l.d, l.h, l.min, l.s);
  const { at, earlier } = occurrences(w, z);
  // Skipped: read with the offset before the gap, the instant lies as far after the gap's end as
  // the reading lies after its start.
  return at[0] ?? w - earlier;
}

/**
 * CLOCK-3: the selected day, from 00:00 of the date to 00:00 of the next date on the real timeline
 * (`end` excluded). A 00:00 that a clock change skips starts the day at the first instant after the
 * gap; a 00:00 that occurs twice is its first occurrence.
 */
export function dayWindow(date: LocalDate, z: ZoneRules): { start: Instant; end: Instant } {
  return { start: dayStart(date, z), end: dayStart(addDays(date, 1), z) };
}

function dayStart(date: LocalDate, z: ZoneRules): Instant {
  const w = wallOf(date.y, date.m, date.d);
  const { at, earlier } = occurrences(w, z);
  if (at[0] !== undefined) return at[0];
  // Skipped: the gap's end. Read with the earlier offset, 00:00 lies within the gap or after it.
  return nextChange(w - earlier - DAY_MS, w - earlier, z);
}

/** CLOCK-4: the day's start plus k · s, for every k · s shorter than the day (s in minutes). */
export function daySteps(date: LocalDate, z: ZoneRules, stepMin: number): Instant[] {
  const { start, end } = dayWindow(date, z);
  const step = stepMin * MINUTE_MS;
  const steps: Instant[] = [];
  for (let t = start; t < end; t += step) steps.push(t);
  return steps;
}

/**
 * CLOCK-4: the index of the step nearest to t by real time; an exact half goes to the later step, a
 * time after the last step to the last step, and a time before the first step to the first. -1
 * for a day without steps.
 */
export function nearestStep(t: Instant, steps: readonly Instant[], stepMin: number): number {
  const first = steps[0];
  if (first === undefined) return -1;
  const k = Math.floor((t - first) / (stepMin * MINUTE_MS) + 0.5);
  return Math.min(Math.max(k, 0), steps.length - 1);
}

/** The date n days later (earlier for a negative n), by the calendar. */
export function addDays(date: LocalDate, n: number): LocalDate {
  const d = utc(wallOf(date.y, date.m, date.d) + n * DAY_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

// --- formats -------------------------------------------------------------------------------------

const two = (n: number): string => String(n).padStart(2, '0');

/**
 * `HH:mm` (24-hour) of an instant in the zone, rounded to the nearest minute (SPEC 0.2: "Times
 * shown to the minute are rounded to the nearest minute"); with `seconds`, `HH:mm:ss`, rounded to
 * the nearest second. A half goes up.
 */
export function formatClock(t: Instant, z: ZoneRules, opts?: { seconds?: boolean }): string {
  const unit = opts?.seconds ? SECOND_MS : MINUTE_MS;
  const l = toLocal(Math.floor(t / unit + 0.5) * unit, z);
  return opts?.seconds ? `${two(l.h)}:${two(l.min)}:${two(l.s)}` : `${two(l.h)}:${two(l.min)}`;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** INFO-4: `Sunday 21 Dec`, with `year`: `Sunday 21 Dec 2025`. */
export function formatDate(d: LocalDate, opts: { year: boolean }): string {
  const weekday = WEEKDAYS[utc(wallOf(d.y, d.m, d.d)).getUTCDay()];
  const text = `${weekday} ${d.d} ${MONTHS[d.m - 1]}`;
  return opts.year ? `${text} ${d.y}` : text;
}

/** INFO-4: the zone's UTC offset at t: `UTC`, `UTC+1`, `UTC+5:30`, `UTC-5` (SPEC 0.2: `-` as the minus sign). */
export function formatOffset(t: Instant, z: ZoneRules): string {
  const minutes = Math.round(z.offsetAt(t));
  if (minutes === 0) return 'UTC';
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const rest = abs % 60;
  return `UTC${minutes < 0 ? '-' : '+'}${hours}${rest === 0 ? '' : `:${two(rest)}`}`;
}

/** INFO-9: a duration as `<h> h <m> min`, rounded to the nearest minute: `8 h 12 min`, `24 h 0 min`. */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / MINUTE_MS + 0.5);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
