/**
 * The sun core's public API: import from `core/sun`, not from its files, so that the files can
 * change without touching the callers.
 *
 * - `sunPosition(at, lat, lon)`: azimuth, geometric and apparent elevation, upper edge (DOM-20..22).
 * - `solarCoordinates(at)` + `sunPositionFrom(c, lat, lon)`: the same, with the instant's part reused.
 * - `refractionDeg`, `apparentElevationDeg`, `upperEdgeDeg`, `SUN_RADIUS_DEG` (DOM-21, DOM-22).
 * - The thresholds of DOM-23 and their predicates.
 * - `sunEvents(day, lat, lon)`: the first civil dawn, sunrise, sunset and civil dusk within the
 *   selected day, the day length and the whole-day class (SUN-4, SUN-5).
 * - `monotonicPieces` + `crossings`: the root finding behind the events, for other smooth functions.
 * - The detail texts of SUN-8: azimuth, elevation, event times, day length, whole day.
 */
export { sunPosition, sunPositionFrom, type SunPosition } from './position';
export { solarCoordinates, normalizeAzimuth, type SolarCoordinates } from './noaa';
export { apparentElevationDeg, refractionDeg, upperEdgeDeg, SUN_RADIUS_DEG } from './refraction';
export {
  CIVIL_TWILIGHT_GEOMETRIC_DEG,
  HORIZON_GEOMETRIC_DEG,
  NIGHT_UPPER_EDGE_DEG,
  OVERLAY_NIGHT_UPPER_EDGE_DEG,
  isAboveHorizon,
  isNight,
  isOverlayNightStep,
} from './thresholds';
export { sunEvents, type SunEvents } from './events';
export { crossings, monotonicPieces, type Crossing, type MonotonicPieces } from './crossings';
export { azimuthText, dayLengthText, elevationText, eventText, wholeDayText } from './text';
