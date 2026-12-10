/**
 * Swiss grid LV95 by swisstopo's approximate formulas (DOM-1): WGS84 → LV95 of MAP-10 and
 * LV95 → WGS84 of SRCH-24. LV95 is a display and input format only; it exists only within its
 * area of use, bounds included.
 */

/** LV95 easting E and northing N, in metres. */
export interface Lv95 {
  readonly e: number;
  readonly n: number;
}

/** DOM-1: LV95's area of use, 45.81° to 47.81° N and 5.95° to 10.50° E, bounds included. */
export function inLv95Area(latDeg: number, lonDeg: number): boolean {
  return latDeg >= 45.81 && latDeg <= 47.81 && lonDeg >= 5.95 && lonDeg <= 10.5;
}

/** WGS84 → LV95 (MAP-10), unrounded. Defined by the formulas everywhere; shown only inside the area. */
export function wgs84ToLv95(latDeg: number, lonDeg: number): Lv95 {
  const φ = (3600 * latDeg - 169_028.66) / 10_000;
  const λ = (3600 * lonDeg - 26_782.5) / 10_000;
  const e = 2_600_072.37 + 211_455.93 * λ - 10_938.51 * λ * φ - 0.36 * λ * φ * φ - 44.54 * λ * λ * λ;
  const n =
    1_200_147.07 + 308_807.95 * φ + 3_745.25 * λ * λ + 76.63 * φ * φ - 194.56 * λ * λ * φ + 119.79 * φ * φ * φ;
  return { e, n };
}

/** LV95 → WGS84 (SRCH-24), in decimal degrees. */
export function lv95ToWgs84(e: number, n: number): { lat: number; lon: number } {
  const y = (e - 2_600_000) / 1_000_000;
  const x = (n - 1_200_000) / 1_000_000;
  const λ = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const φ = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x * x * x;
  return { lat: (φ * 100) / 36, lon: (λ * 100) / 36 };
}
