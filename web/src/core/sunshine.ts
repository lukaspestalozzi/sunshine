// The state of a point, the sun periods and the day's steps (LIGHT-1 to LIGHT-3, INFO-6; D4.3).
// A typed stub: package 19 writes the bodies.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { Horizon } from './horizon.ts';
import type { SunPosition } from './sun.ts';
import type { ZoneRules } from './time.ts';
import type { Instant, LatLon, LocalDate, SunState } from './types.ts';

/** LIGHT-1. `horizon` null means not known; `sun` replaces the computed position (step 202, cases). */
export function pointState(t: Instant, p: LatLon, horizon: Horizon | null, sun?: SunPosition): SunState {
  throw new Error('not implemented: pointState');
}

export interface Period {
  readonly start: Instant;
  readonly end: Instant;
}

export interface SunPeriods {
  readonly periods: readonly Period[];
  readonly totalMs: number;
  readonly complete: boolean;
}

/** LIGHT-2. */
export function sunPeriods(date: LocalDate, p: LatLon, z: ZoneRules, horizon: Horizon): SunPeriods {
  throw new Error('not implemented: sunPeriods');
}

/** INFO-6. */
export function stepStates(
  steps: readonly Instant[],
  p: LatLon,
  horizon: Horizon | null,
  sun?: SunPosition,
): SunState[] {
  throw new Error('not implemented: stepStates');
}
