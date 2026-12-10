/**
 * Where the sun can be, over every date, seen from one latitude: per bin between two neighbouring
 * grid azimuths of HOR-1, the lowest and the highest upper edge (DOM-22) that the sun can have at
 * an azimuth within the bin. HOR-5 lets a profile stop a ray early where the sun's visibility
 * cannot depend on the rest of it; this envelope says where that is (C.2's "year clamp").
 *
 * The sun keeps to declinations within ± the obliquity of the ecliptic (23.44° now, 23.43° to
 * 23.45° from 1900 to 2100, with nutation); every hour angle occurs at every declination over a
 * year. So the sun's positions fill the band of the sky with |δ| ≤ 23.5° (the bound rounded up),
 * and at azimuth A its elevations are those of the vertical circle at A that lie in the band.
 */
import { DEG } from '../geo';
import { apparentElevationDeg, upperEdgeDeg } from '../sun';
import { AZIMUTH_COUNT, AZIMUTH_STEP_DEG } from './profile';

/** Above every declination the sun takes in the years the app serves. */
export const DECLINATION_BOUND_DEG = 23.5;

/** Azimuths sampled per bin, its edges included. */
const SAMPLES_PER_BIN = 6;

/**
 * Added on both sides of a bin's range: the samples miss at most the change of the range over a
 * twentieth of a bin, about 0.01° where it changes fastest near the horizon.
 */
const MARGIN_DEG = 0.1;

export interface SunEnvelope {
  /** Per bin i, between grid azimuths i and i + 1 (the last bin ends at 0°): the lowest upper edge. */
  readonly lowDeg: Float64Array;
  /** Per bin: the highest upper edge. */
  readonly highDeg: Float64Array;
}

/**
 * The geometric elevations, in degrees, at which the vertical circle at an azimuth lies within the
 * band of declinations; along it sin δ = sin φ · sin e + cos φ · cos A · cos e = R · sin(e + θ).
 */
export function elevationRange(latDeg: number, azimuthDeg: number): readonly [number, number] {
  const p = Math.sin(latDeg * DEG);
  const q = Math.cos(latDeg * DEG) * Math.cos(azimuthDeg * DEG);
  const s = Math.sin(DECLINATION_BOUND_DEG * DEG);
  const r = Math.hypot(p, q);
  if (r <= s) return [-90, 90];
  const theta = Math.atan2(q, p);
  const b = Math.asin(s / r);
  // The zenith and the nadir lie in the band when |φ| ≤ the bound (sin δ = ±sin φ there).
  const endsInBand = Math.abs(p) <= s;
  let lo = endsInBand ? -90 : Infinity;
  let hi = endsInBand ? 90 : -Infinity;
  for (const x of [b, Math.PI - b, -b, b - Math.PI]) {
    for (const turn of [-2 * Math.PI, 0, 2 * Math.PI]) {
      const e = x + turn - theta;
      if (e < -Math.PI / 2 - 1e-12 || e > Math.PI / 2 + 1e-12) continue;
      if (!endsInBand) {
        lo = Math.min(lo, e / DEG);
        hi = Math.max(hi, e / DEG);
      }
    }
  }
  return [Math.max(-90, lo), Math.min(90, hi)];
}

export function sunEnvelope(latDeg: number): SunEnvelope {
  const lowDeg = new Float64Array(AZIMUTH_COUNT);
  const highDeg = new Float64Array(AZIMUTH_COUNT);
  for (let i = 0; i < AZIMUTH_COUNT; i++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k < SAMPLES_PER_BIN; k++) {
      const [eLo, eHi] = elevationRange(latDeg, (i + k / (SAMPLES_PER_BIN - 1)) * AZIMUTH_STEP_DEG);
      lo = Math.min(lo, eLo);
      hi = Math.max(hi, eHi);
    }
    // The upper edge rises with the geometric elevation, refraction's jump at 0° included.
    lowDeg[i] = upperEdgeDeg(apparentElevationDeg(lo)) - MARGIN_DEG;
    highDeg[i] = upperEdgeDeg(apparentElevationDeg(hi)) + MARGIN_DEG;
  }
  return { lowDeg, highDeg };
}
