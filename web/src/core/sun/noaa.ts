/**
 * The sun's geometric position (DOM-20, SUN-1) by the NOAA solar position algorithm: the
 * formulas of NOAA's Solar Calculator (Meeus, low precision), for an observer at sea level,
 * without terrain and without refraction (refraction.ts adds DOM-21).
 *
 * The Julian day is taken from UTC directly, without ΔT, as NOAA's calculator does: the oracle
 * of REF-1 to REF-5 is that calculator, and ΔT (≈ 70 s) would move the sun by ≈ 0.3° of hour
 * angle away from it.
 */
import { DAY_MS, MINUTE_MS, type Instant } from '../time/instant';

const DEG = Math.PI / 180;
/** Julian day of 1970-01-01T00:00:00Z. */
const JD_UNIX_EPOCH = 2_440_587.5;
/** Julian day of J2000.0. */
const JD_J2000 = 2_451_545;

/**
 * The parts of the solar position that depend only on the instant, not on the observer. A
 * day's scan (events.ts) and the callers that place many observers at one instant reuse them.
 */
export interface SolarCoordinates {
  /** sin and cos of the declination δ. */
  readonly sinDecl: number;
  readonly cosDecl: number;
  /** The Greenwich hour angle of the sun in degrees: the hour angle at longitude 0°. */
  readonly greenwichHourAngleDeg: number;
}

/** The sun's declination and Greenwich hour angle at an instant (NOAA's formulas). */
export function solarCoordinates(at: Instant): SolarCoordinates {
  const jd = at / DAY_MS + JD_UNIX_EPOCH;
  const t = (jd - JD_J2000) / 36525; // Julian centuries since J2000.0

  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360; // geometric mean longitude
  const m = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * DEG; // geometric mean anomaly
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t); // eccentricity of the orbit
  const centre =
    Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m) * 0.000289;
  const omega = (125.04 - 1934.136 * t) * DEG;
  const apparentLong = (l0 + centre - 0.00569 - 0.00478 * Math.sin(omega)) * DEG;
  const meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = (meanObliquity + 0.00256 * Math.cos(omega)) * DEG;

  const sinDecl = Math.sin(obliquity) * Math.sin(apparentLong);
  const cosDecl = Math.sqrt(1 - sinDecl * sinDecl);

  const y = Math.tan(obliquity / 2) ** 2;
  const l0r = l0 * DEG;
  const equationOfTimeRad =
    y * Math.sin(2 * l0r) -
    2 * e * Math.sin(m) +
    4 * e * y * Math.sin(m) * Math.cos(2 * l0r) -
    0.5 * y * y * Math.sin(4 * l0r) -
    1.25 * e * e * Math.sin(2 * m);
  const equationOfTimeMinutes = (4 * equationOfTimeRad) / DEG;

  // True solar time at Greenwich, in minutes; 4 min of time per degree of hour angle.
  const utcMinutes = (((at % DAY_MS) + DAY_MS) % DAY_MS) / MINUTE_MS;
  const greenwichHourAngleDeg = (utcMinutes + equationOfTimeMinutes) / 4 - 180;
  return { sinDecl, cosDecl, greenwichHourAngleDeg };
}

/** The sun's geometric position for an observer: azimuth and elevation h, in degrees. */
export interface GeometricPosition {
  /** Azimuth of the sun's centre in [0°, 360°), 0° = north, clockwise. */
  readonly azimuthDeg: number;
  /** Geometric elevation h of the centre above the astronomical horizon, without refraction. */
  readonly elevationDeg: number;
}

/** The geometric elevation h only: the root finding of the events needs nothing else. */
export function geometricElevationDeg(c: SolarCoordinates, latDeg: number, lonDeg: number): number {
  const lat = latDeg * DEG;
  const hourAngle = (c.greenwichHourAngleDeg + lonDeg) * DEG;
  const sinH = Math.sin(lat) * c.sinDecl + Math.cos(lat) * c.cosDecl * Math.cos(hourAngle);
  return Math.asin(Math.min(1, Math.max(-1, sinH))) / DEG;
}

/** Azimuth and geometric elevation of the sun for an observer at sea level (DOM-20). */
export function geometricPosition(c: SolarCoordinates, latDeg: number, lonDeg: number): GeometricPosition {
  const lat = latDeg * DEG;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const hourAngle = (c.greenwichHourAngleDeg + lonDeg) * DEG;
  const cosHa = Math.cos(hourAngle);
  const sinH = sinLat * c.sinDecl + cosLat * c.cosDecl * cosHa;
  const elevationDeg = Math.asin(Math.min(1, Math.max(-1, sinH))) / DEG;
  // atan2 rather than NOAA's acos of the zenith: the same angle, defined also at the poles.
  const az = Math.atan2(-Math.sin(hourAngle) * c.cosDecl, cosLat * c.sinDecl - sinLat * c.cosDecl * cosHa) / DEG;
  return { azimuthDeg: normalizeAzimuth(az), elevationDeg };
}

/** An angle in degrees as an azimuth in [0, 360); never −0 and never 360 by rounding. */
export function normalizeAzimuth(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  if (a >= 360) a -= 360; // −1e-15 + 360 rounds to 360
  return a === 0 ? 0 : a;
}
