// The sun's position, its apparent elevation, the day's events and the day length (SKY-1 to SKY-4;
// D4.1). A typed stub: package 14 writes the bodies.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { ZoneRules } from './time.ts';
import type { Instant, LatLon, LocalDate } from './types.ts';

export interface SunPosition {
  readonly azimuth: number;
  /** geometric, of the centre */
  readonly elevation: number;
}

/** SKY-1. */
export function sunPosition(t: Instant, p: LatLon): SunPosition {
  throw new Error('not implemented: sunPosition');
}

/** SKY-2: the apparent elevation of the sun's upper edge for a geometric elevation of its centre. */
export function upperEdge(geometricElevation: number): number {
  throw new Error('not implemented: upperEdge');
}

export interface SunEvents {
  readonly sunrise: Instant | null;
  readonly sunset: Instant | null;
  readonly civilDawn: Instant | null;
  readonly civilDusk: Instant | null;
  readonly dayLengthMs: number;
  readonly wholeDay: 'above' | 'below' | null;
}

/** SKY-3. */
export function sunEvents(date: LocalDate, p: LatLon, z: ZoneRules): SunEvents {
  throw new Error('not implemented: sunEvents');
}
