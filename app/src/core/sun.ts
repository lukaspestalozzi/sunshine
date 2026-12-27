import type { Position } from './map';

const RADIANS = Math.PI / 180;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** The sun's centre in degrees: the azimuth from north, clockwise, and the geometric elevation (SKY-1). */
export interface SunPosition {
  readonly azimuth: number;
  readonly elevation: number;
}

/** Where the sun stands at an instant: NOAA's solar position algorithm (SKY-1). */
export function sunAt(instant: number, { lat, lon }: Position): SunPosition {
  const { declination, equationOfTime } = sunOf(instant);
  const minutes = (instant / MINUTE_MS) % 1440;
  const hourAngle = ((minutes + equationOfTime) / 4 + lon - 180) * RADIANS;
  const phi = lat * RADIANS;
  const sine =
    Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle);
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi),
  );
  // At a pole the sine may come out a hair above 1.
  return { azimuth: (fromSouth / RADIANS + 540) % 360, elevation: Math.asin(Math.min(1, Math.max(-1, sine))) / RADIANS };
}

/** The sun's declination in radians, and by how many minutes the sun is ahead of the mean sun. */
function sunOf(instant: number): { declination: number; equationOfTime: number } {
  const centuries = (instant / DAY_MS + 2_440_587.5 - 2_451_545) / 36_525;
  const t = centuries;
  const meanLongitude = ((280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360) * RADIANS;
  const anomaly = (357.52911 + t * (35_999.05029 - 0.0001537 * t)) * RADIANS;
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre =
    Math.sin(anomaly) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * anomaly) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * anomaly) * 0.000289;
  const node = (125.04 - 1934.136 * t) * RADIANS;
  const longitude = meanLongitude + (centre - 0.00569 - 0.00478 * Math.sin(node)) * RADIANS;
  const meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = (meanObliquity + 0.00256 * Math.cos(node)) * RADIANS;
  const y = Math.tan(obliquity / 2) ** 2;
  const equation =
    y * Math.sin(2 * meanLongitude) -
    2 * eccentricity * Math.sin(anomaly) +
    4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * meanLongitude) -
    0.5 * y ** 2 * Math.sin(4 * meanLongitude) -
    1.25 * eccentricity ** 2 * Math.sin(2 * anomaly);
  return {
    declination: Math.asin(Math.sin(obliquity) * Math.sin(longitude)),
    equationOfTime: (4 * equation) / RADIANS,
  };
}

/** The apparent elevation of the centre, from the geometric one, with Sæmundsson's refraction (SKY-2). */
export const apparentElevation = (geometric: number) =>
  geometric > 0 ? geometric + 1.02 / Math.tan((geometric + 10.3 / (geometric + 5.11)) * RADIANS) / 60 : geometric;

/** The apparent elevation of the sun's upper edge, from the geometric one of its centre (SKY-2). */
export const upperEdge = (geometric: number) => apparentElevation(geometric) + 0.266;

/** The sun is above the horizon from this geometric elevation on (SKY-3). */
export const HORIZON_DEGREES = -0.833;
const TWILIGHT_DEGREES = -6;

/** A stretch of time, from `start` up to `end`. */
export interface Interval {
  readonly start: number;
  readonly end: number;
}

/** What the sun does in a day, for sea level without terrain (SKY-3). An event that doesn't occur is null. */
export interface SunEvents {
  readonly civilDawn: number | null;
  readonly sunrise: number | null;
  readonly sunset: number | null;
  readonly civilDusk: number | null;
  /** The times above the horizon, in order. Far in the north a day can have two. */
  readonly up: readonly Interval[];
  /** Their sum in ms. */
  readonly dayLength: number;
  /** Whether the sun is above or below the horizon all day, where neither sunrise nor sunset occurs. */
  readonly wholeDay: 'above' | 'below' | null;
}

export function sunEvents(day: Interval, position: Position): SunEvents {
  const horizon = crossings(day, position, HORIZON_DEGREES);
  const twilight = crossings(day, position, TWILIGHT_DEGREES);
  const first = ({ at }: Crossings, rises: boolean) => at.find((one) => one.rises === rises)?.instant ?? null;
  const up = between(horizon, day);
  return {
    civilDawn: first(twilight, true),
    sunrise: first(horizon, true),
    sunset: first(horizon, false),
    civilDusk: first(twilight, false),
    up,
    dayLength: up.reduce((sum, { start, end }) => sum + end - start, 0),
    wholeDay: horizon.at.length > 0 ? null : horizon.startsAbove ? 'above' : 'below',
  };
}

/** The upper edge stands at 0° when the centre is this low (SKY-2). */
const EDGE_DEGREES = -0.266;

/** The times of the day at which it isn't night (SKY-4), in order. */
export const daylight = (day: Interval, position: Position) => between(crossings(day, position, EDGE_DEGREES), day);

const MARGIN_MS = 8 * MINUTE_MS;
const ROUND_MS = 10 * MINUTE_MS;

/**
 * The part of the day that the picture shows: from shortly before sunrise to shortly after sunset, or all of it where the
 * sun doesn't rise and then set (INFO-5).
 */
export function shownSpan({ start, end }: Interval, { sunrise, sunset, up }: SunEvents): Interval {
  if (sunrise === null || sunset === null || up.length !== 1) return { start, end };
  const steps = (instant: number) => (instant - start) / ROUND_MS;
  return {
    start: Math.max(start, start + Math.floor(steps(sunrise - MARGIN_MS)) * ROUND_MS),
    end: Math.min(end, start + Math.ceil(steps(sunset + MARGIN_MS)) * ROUND_MS),
  };
}

interface Crossings {
  readonly startsAbove: boolean;
  readonly at: readonly { readonly instant: number; readonly rises: boolean }[];
}

/** The times above the elevation, from the crossings of the day. */
function between({ startsAbove, at }: Crossings, { start, end }: Interval): Interval[] {
  const times: Interval[] = [];
  let since = startsAbove ? start : null;
  for (const { instant, rises } of at) {
    if (since !== null) times.push({ start: since, end: instant });
    since = rises ? instant : null;
  }
  if (since !== null) times.push({ start: since, end });
  return times;
}

/** Closer than this, an event counts as found. SKY-3 allows 2 min. */
const FOUND_MS = 500;

/** When the sun's centre passes a geometric elevation within the day, in order. */
export function crossings({ start, end }: Interval, position: Position, degrees: number): Crossings {
  const isAbove = (instant: number) => sunAt(instant, position).elevation >= degrees;
  // From its lowest to its highest point and back the sun only rises and only sets. In between it passes at most once.
  const turns: number[] = [start];
  const { equationOfTime } = sunOf((start + end) / 2);
  const halfDay = DAY_MS / 2;
  const noon = (720 - equationOfTime - 4 * position.lon) * MINUTE_MS;
  for (let turn = noon + Math.ceil((start - noon) / halfDay) * halfDay; turn < end; turn += halfDay) {
    if (turn > start) turns.push(turn);
  }
  turns.push(end);
  const startsAbove = isAbove(start);
  const at: { instant: number; rises: boolean }[] = [];
  let before = startsAbove;
  for (let i = 1; i < turns.length; i++) {
    const after = isAbove(turns[i] as number);
    if (after === before) continue;
    const instant = lastBefore(turns[i - 1] as number, turns[i] as number, FOUND_MS, (one) => isAbove(one) === before);
    // What passes at the end of the day belongs to the next one.
    if (instant < end) at.push({ instant, rises: after });
    before = after;
  }
  return { startsAbove, at };
}

/** The end of the time from `from` on in which something holds, to within `closeMs`. It no longer holds at `to`. */
export function lastBefore(from: number, to: number, closeMs: number, holds: (instant: number) => boolean): number {
  let [low, high] = [from, to];
  while (high - low > closeMs) {
    const middle = (low + high) / 2;
    if (holds(middle)) low = middle;
    else high = middle;
  }
  return high;
}
