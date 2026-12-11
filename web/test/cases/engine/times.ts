/**
 * Dates, times and zones of a case (spec/cases/README.md 2.3).
 *
 * An instant is a number: milliseconds since 1970-01-01T00:00:00Z. Everything here uses only
 * `Intl.DateTimeFormat` with an explicit zone and `Date.UTC`, never the local-time methods of
 * `Date`, so the result does not depend on the zone of the machine that runs the tests.
 */

/** A case that breaks the case format: it fails (README 2.3, 2.8). */
export class MalformedCaseError extends Error {
  override name = 'MalformedCaseError';
}

export type Instant = number;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

// --- zones ------------------------------------------------------------------------------------

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (f === undefined) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(zone, f);
  }
  return f;
}

/**
 * Checks that `zone` is an IANA time zone id that this machine's Intl knows. Intl also accepts
 * offsets such as "+01:00" as zones; those are not IANA ids and are refused.
 */
export function checkZone(zone: string): void {
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(zone)) {
    throw new MalformedCaseError(`zone "${zone}" is not an IANA time zone id`);
  }
  try {
    formatterFor(zone);
  } catch {
    throw new MalformedCaseError(`zone "${zone}" is not a time zone that Intl knows`);
  }
}

/** Milliseconds since the epoch of a wall-clock reading taken as if it were UTC. */
function utcMs(year: number, month: number, day: number, h = 0, m = 0, s = 0): number {
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day); // setUTCFullYear keeps years 0-99 as written
  d.setUTCHours(h, m, s, 0);
  return d.getTime();
}

/** The zone's UTC offset at an instant, in milliseconds (whole seconds). */
export function offsetAt(zone: string, instant: Instant): number {
  const whole = Math.floor(instant / SECOND) * SECOND;
  const parts: Record<string, number> = {};
  for (const p of formatterFor(zone).formatToParts(whole)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  const wall = utcMs(
    parts['year'] ?? NaN,
    parts['month'] ?? NaN,
    parts['day'] ?? NaN,
    parts['hour'] ?? NaN,
    parts['minute'] ?? NaN,
    parts['second'] ?? NaN,
  );
  return wall - whole;
}

/**
 * The offsets in effect around the wall-clock reading `wall` (as if UTC): the zone sampled every
 * 30 min across the whole range in which an instant with that reading can lie (offsets run from
 * -12 h to +14 h). No zone keeps an offset for less than 30 min, so no offset is missed.
 */
function offsetsAround(zone: string, wall: number): Set<number> {
  const offsets = new Set<number>();
  for (let t = wall - 15 * HOUR; t <= wall + 15 * HOUR; t += 30 * MINUTE) {
    offsets.add(offsetAt(zone, t));
  }
  return offsets;
}

/**
 * Every instant at which the zone's clock shows the wall-clock reading `wall` (as if UTC):
 * none in a spring-forward gap, two in a fall-back overlap, else one. Earliest first.
 */
function instantsForWall(zone: string, wall: number): Instant[] {
  const found = new Set<Instant>();
  for (const o of offsetsAround(zone, wall)) {
    if (offsetAt(zone, wall - o) === o) found.add(wall - o);
  }
  return [...found].sort((a, b) => a - b);
}

/** DOM-18: an offset in whole minutes, rounded half away from zero (for zones with seconds). */
function offsetMinutes(offsetMs: number): number {
  const minutes = offsetMs / MINUTE;
  return Math.sign(minutes) * Math.round(Math.abs(minutes));
}

/** An offset written as DOM-18 writes it: `UTC`, `UTC+1`, `UTC-3:30`. */
export function formatOffset(offsetMs: number): string {
  const total = offsetMinutes(offsetMs);
  if (total === 0) return 'UTC';
  const abs = Math.abs(total);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${total < 0 ? '-' : '+'}${h}${m === 0 ? '' : `:${String(m).padStart(2, '0')}`}`;
}

// --- dates ------------------------------------------------------------------------------------

export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** Parses `YYYY-MM-DD`, a real calendar date. */
export function parseDate(text: string): CalendarDate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m === null) throw new MalformedCaseError(`date "${text}" is not YYYY-MM-DD`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(utcMs(year, month, day));
  if (
    month < 1 ||
    month > 12 ||
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new MalformedCaseError(`date "${text}" does not exist`);
  }
  return { year, month, day };
}

function nextDate(d: CalendarDate): CalendarDate {
  const t = new Date(utcMs(d.year, d.month, d.day) + 24 * HOUR);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

/**
 * The instant of a midnight as DOM-17 resolves it with DOM-16: a skipped 00:00 moves forward by
 * the length of the gap (to the instant the clocks jump), a repeated one is its first occurrence.
 */
function resolvedMidnight(zone: string, d: CalendarDate): Instant {
  const wall = utcMs(d.year, d.month, d.day);
  const found = instantsForWall(zone, wall);
  if (found.length > 0) return found[0] as Instant;
  // In a gap: read the wall time with the offset before the jump, the smaller one.
  return wall - Math.min(...offsetsAround(zone, wall));
}

/** The selected day of DOM-17: from 00:00 of `date` up to, not including, the next 00:00. */
export function dayWindow(date: string, zone: string): { start: Instant; end: Instant } {
  checkZone(zone);
  const d = parseDate(date);
  return { start: resolvedMidnight(zone, d), end: resolvedMidnight(zone, nextDate(d)) };
}

// --- times ------------------------------------------------------------------------------------

/** `HH:MM` or `HH:MM:SS`, then optionally a space and an offset as DOM-18 writes it. */
const TIME = /^(\d{2}):(\d{2})(?::(\d{2}))?(?: UTC(?:([+-])(\d{1,2})(?::(\d{2}))?)?)?$/;

/**
 * Parses a time of a case (README 2.3) on `date` in `zone` into an instant.
 *
 * - With an offset: the instant at which the zone's clock shows that time at that offset; the
 *   zone must have that offset then.
 * - Without one: the time must occur exactly once on that date.
 * - `24:00` is the end of the selected day, the next midnight of DOM-17 (resolved as DOM-16
 *   says where the zone skips or repeats it); with an offset it is read like any other time.
 *
 * Anything else makes the case malformed: MalformedCaseError.
 */
export function parseCaseTime(text: string, date: string, zone: string): Instant {
  checkZone(zone);
  const d = parseDate(date);
  const m = TIME.exec(text);
  if (m === null) throw new MalformedCaseError(`time "${text}" is not HH:MM[:SS] [UTC±H[:MM]]`);
  const [h, min, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? '0')];
  const endOfDay = h === 24 && min === 0 && s === 0;
  if ((h > 23 && !endOfDay) || min > 59 || s > 59) {
    throw new MalformedCaseError(`time "${text}" is not a time of the 24-hour clock`);
  }
  const day = endOfDay ? nextDate(d) : d;
  const wall = utcMs(day.year, day.month, day.day, endOfDay ? 0 : h, min, s);
  const found = instantsForWall(zone, wall);

  if (!text.includes(' UTC')) {
    if (endOfDay) return resolvedMidnight(zone, day);
    if (found.length === 0) {
      throw new MalformedCaseError(`time "${text}" does not exist on ${date} in ${zone}`);
    }
    if (found.length > 1) {
      throw new MalformedCaseError(
        `time "${text}" occurs twice on ${date} in ${zone}; it needs its offset ` +
          found.map((t) => formatOffset(offsetAt(zone, t))).join(' or '),
      );
    }
    return found[0] as Instant;
  }

  // The offset: `UTC` alone is zero; otherwise hours without a leading zero, minutes as two
  // digits, and never zero (DOM-18 writes zero as `UTC`).
  let written = 0;
  if (m[4] !== undefined) {
    const hours = m[5] ?? '';
    const minutes = m[6];
    written = (Number(hours) * 60 + Number(minutes ?? '0')) * (m[4] === '-' ? -1 : 1);
    if ((hours.length > 1 && hours.startsWith('0')) || Number(minutes ?? '0') > 59 || written === 0) {
      throw new MalformedCaseError(`offset in "${text}" is not written as DOM-18 writes offsets`);
    }
  }
  const match = found.filter((t) => offsetMinutes(offsetAt(zone, t)) === written);
  if (match.length !== 1) {
    const had = found.map((t) => formatOffset(offsetAt(zone, t)));
    throw new MalformedCaseError(
      found.length === 0
        ? `time "${text}" does not exist on ${date} in ${zone}`
        : `time "${text}": ${zone} does not have that offset then (it has ${had.join(' or ')})`,
    );
  }
  return match[0] as Instant;
}

/** DOM-33 "nearest minute": 30 s and more round up, on the wall clock of the zone. */
export function roundToNearestMinute(zone: string, instant: Instant): Instant {
  const wall = instant + offsetAt(zone, instant);
  const into = ((wall % MINUTE) + MINUTE) % MINUTE;
  return into >= 30 * SECOND ? instant - into + MINUTE : instant - into;
}

/** An instant as `YYYY-MM-DD HH:MM:SS UTC±H` in the zone, for reports and messages. */
export function formatInstant(zone: string, instant: Instant): string {
  if (!Number.isFinite(instant)) return String(instant);
  const offset = offsetAt(zone, instant);
  const wall = new Date(Math.floor(instant / SECOND) * SECOND + offset).toISOString();
  return `${wall.slice(0, 10)} ${wall.slice(11, 19)} ${formatOffset(offset)}`;
}
