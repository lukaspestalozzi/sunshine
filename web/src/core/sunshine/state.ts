/**
 * The sunshine state (DOM-26, PSUN-2, SHADE-4): the sun's upper edge (DOM-22) against the horizon at
 * the sun's azimuth. One rule for the crosshair and for every overlay cell.
 */
import { horizonAt, type HorizonProfile, type HorizonValue } from '../horizon/profile';

export type Sunshine = 'sun' | 'shade' | 'unknown';

/** The sun as sunshine needs it: the azimuth of its centre and its upper edge, degrees. */
export interface SunDirection {
  readonly azimuthDeg: number;
  readonly upperEdgeDeg: number;
}

/**
 * DOM-26: sun above a complete horizon's angle or above the upper bound; shade at or below the
 * angle, or at or below the lower bound of an incomplete horizon; unknown in between.
 */
export function sunshineOf(horizon: HorizonValue, upperEdgeDeg: number): Sunshine {
  if (horizon.complete) return upperEdgeDeg > horizon.angleDeg ? 'sun' : 'shade';
  if (upperEdgeDeg <= horizon.lowerDeg) return 'shade';
  if (upperEdgeDeg > horizon.upperDeg) return 'sun';
  return 'unknown';
}

/** PSUN-2 at the crosshair; without a profile (HOR-8, unknown ground) the state is unknown. */
export function pointSunshine(profile: HorizonProfile | undefined, sun: SunDirection): Sunshine {
  if (profile === undefined) return 'unknown';
  return sunshineOf(horizonAt(profile, sun.azimuthDeg), sun.upperEdgeDeg);
}
