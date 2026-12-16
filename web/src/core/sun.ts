// The sun's position, its apparent elevation, the day's events and the day length (SKY-1 to SKY-4;
// D4.1). The position follows NOAA's solar position algorithm (the formulas of NOAA's solar
// calculator, after Meeus), for an observer at sea level, from the instant alone: no network, no
// table, no clock.

import { dayWindow, type ZoneRules } from './time.ts';
import type { Instant, LatLon, LocalDate } from './types.ts';

export interface SunPosition {
  readonly azimuth: number;
  /** geometric, of the centre */
  readonly elevation: number;
}

/** SKY-3: the sun is above the horizon while its geometric centre is at or above −0.833°. */
export const SUNRISE_ELEVATION = -0.833;
/** SKY-3: civil dawn and dusk are where the centre rises and sets through −6°. */
export const CIVIL_TWILIGHT_ELEVATION = -6;
/** SKY-2: the upper edge is 0.266° above the centre. */
export const SUN_SEMI_DIAMETER = 0.266;

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

const sin = (deg: number): number => Math.sin(deg * RAD);
const cos = (deg: number): number => Math.cos(deg * RAD);
const mod = (x: number, m: number): number => ((x % m) + m) % m;

/**
 * SKY-1: the azimuth (0° north, clockwise, in [0°, 360°)) and the geometric elevation of the sun's
 * centre at an instant, for an observer at sea level at a position.
 */
export function sunPosition(t: Instant, p: LatLon): SunPosition {
  const julianDay = t / DAY_MS + 2_440_587.5;
  const T = (julianDay - 2_451_545) / 36_525; // Julian centuries since J2000.0

  const meanLongitude = mod(280.46646 + T * (36_000.76983 + T * 0.0003032), 360);
  const meanAnomaly = 357.52911 + T * (35_999.05029 - 0.0001537 * T);
  const eccentricity = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const centre =
    sin(meanAnomaly) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    sin(2 * meanAnomaly) * (0.019993 - 0.000101 * T) +
    sin(3 * meanAnomaly) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const apparentLongitude = meanLongitude + centre - 0.00569 - 0.00478 * sin(omega);
  const meanObliquity = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const obliquity = meanObliquity + 0.00256 * cos(omega);
  const declination = Math.asin(sin(obliquity) * sin(apparentLongitude)) / RAD;

  const y = Math.tan((obliquity / 2) * RAD) ** 2;
  const equationOfTime =
    (4 / RAD) *
    (y * sin(2 * meanLongitude) -
      2 * eccentricity * sin(meanAnomaly) +
      4 * eccentricity * y * sin(meanAnomaly) * cos(2 * meanLongitude) -
      0.5 * y * y * sin(4 * meanLongitude) -
      1.25 * eccentricity * eccentricity * sin(2 * meanAnomaly)); // minutes

  const minutesOfDay = mod(t, DAY_MS) / MINUTE_MS;
  const trueSolarTime = mod(minutesOfDay + equationOfTime + 4 * p.lon, 1440);
  const hourAngle = trueSolarTime / 4 - 180; // degrees, 0 at solar noon, positive in the afternoon

  const lat = p.lat;
  const cosZenith = sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(hourAngle);
  const elevation = 90 - Math.acos(Math.min(1, Math.max(-1, cosZenith))) / RAD;
  const azimuth = mod(
    Math.atan2(sin(hourAngle), cos(hourAngle) * sin(lat) - Math.tan(declination * RAD) * cos(lat)) / RAD + 180,
    360,
  );
  return { azimuth: azimuth >= 360 ? 0 : azimuth, elevation };
}

/**
 * SKY-2: the apparent elevation of the sun's centre for a geometric elevation h: for h > 0, h plus
 * Sæmundsson's refraction 1.02 / tan(h + 10.3 / (h + 5.11)) arcminutes; for h ≤ 0, h itself. It is
 * the elevation that the app shows (INFO-9).
 */
export function apparentElevation(geometricElevation: number): number {
  const h = geometricElevation;
  if (!(h > 0)) return h;
  return h + 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * RAD) / 60;
}

/** SKY-2: the apparent elevation of the sun's upper edge for a geometric elevation of its centre. */
export function upperEdge(geometricElevation: number): number {
  return apparentElevation(geometricElevation) + SUN_SEMI_DIAMETER;
}

export interface SunEvents {
  readonly sunrise: Instant | null;
  readonly sunset: Instant | null;
  readonly civilDawn: Instant | null;
  readonly civilDusk: Instant | null;
  readonly dayLengthMs: number;
  readonly wholeDay: 'above' | 'below' | null;
}

/** The samples of the day: 5 min apart. A crossing between two samples is found by bisection. */
const SAMPLE_MS = 5 * MINUTE_MS;
/** Bisection ends below this: far below SKY-3's ±2 min and the minute that the app shows. */
const PRECISION_MS = 100;

/** A point of the elevation curve. */
interface Sample {
  readonly t: number;
  readonly h: number;
}

/** A crossing of a threshold: the first instant at or above it after a rise, below it after a fall. */
interface Crossing {
  readonly t: number;
  readonly rising: boolean;
}

/**
 * SKY-3: the first civil dawn, sunrise, sunset and civil dusk within the selected day (CLOCK-3),
 * for sea level without terrain; an event that does not occur within the day is null. Day length:
 * the total time within the day with the centre at or above −0.833°. `wholeDay`: where neither a
 * sunrise nor a sunset occurs, whether the sun is above or below the horizon all day; else null.
 */
export function sunEvents(date: LocalDate, p: LatLon, z: ZoneRules): SunEvents {
  const { start, end } = dayWindow(date, z);
  const at = (t: number): Sample => ({ t, h: sunPosition(t, p).elevation });

  const samples: Sample[] = [];
  for (let t = start; t < end; t += SAMPLE_MS) samples.push(at(t));
  samples.push(at(end));
  const curve = withExtremes(samples, at);

  const horizon = crossings(curve, SUNRISE_ELEVATION, at, end);
  const civil = crossings(curve, CIVIL_TWILIGHT_ELEVATION, at, end);
  const first = (list: readonly Crossing[], rising: boolean): Instant | null =>
    list.find((c) => c.rising === rising)?.t ?? null;

  const sunrise = first(horizon, true);
  const sunset = first(horizon, false);
  const aboveAtStart = (curve[0]?.h ?? Number.NaN) >= SUNRISE_ELEVATION;

  let dayLengthMs = 0;
  let above = aboveAtStart;
  let since = start;
  for (const c of horizon) {
    if (above && !c.rising) dayLengthMs += c.t - since;
    above = c.rising;
    since = c.t;
  }
  if (above) dayLengthMs += end - since;

  return {
    sunrise,
    sunset,
    civilDawn: first(civil, true),
    civilDusk: first(civil, false),
    dayLengthMs,
    wholeDay: sunrise === null && sunset === null ? (aboveAtStart ? 'above' : 'below') : null,
  };
}

/**
 * The samples with the turning points of the curve added: where three samples in a row make a
 * peak or a dip, its extreme is found by golden-section search between the outer two. A curve that
 * grazes a threshold between two samples then crosses it between two points of the result.
 */
function withExtremes(samples: readonly Sample[], at: (t: number) => Sample): Sample[] {
  const out = [...samples];
  for (let i = 1; i < samples.length - 1; i++) {
    const before = samples[i - 1] as Sample;
    const here = samples[i] as Sample;
    const after = samples[i + 1] as Sample;
    const peak = here.h >= before.h && here.h >= after.h;
    const dip = here.h <= before.h && here.h <= after.h;
    if (peak || dip) out.push(at(goldenSection(before.t, after.t, (t) => (peak ? -at(t).h : at(t).h))));
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The instant in [a, b] where f is least, for an f with one minimum there, to PRECISION_MS. */
function goldenSection(a: number, b: number, f: (t: number) => number): number {
  const r = (Math.sqrt(5) - 1) / 2;
  let lo = a;
  let hi = b;
  let x1 = hi - r * (hi - lo);
  let x2 = lo + r * (hi - lo);
  let f1 = f(x1);
  let f2 = f(x2);
  while (hi - lo > PRECISION_MS) {
    if (f1 <= f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - r * (hi - lo);
      f1 = f(x1);
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + r * (hi - lo);
      f2 = f(x2);
    }
  }
  return Math.round((lo + hi) / 2);
}

/**
 * The crossings of a threshold along the curve, in time order, each found by bisection between two
 * points on either side of it. A crossing at or after `end` is no event of the day.
 */
function crossings(curve: readonly Sample[], threshold: number, at: (t: number) => Sample, end: number): Crossing[] {
  const out: Crossing[] = [];
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1] as Sample;
    const b = curve[i] as Sample;
    const aboveA = a.h >= threshold;
    const aboveB = b.h >= threshold;
    if (aboveA === aboveB) continue;
    // the first instant whose side is that of b
    let lo = a.t;
    let hi = b.t;
    while (hi - lo > PRECISION_MS) {
      const mid = (lo + hi) / 2;
      if (at(mid).h >= threshold === aboveA) lo = mid;
      else hi = mid;
    }
    const t = Math.round(hi);
    if (t < end) out.push({ t, rising: aboveB });
  }
  return out;
}
