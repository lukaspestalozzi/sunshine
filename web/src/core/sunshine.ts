// The state of a point, the sun periods and the day's steps (LIGHT-1 to LIGHT-3, INFO-6; D4.3).
//
// The sun's upper edge (SKY-2) decides first: at or below 0° it is night (SKY-4), whatever the
// horizon. Otherwise the edge is compared with the horizon in the sun's direction, between grid
// azimuths as TERR-4 and TERR-5 interpolate it (`horizonBounds`): at or below the angle (the lower
// bound) is shade, above it and above the upper bound where the direction is incomplete is sun,
// and between the bounds, or without a horizon, unknown (LIGHT-1).

import { type Horizon, type HorizonBounds, horizonBounds } from './horizon.ts';
import { type SunPosition, sunPosition, upperEdge } from './sun.ts';
import { dayWindow, type ZoneRules } from './time.ts';
import type { Instant, LatLon, LocalDate, SunState } from './types.ts';

/**
 * A sun position that a case or a test states (step 202, spec/cases/README.md 2.6). A synthetic sun
 * of a case gives the upper edge itself, which a geometric elevation cannot always express (SKY-2's
 * refraction jumps at 0°): where `upperEdge` is given, it replaces `upperEdge(elevation)`.
 */
export interface StatedSun extends SunPosition {
  /** The apparent elevation of the sun's upper edge (SKY-2), in degrees. */
  readonly upperEdge?: number;
}

/** SKY-2: the upper edge of a sun position, or the one that a stated sun gives. */
export function sunUpperEdge(sun: SunPosition): number {
  const stated = (sun as StatedSun).upperEdge;
  return typeof stated === 'number' ? stated : upperEdge(sun.elevation);
}

/** SKY-4: night while the upper edge is at or below 0°. */
export const isNight = (edge: number): boolean => !(edge > 0);

/** LIGHT-1 by day (the upper edge above 0°), against the horizon's bounds in the sun's direction. */
export function stateAgainst(edge: number, bounds: HorizonBounds): SunState {
  if (Number.isNaN(bounds.lower)) return 'unknown';
  if (edge <= bounds.lower) return 'shade';
  if (bounds.complete || edge > bounds.upper) return 'sun';
  return 'unknown';
}

/**
 * LIGHT-1. `horizon` null means not known; `sun` replaces the computed position (step 202, cases).
 * Night is `'night'`, which LIGHT-1 counts as shade (INFO-6 and INFO-7 tell it apart).
 */
export function pointState(t: Instant, p: LatLon, horizon: Horizon | null, sun?: SunPosition): SunState {
  const s = sun ?? sunPosition(t, p);
  const edge = sunUpperEdge(s);
  if (isNight(edge)) return 'night';
  if (horizon === null) return 'unknown';
  return stateAgainst(edge, horizonBounds(horizon, s.azimuth));
}

export interface Period {
  readonly start: Instant;
  readonly end: Instant;
}

export interface SunPeriods {
  readonly periods: readonly Period[];
  readonly totalMs: number;
  /** False where LIGHT-2 calls the periods unknown: no horizon, or an unknown state by day. */
  readonly complete: boolean;
}

/** The day is sampled this often; every interval of sun or shade of this length or more holds a sample. */
const SAMPLE_MS = 30_000;
/** A state change between two samples is found to within this (LIGHT-2: within 10 s). */
const PRECISION_MS = 250;

type Kind = 0 | 1 | 2; // not sun (night or shade), sun, unknown
const NOT_SUN = 0;
const SUN = 1;
const UNKNOWN = 2;

/**
 * LIGHT-2: the maximal intervals of sun within the selected day (CLOCK-3), in order. The day is
 * sampled every 30 s, so every period and every gap of 1 min or more is found; each change of state
 * is placed by bisection to within 0.25 s. A period that lasts to the end of the day ends there. The
 * periods are incomplete (unknown) without a horizon or where the state is unknown by day; the
 * periods of sun found are still given.
 */
export function sunPeriods(date: LocalDate, p: LatLon, z: ZoneRules, horizon: Horizon): SunPeriods {
  const { start, end } = dayWindow(date, z);
  const kindAt = (t: number): Kind => {
    const s = pointState(t, p, horizon);
    return s === 'sun' ? SUN : s === 'unknown' ? UNKNOWN : NOT_SUN;
  };
  const periods: Period[] = [];
  let complete = true;
  let open: number | null = null;
  let tPrev = start;
  let kPrev = kindAt(start);
  if (kPrev === SUN) open = start;
  if (kPrev === UNKNOWN) complete = false;
  for (let t = start + SAMPLE_MS; ; t += SAMPLE_MS) {
    const tNow = Math.min(t, end - 1);
    if (tNow <= tPrev) break;
    const kNow = kindAt(tNow);
    if (kNow === UNKNOWN) complete = false;
    if ((kNow === SUN) !== (kPrev === SUN)) {
      // The first instant of the new state, by bisection between the two samples.
      let lo = tPrev;
      let hi = tNow;
      while (hi - lo > PRECISION_MS) {
        const mid = Math.floor((lo + hi) / 2);
        if ((kindAt(mid) === SUN) === (kPrev === SUN)) lo = mid;
        else hi = mid;
      }
      if (kNow === SUN) open = hi;
      else if (open !== null) {
        periods.push({ start: open, end: hi });
        open = null;
      }
    }
    tPrev = tNow;
    kPrev = kNow;
    if (tNow >= end - 1) break;
  }
  if (open !== null) periods.push({ start: open, end });
  const totalMs = periods.reduce((sum, q) => sum + (q.end - q.start), 0);
  return { periods, totalMs, complete };
}

/** INFO-6: the state at each step for a point; night where the upper edge is at or below 0°. */
export function stepStates(
  steps: readonly Instant[],
  p: LatLon,
  horizon: Horizon | null,
  sun?: SunPosition,
): SunState[] {
  return steps.map((t) => pointState(t, p, horizon, sun));
}
