/**
 * The horizon profile (HOR-1): per azimuth of a 0.25° grid, the horizon angle, with the bounds of
 * an incomplete horizon (DOM-25, HOR-6, HOR-7), and its value between grid azimuths (DOM-25).
 */
import { DEG } from '../geo';
import { maxReachSlope } from './reach';
import { MAX_DISTANCE_M } from './trace';

export const AZIMUTH_STEP_DEG = 0.25;
export const AZIMUTH_COUNT = 1440;
/** HOR-2: the eye above the ground. */
export const EYE_ABOVE_GROUND_M = 1.7;
/** HOR-2: the ground under the eye is interpolated at DEM zoom 14 (fallback of ELEV-4). */
export const EYE_ZOOM = 14;

export interface HorizonProfile {
  readonly groundM: number;
  readonly eyeM: number;
  readonly heightBoundM: number;
  /** Per grid azimuth: the angle, the lower bound when incomplete (HOR-6), degrees. */
  readonly lowerDeg: Float64Array;
  /** Per grid azimuth: the upper bound (HOR-7); equal to the angle where complete. */
  readonly upperDeg: Float64Array;
  /** Per grid azimuth: 1 where complete (DOM-25). */
  readonly complete: Uint8Array;
  /**
   * Per grid azimuth: 1 where it holds a value. A profile traced only at some azimuths (a case, an
   * agreement check) holds no others; reading one of those is a programming error.
   */
  readonly traced: Uint8Array;
  /**
   * Per grid azimuth: 1 where the ray stopped early because the rest of it cannot change whether
   * the sun is visible (HOR-5, ./sun-envelope.ts). The lower bound is then the angle of the terrain
   * traced, the upper bound that of a gap found on it; the sunshine is that of the full profile.
   */
  readonly clamped: Uint8Array;
}

/** The horizon at one azimuth (DOM-25). */
export interface HorizonValue {
  /** The horizon angle; its lower bound where incomplete. */
  readonly angleDeg: number;
  readonly lowerDeg: number;
  readonly upperDeg: number;
  readonly complete: boolean;
}

/** One grid azimuth's values from its ray: HOR-6's lower bound, HOR-7's upper bound. */
export function rayValue(maxSlope: number, gapM: number, eyeM: number, boundM: number): HorizonValue {
  const lower = Math.atan(maxSlope) / DEG;
  if (gapM === Infinity) return { angleDeg: lower, lowerDeg: lower, upperDeg: lower, complete: true };
  const upper = Math.atan(maxReachSlope(boundM - eyeM, gapM, MAX_DISTANCE_M)) / DEG;
  if (upper <= lower) return { angleDeg: lower, lowerDeg: lower, upperDeg: lower, complete: true };
  return { angleDeg: lower, lowerDeg: lower, upperDeg: upper, complete: false };
}

/** An empty profile, to be filled azimuth by azimuth. */
export function emptyProfile(groundM: number, eyeM: number, heightBoundM: number): HorizonProfile {
  return {
    groundM,
    eyeM,
    heightBoundM,
    lowerDeg: new Float64Array(AZIMUTH_COUNT),
    upperDeg: new Float64Array(AZIMUTH_COUNT),
    complete: new Uint8Array(AZIMUTH_COUNT),
    traced: new Uint8Array(AZIMUTH_COUNT),
    clamped: new Uint8Array(AZIMUTH_COUNT),
  };
}

export function setAzimuth(profile: HorizonProfile, index: number, value: HorizonValue): void {
  profile.lowerDeg[index] = value.lowerDeg;
  profile.upperDeg[index] = value.upperDeg;
  profile.complete[index] = value.complete ? 1 : 0;
  profile.traced[index] = 1;
}

/**
 * A complete profile with the same angle everywhere: the synthetic profile that a case may give
 * instead of terrain (README 3.4, TEST-4). Its ground and eye are unknown to it (NaN).
 */
export function uniformProfile(angleDeg: number): HorizonProfile {
  const p = emptyProfile(NaN, NaN, NaN);
  p.lowerDeg.fill(angleDeg);
  p.upperDeg.fill(angleDeg);
  p.complete.fill(1);
  p.traced.fill(1);
  return p;
}

/** The grid azimuth index of an azimuth, the next one, and the weight of the next one (0 at a grid azimuth). */
export function gridPosition(azimuthDeg: number): { i0: number; i1: number; f: number } {
  let k = azimuthDeg / AZIMUTH_STEP_DEG;
  k = ((k % AZIMUTH_COUNT) + AZIMUTH_COUNT) % AZIMUTH_COUNT;
  const i0 = Math.floor(k);
  const f = k - i0;
  return { i0: i0 % AZIMUTH_COUNT, i1: (i0 + 1) % AZIMUTH_COUNT, f };
}

/** The grid azimuths whose values DOM-25 uses at an azimuth: one at a grid azimuth, else two. */
export function gridAzimuthsAround(azimuthDeg: number): number[] {
  const { i0, i1, f } = gridPosition(azimuthDeg);
  return f === 0 ? [i0] : [i0, i1];
}

function valueAt(profile: HorizonProfile, i: number): HorizonValue {
  if (profile.traced[i] !== 1) throw new Error(`the profile holds no value at ${i * AZIMUTH_STEP_DEG}°`);
  const lower = profile.lowerDeg[i] as number;
  return {
    angleDeg: lower,
    lowerDeg: lower,
    upperDeg: profile.upperDeg[i] as number,
    complete: profile.complete[i] === 1,
  };
}

/**
 * DOM-25: at a grid azimuth its own values; between two (the last and 0° are neighbours) the angle
 * and the lower bound linearly, complete only if both are, the upper bound the larger of the two.
 */
export function horizonAt(profile: HorizonProfile, azimuthDeg: number): HorizonValue {
  const { i0, i1, f } = gridPosition(azimuthDeg);
  const a = valueAt(profile, i0);
  return f === 0 ? a : between(a, valueAt(profile, i1), f);
}

/** DOM-25 between two neighbouring grid azimuths, f of the way from a to b (0 < f < 1). */
export function between(a: HorizonValue, b: HorizonValue, f: number): HorizonValue {
  const lower = a.lowerDeg + (b.lowerDeg - a.lowerDeg) * f;
  const complete = a.complete && b.complete;
  // Where both neighbours are complete, the interpolated horizon is complete: its bounds are its angle.
  const upper = complete ? lower : Math.max(a.upperDeg, b.upperDeg);
  return { angleDeg: lower, lowerDeg: lower, upperDeg: upper, complete };
}
