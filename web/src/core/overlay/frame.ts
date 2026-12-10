/**
 * The sun frame of an overlay (SHADE-1, SHADE-3, C.3): spherical coordinates whose pole Q lies 90°
 * from the area's centre C in the sun's azimuth. Its meridians are the great circles through Q,
 * all perpendicular to the cross circle through C at right angles to the sun; they are the
 * overlay's lines, which point at the sun and are straight on the ground like the point tracer's
 * rays. A position has s, the ground distance north of the cross circle in this frame (towards
 * the sun), and v, the ground distance along the cross circle (to the right of the sun direction).
 * Cells are squares of this grid; within 150 km of C the lines converge by less than 0.03 %.
 */
import { DEG, EARTH_RADIUS_M } from '../geo';

export interface SunFrame {
  readonly lat0: number;
  readonly lon0: number;
  readonly azimuthDeg: number;
  /** Unit vectors in an earth frame turned so that C has longitude 0: C, the cross direction, Q. */
  readonly c: readonly [number, number, number];
  readonly e: readonly [number, number, number];
  readonly q: readonly [number, number, number];
}

export function sunFrame(lat0: number, lon0: number, azimuthDeg: number): SunFrame {
  const p = lat0 * DEG;
  const a = azimuthDeg * DEG;
  const north: [number, number, number] = [-Math.sin(p), 0, Math.cos(p)];
  const east: [number, number, number] = [0, 1, 0];
  const along = (b: number): [number, number, number] => [
    Math.cos(b) * north[0] + Math.sin(b) * east[0],
    Math.cos(b) * north[1] + Math.sin(b) * east[1],
    Math.cos(b) * north[2] + Math.sin(b) * east[2],
  ];
  return { lat0, lon0, azimuthDeg, c: [Math.cos(p), 0, Math.sin(p)], e: along(a + Math.PI / 2), q: along(a) };
}

/** s and v of a position, metres. */
export function toFrame(f: SunFrame, lat: number, lon: number): { s: number; v: number } {
  const p = lat * DEG;
  const l = (lon - f.lon0) * DEG;
  const x = Math.cos(p) * Math.cos(l);
  const y = Math.cos(p) * Math.sin(l);
  const z = Math.sin(p);
  const dq = x * f.q[0] + y * f.q[1] + z * f.q[2];
  const dc = x * f.c[0] + y * f.c[1] + z * f.c[2];
  const de = x * f.e[0] + y * f.e[1] + z * f.e[2];
  return { s: Math.asin(Math.max(-1, Math.min(1, dq))) * EARTH_RADIUS_M, v: Math.atan2(de, dc) * EARTH_RADIUS_M };
}

/**
 * A line of the frame (its v), as the unit vector where it crosses the cross circle: the position
 * at s along it is cos(s/R)·a + sin(s/R)·q.
 */
export function lineOrigin(f: SunFrame, v: number): [number, number, number] {
  const g = v / EARTH_RADIUS_M;
  const cg = Math.cos(g);
  const sg = Math.sin(g);
  return [cg * f.c[0] + sg * f.e[0], cg * f.c[1] + sg * f.e[1], cg * f.c[2] + sg * f.e[2]];
}

/** The position at s on the line with origin a; the longitude is continuous around lon0. */
export function positionOnLine(
  f: SunFrame,
  a: readonly [number, number, number],
  s: number,
): { lat: number; lon: number } {
  const sigma = s / EARTH_RADIUS_M;
  const cs = Math.cos(sigma);
  const ss = Math.sin(sigma);
  const x = cs * a[0] + ss * f.q[0];
  const y = cs * a[1] + ss * f.q[1];
  const z = cs * a[2] + ss * f.q[2];
  return { lat: Math.asin(Math.max(-1, Math.min(1, z))) / DEG, lon: f.lon0 + Math.atan2(y, x) / DEG };
}

/**
 * Global pixel coordinates (DOM-8) at s on a line, into out[0], out[1]; `pixels` = S · 2^zoom.
 * The latitude enters Mercator through its sine directly.
 */
export function pixelOnLine(
  f: SunFrame,
  a: readonly [number, number, number],
  s: number,
  pixels: number,
  out: Float64Array,
): void {
  const sigma = s / EARTH_RADIUS_M;
  const cs = Math.cos(sigma);
  const ss = Math.sin(sigma);
  const x = cs * a[0] + ss * f.q[0];
  const y = cs * a[1] + ss * f.q[1];
  const z = cs * a[2] + ss * f.q[2];
  out[0] = ((f.lon0 + Math.atan2(y, x) / DEG + 180) / 360) * pixels - 0.5;
  out[1] = (0.5 - Math.atanh(Math.max(-1, Math.min(1, z))) / (2 * Math.PI)) * pixels - 0.5;
}
