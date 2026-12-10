/**
 * Wall-clock time in an explicit IANA zone (DOM-15, DOM-16), by `Intl.DateTimeFormat` with the
 * zone given. Nothing here reads the process's or the browser's own zone: the device's zone is
 * a parameter, read once at launch by the platform port.
 */
import { DAY_MS, HOUR_MS, SECOND_MS, type Instant } from './instant';

/** A reading of a zone's wall clock. Months and days count from 1. */
export interface WallTime {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly millisecond: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (f === undefined) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      era: 'short', // so that a year before 1 CE is not read as a positive year
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(zone, f);
  }
  return f;
}

/** Whether `zone` is a time zone that this platform's Intl knows. */
export function isTimeZone(zone: string): boolean {
  try {
    formatterFor(zone);
    return true;
  } catch {
    return false;
  }
}

/** The zone's wall clock at an instant. Throws a RangeError for an unknown zone. */
export function wallTimeAt(zone: string, at: Instant): WallTime {
  const whole = Math.floor(at / SECOND_MS) * SECOND_MS;
  let year = NaN;
  let month = NaN;
  let day = NaN;
  let hour = NaN;
  let minute = NaN;
  let second = NaN;
  let bc = false;
  for (const p of formatterFor(zone).formatToParts(whole)) {
    switch (p.type) {
      case 'year':
        year = Number(p.value);
        break;
      case 'month':
        month = Number(p.value);
        break;
      case 'day':
        day = Number(p.value);
        break;
      case 'hour':
        hour = Number(p.value);
        break;
      case 'minute':
        minute = Number(p.value);
        break;
      case 'second':
        second = Number(p.value);
        break;
      case 'era':
        bc = p.value.startsWith('B');
        break;
      default:
        break;
    }
  }
  return { year: bc ? 1 - year : year, month, day, hour, minute, second, millisecond: at - whole };
}

/** A wall-clock reading as milliseconds since the epoch, as if the reading were UTC. */
export function wallMs(w: WallTime): number {
  const d = new Date(0);
  d.setUTCFullYear(w.year, w.month - 1, w.day); // keeps years 0–99 as written
  d.setUTCHours(w.hour, w.minute, w.second, 0);
  return d.getTime() + w.millisecond; // added, not set: Date would truncate a fraction
}

/** The wall-clock reading of milliseconds-as-if-UTC. */
export function wallFromMs(ms: number): WallTime {
  const d = new Date(ms);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    millisecond: d.getUTCMilliseconds(),
  };
}

/** The zone's UTC offset at an instant, in ms (wall clock − UTC): whole seconds, which may not be whole minutes (DOM-18). */
export function offsetAt(zone: string, at: Instant): number {
  const whole = Math.floor(at / SECOND_MS) * SECOND_MS;
  return wallMs(wallTimeAt(zone, whole)) - whole;
}

/**
 * The offsets the zone has around a wall-clock reading. Every instant that shows the reading lies
 * within 14 h of it, so samples a day apart, with three in between, bracket every transition that
 * can matter; zones change offset at most once in a few weeks.
 */
function offsetsAround(zone: string, wall: number): number[] {
  const found: number[] = [];
  for (const d of [-DAY_MS, -12 * HOUR_MS, 0, 12 * HOUR_MS, DAY_MS]) {
    const o = offsetAt(zone, wall + d);
    if (!found.includes(o)) found.push(o);
  }
  return found;
}

/**
 * Every instant at which the zone's clock shows `wall`: none in a spring-forward gap, two in a
 * fall-back overlap, else one. Earliest first.
 */
export function instantsAt(zone: string, wall: WallTime): Instant[] {
  const w = wallMs(wall);
  const found: Instant[] = [];
  for (const o of offsetsAround(zone, w)) {
    const t = w - o;
    if (offsetAt(zone, t) === o && !found.includes(t)) found.push(t);
  }
  return found.sort((a, b) => a - b);
}

/**
 * The instant of a wall-clock reading as DOM-16 resolves it: a time the zone skips moves forward
 * by the length of the gap, a time that occurs twice is its first occurrence.
 */
export function resolveWallTime(zone: string, wall: WallTime): Instant {
  const w = wallMs(wall);
  const found = instantsAt(zone, wall);
  if (found.length > 0) return found[0] as Instant;
  // In a gap: read the reading with the offset before the jump. The instant `w − largest offset`
  // lies before the jump, so its offset is that one.
  const before = offsetAt(zone, w - Math.max(...offsetsAround(zone, w)));
  return w - before;
}
