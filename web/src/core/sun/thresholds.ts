/**
 * The four sun thresholds of DOM-23, each under its own name. They are kept apart on purpose:
 * mixing them up (e.g. deciding sunrise by the apparent elevation) moves events by minutes.
 */

/** "Above the horizon": the geometric elevation of the centre is at or above this (SUN-4, SUN-5). */
export const HORIZON_GEOMETRIC_DEG = -0.833;

/** Civil twilight: the centre crosses this geometric elevation (civil dawn and dusk, SUN-4). */
export const CIVIL_TWILIGHT_GEOMETRIC_DEG = -6;

/** Night: the upper edge is at or below this (TIME-14, PSUN-7, SUN-6). */
export const NIGHT_UPPER_EDGE_DEG = 0;

/** Overlay night step: the upper edge at the reference point is below this (SHADE-5, SUN-6, SUN-9). */
export const OVERLAY_NIGHT_UPPER_EDGE_DEG = -3.5;

/** DOM-23 "above the horizon": changes exactly at sunrise and sunset. */
export function isAboveHorizon(geometricDeg: number): boolean {
  return geometricDeg >= HORIZON_GEOMETRIC_DEG;
}

/** DOM-23 "night": the upper edge at or below 0°, i.e. apparent elevation at or below −0.266°. */
export function isNight(upperEdgeDeg: number): boolean {
  return upperEdgeDeg <= NIGHT_UPPER_EDGE_DEG;
}

/** DOM-23 "overlay night step": the upper edge below −3.5°. */
export function isOverlayNightStep(upperEdgeDeg: number): boolean {
  return upperEdgeDeg < OVERLAY_NIGHT_UPPER_EDGE_DEG;
}
