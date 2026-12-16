// The dates, times and zones of a case (spec/cases/README.md 2.3). Trust-critical (QA-8).
//
// This is the runner's own reading of a case's times, with the zone data of this Node (ICU). It
// uses no code of the app: an expected time must not be read with the code that it tests. A case's
// kind passes the same `zone` to the app's calculations as `ctx.calc.zoneRules(zone)`.

import { MalformedCase } from './case-file.ts';

const HOUR = 3_600_000;
const MINUTE = 60_000;

const formats = new Map<string, Intl.DateTimeFormat>();

function formatOf(zone: string): Intl.DateTimeFormat {
  let f = formats.get(zone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        calendar: 'iso8601',
        numberingSystem: 'latn',
        hourCycle: 'h23',
        era: 'short',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      throw new MalformedCase(`${JSON.stringify(zone)} is no IANA time zone that this Node knows`);
    }
    formats.set(zone, f);
  }
  return f;
}

/**
 * The zone's wall-clock time at an instant, as the milliseconds that the same reading would be
 * in UTC. So `wall(t) - t` is the zone's offset at t.
 */
function wall(t: number, zone: string): number {
  const whole = Math.floor(t / 1000) * 1000;
  const part: Record<string, number> = {};
  let bc = false;
  for (const p of formatOf(zone).formatToParts(whole)) {
    if (p.type === 'era') bc = p.value.startsWith('B');
    else if (p.type !== 'literal') part[p.type] = Number(p.value);
  }
  const year = bc ? 1 - part.year! : part.year!;
  const utc = new Date(0);
  utc.setUTCFullYear(year, part.month! - 1, part.day!);
  utc.setUTCHours(part.hour!, part.minute!, part.second!, 0);
  return utc.getTime() + (t - whole);
}

/** The zone's offset from UTC at an instant, in milliseconds, east positive. */
export function offsetAt(t: number, zone: string): number {
  return wall(t, zone) - t;
}

/** `YYYY-MM-DD` as the milliseconds of that date's 00:00 in UTC. Throws MalformedCase. */
function dateUtc(date: string): number {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(date);
  if (!m) throw new MalformedCase(`${JSON.stringify(date)} is no date YYYY-MM-DD`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const utc = new Date(0);
  utc.setUTCFullYear(y, mo - 1, d);
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== mo - 1 || utc.getUTCDate() !== d)
    throw new MalformedCase(`${JSON.stringify(date)} is no date of the calendar`);
  return utc.getTime();
}

/**
 * Every instant at which the zone's clock shows the wall-clock reading `w` (given as UTC
 * milliseconds), earliest first: none where a clock change skips it, two where one repeats it.
 */
function occurrences(w: number, zone: string): number[] {
  // The offsets in effect around the reading. A zone's offset is within 16 h of UTC, and two
  // clock changes of a zone are never within a day of each other.
  const offsets = new Set<number>();
  for (const probe of [w - 16 * HOUR, w + 16 * HOUR]) offsets.add(offsetAt(probe, zone));
  for (const o of [...offsets]) offsets.add(offsetAt(w - o, zone));
  const out = new Set<number>();
  for (const o of offsets) if (wall(w - o, zone) === w) out.add(w - o);
  return [...out].sort((a, b) => a - b);
}

/** The first instant at or after which the zone's clock shows `w` or later: for a reading that a clock change skips. */
function firstAfterGap(w: number, zone: string): number {
  let lo = w - 16 * HOUR;
  let hi = w + 16 * HOUR;
  // wall() grows with t except where the clock goes back; around a skipped reading it only jumps forward.
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (wall(mid, zone) < w) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * The start of the selected day (CLOCK-3): 00:00 of the date in the zone; "where a clock change
 * skips 00:00, the day starts at the first instant after the gap"; a 00:00 that occurs twice
 * means its first occurrence (CLOCK-2).
 */
export function dayStart(date: string, zone: string): number {
  const w = dateUtc(date);
  const at = occurrences(w, zone);
  return at.length > 0 ? at[0]! : firstAfterGap(w, zone);
}

/** The end of the selected day (CLOCK-3): the start of the next date's day. */
export function dayEnd(date: string, zone: string): number {
  const next = new Date(dateUtc(date));
  next.setUTCDate(next.getUTCDate() + 1);
  return dayStart(next.toISOString().slice(0, 10), zone);
}

/** `UTC`, `UTC+1`, `UTC+5:30`, `UTC-3` (INFO-4) as milliseconds, east positive; null when it is no offset. */
function parseOffset(text: string): number | null {
  const m = /^UTC(?:([+\-−])([0-9]{1,2})(?::([0-5][0-9]))?)?$/.exec(text);
  if (!m) return null;
  if (m[1] === undefined) return 0;
  const size = Number(m[2]) * HOUR + Number(m[3] ?? 0) * MINUTE;
  return m[1] === '+' ? size : -size;
}

/**
 * The instant of a time of a case (README 2.3): `HH:MM` or `HH:MM:SS` on `date` in `zone`,
 * optionally followed by a space and the UTC offset in effect; `24:00` is the end of the
 * selected day. Throws MalformedCase for a time that does not exist in the zone on that date,
 * an offset that the zone does not have at that time, and a time without offset that occurs
 * twice.
 */
export function caseInstant(date: string, time: string, zone: string): number {
  const m = /^([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?(?: (\S+))?$/.exec(time);
  const offset = m?.[4] === undefined ? undefined : parseOffset(m[4]);
  if (!m || offset === null)
    throw new MalformedCase(`${JSON.stringify(time)} is no time HH:MM or HH:MM:SS with an optional offset like UTC+1`);
  const [h, min, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  const what = `the time ${JSON.stringify(time)} on ${date} in ${zone}`;
  if (h === 24 && min === 0 && s === 0) {
    const end = dayEnd(date, zone);
    // The offset in effect as the day ends, or as the next begins.
    if (offset !== undefined && offset !== offsetAt(end - 1, zone) && offset !== offsetAt(end, zone))
      throw new MalformedCase(`${what}: the zone does not have this offset at the end of the day`);
    return end;
  }
  if (h > 23 || min > 59 || s > 59) throw new MalformedCase(`${JSON.stringify(time)} is no time of a 24-hour clock`);
  const w = dateUtc(date) + h * HOUR + min * MINUTE + s * 1000;
  const at = occurrences(w, zone);
  if (offset !== undefined) {
    const t = w - offset;
    if (!at.includes(t)) {
      throw new MalformedCase(
        at.length === 0
          ? `${what} does not exist: a clock change skips it`
          : `${what}: the zone does not have this offset at that time`,
      );
    }
    return t;
  }
  if (at.length === 0) throw new MalformedCase(`${what} does not exist: a clock change skips it`);
  if (at.length > 1) throw new MalformedCase(`${what} occurs twice and names no offset`);
  return at[0]!;
}

const two = (n: number): string => String(n).padStart(2, '0');

/** An offset as INFO-4 writes it: `UTC`, `UTC+1`, `UTC+5:30`, `UTC-3`. */
export function showOffset(ms: number): string {
  if (ms === 0) return 'UTC';
  const minutes = Math.round(Math.abs(ms) / MINUTE);
  const rest = minutes % 60;
  return `UTC${ms < 0 ? '-' : '+'}${Math.floor(minutes / 60)}${rest === 0 ? '' : `:${two(rest)}`}`;
}

/**
 * An instant as a person reads it in the zone, for a failed value (DX-5):
 * `2025-12-21 10:16:03 UTC+1`, with milliseconds where it has any.
 */
export function showInstant(t: number, zone: string): string {
  if (!Number.isFinite(t)) return String(t);
  const offset = offsetAt(t, zone);
  const w = new Date(t + offset);
  const ms = ((t % 1000) + 1000) % 1000;
  const date = `${String(w.getUTCFullYear()).padStart(4, '0')}-${two(w.getUTCMonth() + 1)}-${two(w.getUTCDate())}`;
  const clock = `${two(w.getUTCHours())}:${two(w.getUTCMinutes())}:${two(w.getUTCSeconds())}`;
  return `${date} ${clock}${ms === 0 ? '' : `.${String(Math.floor(ms)).padStart(3, '0')}`} ${showOffset(offset)}`;
}
