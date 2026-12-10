/**
 * The sun position the app uses everywhere (SUN-1, DOM-20 to DOM-22): azimuth, geometric and
 * apparent elevation, and the upper edge, for a position and an instant. Pure, offline, about
 * a microsecond per call.
 */
import type { Instant } from '../time/instant';
import { geometricPosition, solarCoordinates, type SolarCoordinates } from './noaa';
import { apparentElevationDeg, upperEdgeDeg } from './refraction';

export interface SunPosition {
  /** Azimuth of the sun's centre in [0°, 360°), 0° = north, clockwise (DOM-20). */
  readonly azimuthDeg: number;
  /** Geometric elevation h of the centre, without refraction (DOM-20); decides DOM-23's "above the horizon". */
  readonly geometricElevationDeg: number;
  /** Apparent elevation (DOM-21): the elevation shown and compared with terrain. */
  readonly apparentElevationDeg: number;
  /** Elevation of the upper edge (DOM-22): decides sunshine and night; its azimuth is `azimuthDeg`. */
  readonly upperEdgeDeg: number;
}

/** The sun position at `at` for an observer at sea level at latDeg, lonDeg (degrees, N and E positive). */
export function sunPosition(at: Instant, latDeg: number, lonDeg: number): SunPosition {
  return sunPositionFrom(solarCoordinates(at), latDeg, lonDeg);
}

/** As `sunPosition`, from the observer-independent part already computed for the instant. */
export function sunPositionFrom(c: SolarCoordinates, latDeg: number, lonDeg: number): SunPosition {
  const g = geometricPosition(c, latDeg, lonDeg);
  const apparent = apparentElevationDeg(g.elevationDeg);
  return {
    azimuthDeg: g.azimuthDeg,
    geometricElevationDeg: g.elevationDeg,
    apparentElevationDeg: apparent,
    upperEdgeDeg: upperEdgeDeg(apparent),
  };
}
