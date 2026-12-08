// Sunshine at a point (DOM-26, PSUN-2 to PSUN-7, TIME-14): the horizon between grid azimuths,
// the sunshine state at an instant, the sun periods of a day and the strip's states. Pure.

import { GRID, GRID_STEP, type HorizonProfile } from './horizon';
import { sunPosition, upperEdge } from './sun';
import type { Day } from './time';

export type SunshineState = 'sun' | 'shade' | 'unknown';

/** The horizon at any azimuth (PSUN-3), degrees. */
export interface HorizonAt {
  /** The angle, or the lower bound where incomplete. */
  angle: number;
  upper: number;
  complete: boolean;
}

/**
 * The horizon at an azimuth (PSUN-3, HOR-1): at a grid azimuth that azimuth's values; between two,
 * the angle (or lower bound) interpolated linearly, complete only if both neighbours are, and the
 * upper bound the larger of the two. Wraps from 359.75° to 0°.
 */
export function horizonAt(p: HorizonProfile, azimuth: number): HorizonAt {
  let a = azimuth % 360;
  if (a < 0) a += 360;
  const x = a / GRID_STEP;
  const i0 = Math.floor(x) % GRID;
  const f = x - Math.floor(x);
  if (f === 0) return { angle: p.angle[i0], upper: p.upper[i0], complete: p.complete[i0] === 1 };
  const i1 = (i0 + 1) % GRID;
  return {
    angle: p.angle[i0] + (p.angle[i1] - p.angle[i0]) * f,
    upper: Math.max(p.upper[i0], p.upper[i1]),
    complete: p.complete[i0] === 1 && p.complete[i1] === 1,
  };
}

/**
 * The sunshine state (DOM-26) for the sun's upper edge (DOM-22) at an azimuth: sun above the angle
 * where complete or above the upper bound; shade at or below the angle, or at or below the lower
 * bound where incomplete; unknown in between. Without a profile (HOR-8): unknown.
 */
export function stateFor(p: HorizonProfile | null, azimuth: number, edge: number): SunshineState {
  if (!p) return 'unknown';
  const h = horizonAt(p, azimuth);
  if (h.complete) return edge > h.angle ? 'sun' : 'shade';
  if (edge > h.upper) return 'sun';
  if (edge <= h.angle) return 'shade';
  return 'unknown';
}

/** The sunshine state at the crosshair at an instant (PSUN-2), with the sun of SUN-1. */
export function stateAt(p: HorizonProfile | null, lat: number, lon: number, instant: number): SunshineState {
  const s = sunPosition(lat, lon, instant);
  return stateFor(p, s.azimuth, upperEdge(s.elevation));
}

/** Evaluation interval of the sun periods (PSUN-6), ms. */
export const PERIOD_SAMPLE_MS = 10_000;
/** Shortest period kept (PSUN-6), ms. */
export const MIN_PERIOD_MS = 60_000;

export interface SunPeriods {
  /** False when the periods are unknown (PSUN-7). */
  known: boolean;
  /** [start, end) instants, epoch ms, in chronological order; empty when unknown. */
  periods: [number, number][];
}

/**
 * The sun periods of a day (PSUN-6, PSUN-7): the state every 10 s from the day's start; a boundary
 * lies midway between the last sample of one state and the first of the other; a period that is
 * sun at the day's start or end starts or ends there; periods shorter than 1 min are omitted. The
 * day is unknown when any sample that is not night (upper edge above 0°) is unknown, or without a
 * profile; unknown samples at night count as no sun.
 */
export function sunPeriods(p: HorizonProfile | null, lat: number, lon: number, day: Day): SunPeriods {
  if (!p) return { known: false, periods: [] };
  const periods: [number, number][] = [];
  let start: number | null = null;
  let prev = day.start;
  for (let t = day.start; t < day.end; t += PERIOD_SAMPLE_MS) {
    const s = sunPosition(lat, lon, t);
    const edge = upperEdge(s.elevation);
    const state = stateFor(p, s.azimuth, edge);
    if (state === 'unknown' && edge > 0) return { known: false, periods: [] };
    const sun = state === 'sun';
    if (sun && start === null) start = t === day.start ? t : (prev + t) / 2;
    else if (!sun && start !== null) {
      periods.push([start, (prev + t) / 2]);
      start = null;
    }
    prev = t;
  }
  if (start !== null) periods.push([start, day.end]);
  return { known: true, periods: periods.filter(([a, b]) => b - a >= MIN_PERIOD_MS) };
}

/** A step's state on the strip (TIME-14, TIME-15). */
export type StripState = 'night' | SunshineState;

/**
 * The strip's states from a point horizon (TIME-14, TIME-15): night where the upper edge is at or
 * below 0° (DOM-23); otherwise the sunshine state at the step, unknown everywhere without a profile.
 */
export function stripStates(p: HorizonProfile | null, lat: number, lon: number, stepTimes: number[]): StripState[] {
  return stepTimes.map((t) => {
    const s = sunPosition(lat, lon, t);
    const edge = upperEdge(s.elevation);
    if (edge <= 0) return 'night';
    return stateFor(p, s.azimuth, edge);
  });
}
