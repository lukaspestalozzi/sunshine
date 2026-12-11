/**
 * The earth model of DOM-3: a sphere of radius R = 6371 km for every distance, direction and
 * curvature computation. Never the WGS84 ellipsoid: mixing its radius in moves widths by about
 * 0.1 % (Appendix C.1).
 */

/** R of DOM-3, in metres. */
export const EARTH_RADIUS_M = 6_371_000;

const DEG = Math.PI / 180;

/** A position in decimal degrees, north and east positive (DOM-1). */
export interface LatLon {
  readonly lat: number;
  readonly lon: number;
}

/**
 * A longitude within [−180°, 180°) (DOM-1), for a camera whose longitude runs on across the 180°
 * meridian (MAP-1). One within the range is returned unchanged: the arithmetic would move it by a
 * rounding error (7.86325 → 7.863249999999994), and a coordinate text rounds the decimal it gets
 * (DOM-33).
 */
export function wrapLongitude(lon: number): number {
  return lon >= -180 && lon < 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** The great-circle distance in metres, by the haversine formula (DOM-3, SRCH-15, REF-80). */
export function distanceM(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** The initial bearing from a to b in [0°, 360°), 0° = north, clockwise (DOM-3). */
export function initialBearingDeg(a: LatLon, b: LatLon): number {
  const φ1 = a.lat * DEG;
  const φ2 = b.lat * DEG;
  const dλ = (b.lon - a.lon) * DEG;
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  const deg = Math.atan2(y, x) / DEG;
  const n = deg < 0 ? deg + 360 : deg;
  return n >= 360 || n === 0 ? 0 : n;
}

/**
 * The position at ground distance `d` metres along the great circle that leaves `from` with
 * initial bearing `bearingDeg` (DOM-3, HOR-3). The longitude is in [−180°, 180°].
 */
export function destination(from: LatLon, bearingDeg: number, d: number): LatLon {
  const δ = d / EARTH_RADIUS_M;
  const θ = bearingDeg * DEG;
  const φ1 = from.lat * DEG;
  const λ1 = from.lon * DEG;
  const sinφ2 = Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ);
  const φ2 = Math.asin(Math.min(1, Math.max(-1, sinφ2)));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * sinφ2);
  const lon = ((((λ2 / DEG + 180) % 360) + 360) % 360) - 180;
  return { lat: φ2 / DEG, lon };
}
