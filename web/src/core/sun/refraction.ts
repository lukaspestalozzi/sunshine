/**
 * Apparent elevation (DOM-21) and the sun's upper edge (DOM-22).
 */

const DEG = Math.PI / 180;

/** The sun's angular radius: the upper edge lies this far above the centre (DOM-22). */
export const SUN_RADIUS_DEG = 0.266;

/**
 * Sæmundsson's refraction R(h) in degrees while the geometric elevation h is above 0°, and 0 at
 * or below 0° (DOM-21). The jump of R(0°) ≈ 0.483° where h crosses 0° is a decided limitation
 * (PSUN-5), so nothing smooths it.
 */
export function refractionDeg(geometricDeg: number): number {
  if (!(geometricDeg > 0)) return 0;
  return 1.02 / Math.tan((geometricDeg + 10.3 / (geometricDeg + 5.11)) * DEG) / 60;
}

/** The apparent elevation: h + R(h) above 0°, exactly h at or below (DOM-21). */
export function apparentElevationDeg(geometricDeg: number): number {
  return geometricDeg > 0 ? geometricDeg + refractionDeg(geometricDeg) : geometricDeg;
}

/** The elevation of the sun's upper edge: apparent elevation + 0.266° (DOM-22). */
export function upperEdgeDeg(apparentDeg: number): number {
  return apparentDeg + SUN_RADIUS_DEG;
}
