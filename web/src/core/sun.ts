// The sun (DOM-20 to DOM-23, SUN-1, SUN-4, SUN-5): NOAA's solar position algorithm as in NOAA's
// Solar Calculator (Julian day from UTC, no ΔT), Sæmundsson's refraction above 0°, the upper
// edge, the thresholds, the events and the day length of a day window. Pure.

import type { Day } from './time';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

/** The sun's angular radius used for the upper edge (DOM-22), degrees. */
export const SUN_RADIUS = 0.266;
/** "Above the horizon" threshold of DOM-23 on the geometric elevation of the centre, degrees. */
export const HORIZON_THRESHOLD = -0.833;
/** Civil twilight threshold of DOM-23, degrees. */
export const CIVIL_THRESHOLD = -6;
/** Overlay night step threshold of DOM-23 on the upper edge, degrees. */
export const OVERLAY_NIGHT_THRESHOLD = -3.5;

export interface SunPosition {
  /** Azimuth of the centre, 0° = north, clockwise, in [0, 360). */
  azimuth: number;
  /** Geometric elevation h of the centre (no refraction), degrees. */
  elevation: number;
}

/** Sun position of DOM-20 for a position and an instant (epoch ms), by NOAA's formulas. */
export function sunPosition(lat: number, lon: number, instant: number): SunPosition {
  const jd = instant / 86_400_000 + 2_440_587.5;
  const t = (jd - 2_451_545) / 36_525;
  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const mr = m * D2R;
  const c =
    Math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * mr) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * mr) * 0.000289;
  const trueLong = l0 + c;
  const omega = (125.04 - 1934.136 * t) * D2R;
  const appLong = (trueLong - 0.00569 - 0.00478 * Math.sin(omega)) * D2R;
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = (eps0 + 0.00256 * Math.cos(omega)) * D2R;
  const decl = Math.asin(Math.sin(eps) * Math.sin(appLong));
  const y = Math.tan(eps / 2) ** 2;
  const l0r = l0 * D2R;
  const eot =
    4 *
    R2D *
    (y * Math.sin(2 * l0r) -
      2 * e * Math.sin(mr) +
      4 * e * y * Math.sin(mr) * Math.cos(2 * l0r) -
      0.5 * y * y * Math.sin(4 * l0r) -
      1.25 * e * e * Math.sin(2 * mr));
  const dayMs = ((instant % 86_400_000) + 86_400_000) % 86_400_000;
  let tst = (dayMs / 60_000 + eot + 4 * lon) % 1440;
  if (tst < 0) tst += 1440;
  const ha = (tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180) * D2R;
  const phi = lat * D2R;
  const cosZen = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZen)));
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) * R2D + 180;
  if (az >= 360) az -= 360;
  if (az < 0) az += 360;
  return { azimuth: az, elevation: 90 - zen * R2D };
}

/** Sæmundsson's refraction R(h) in degrees (DOM-21), for h in degrees. */
export function refraction(h: number): number {
  return 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * D2R) / 60;
}

/** Apparent elevation (DOM-21): h + R(h) while h > 0°, exactly h at or below 0°. */
export function apparentElevation(h: number): number {
  return h > 0 ? h + refraction(h) : h;
}

/** Elevation of the sun's upper edge (DOM-22): apparent elevation + 0.266°. */
export function upperEdge(h: number): number {
  return apparentElevation(h) + SUN_RADIUS;
}

/** "Above the horizon" of DOM-23: the geometric elevation of the centre at or above −0.833°. */
export function aboveHorizon(h: number): boolean {
  return h >= HORIZON_THRESHOLD;
}

/** Night of DOM-23: the upper edge at or below 0°. */
export function isNight(h: number): boolean {
  return upperEdge(h) <= 0;
}

/** The sun events of a day (SUN-4) and its day length (SUN-5); times are epoch ms, null when absent. */
export interface SunEvents {
  civilDawn: number | null;
  sunrise: number | null;
  sunset: number | null;
  civilDusk: number | null;
  /** Day length in ms: the time within the day during which the sun is above the horizon. */
  dayLengthMs: number;
  /** When neither sunrise nor sunset occurs: whether the sun is above or below all day. */
  wholeDay: 'above' | 'below' | 'neither';
}

const SCAN_MS = 120_000; // scan interval
const BISECT_MS = 250; // bisection stops below this

function bisect(f: (t: number) => number, a: number, b: number, fa: number): number {
  // f(a) and f(b) have different signs (f < 0 below the threshold, ≥ 0 at or above it).
  let lo = a;
  let hi = b;
  const loNeg = fa < 0;
  while (hi - lo > BISECT_MS) {
    const mid = (lo + hi) / 2;
    if (f(mid) < 0 === loNeg) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * The events of the selected day (SUN-4) and the day length (SUN-5), for a sea-level observer
 * without terrain: the first rising and setting crossings of −0.833° and −6° within the day, found
 * by a scan every 2 minutes and bisection; the day length sums every interval above the horizon.
 */
export function sunEvents(lat: number, lon: number, day: Day): SunEvents {
  const times: number[] = [];
  for (let t = day.start; t < day.end; t += SCAN_MS) times.push(t);
  times.push(day.end);
  const hs = times.map((t) => sunPosition(lat, lon, t).elevation);
  const h = (t: number) => sunPosition(lat, lon, t).elevation;

  const crossings = (thr: number) => {
    let rise: number | null = null;
    let set: number | null = null;
    const ups: number[] = [];
    const downs: number[] = [];
    const f = (t: number) => h(t) - thr;
    for (let i = 1; i < times.length; i++) {
      const a = hs[i - 1] - thr;
      const b = hs[i] - thr;
      if (a < 0 && b >= 0) {
        const c = bisect(f, times[i - 1], times[i], a);
        ups.push(c);
        if (rise === null) rise = c;
      } else if (a >= 0 && b < 0) {
        const c = bisect(f, times[i - 1], times[i], a);
        downs.push(c);
        if (set === null) set = c;
      }
    }
    return { rise, set, ups, downs };
  };

  const hor = crossings(HORIZON_THRESHOLD);
  const civ = crossings(CIVIL_THRESHOLD);

  // Day length: walk the day, switching state at each crossing of −0.833°.
  const changes = [...hor.ups.map((t) => ({ t, up: true })), ...hor.downs.map((t) => ({ t, up: false }))].sort(
    (a, b) => a.t - b.t,
  );
  let above = hs[0] >= HORIZON_THRESHOLD;
  let from = day.start;
  let length = 0;
  for (const c of changes) {
    if (above && !c.up) length += c.t - from;
    if (!above && c.up) from = c.t;
    above = c.up;
  }
  if (above) length += day.end - from;

  let wholeDay: SunEvents['wholeDay'] = 'neither';
  if (hor.rise === null && hor.set === null) wholeDay = hs[0] >= HORIZON_THRESHOLD ? 'above' : 'below';

  return {
    civilDawn: civ.rise,
    sunrise: hor.rise,
    sunset: hor.set,
    civilDusk: civ.set,
    dayLengthMs: length,
    wholeDay,
  };
}
