/**
 * The kind adapters of the sun and the day (README 3.1 to 3.3), calling `src/core/sun` and
 * `src/core/time`: the code the app uses (TEST-4). The case's zone reaches the app's code as an
 * explicit parameter, never through the process's zone.
 */
import { isAboveHorizon, sunPosition } from '../../../src/core/sun';
import type { KindAdapter } from '../engine/adapter';
import { required } from './required';

/** 3.1: the sun position of DOM-20, the apparent elevation of DOM-21 and DOM-23's threshold. */
export const sunPositionAdapter: KindAdapter<'sun-position'> = (input, ctx) => {
  const at = ctx.instant(required(input.time, 'time'));
  const p = sunPosition(at, required(input.lat, 'lat'), required(input.lon, 'lon'));
  return Promise.resolve({
    azimuth_deg: p.azimuthDeg,
    elevation_deg: p.apparentElevationDeg,
    geometric_elevation_deg: p.geometricElevationDeg,
    refraction_deg: p.apparentElevationDeg - p.geometricElevationDeg,
    elevation_below_zero: p.apparentElevationDeg < 0,
    above_horizon: isAboveHorizon(p.geometricElevationDeg),
  });
};
