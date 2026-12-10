/**
 * The horizon profile of a location (HOR-1 to HOR-8): the ground and eye (HOR-2), one ray per grid
 * azimuth, and HOR-5's early stop where the sun's visibility cannot depend on the rest of a ray.
 *
 * The early stop ("year clamp" of C.2) in its exact form: a ray may stop once the sun, at every
 * position it takes over the years in the bins on both sides of its azimuth (./sun-envelope.ts),
 * is below its running maximum (always blocked) or above anything the rest of the ray could show
 * (never blocked). That alone is not enough, because DOM-25 interpolates between neighbouring grid
 * azimuths: so each bin is then checked with both of its rays, the angle of a ray that stopped
 * early taken as unknown between its running maximum and the highest terrain that could follow
 * it. Where a sun position of the bin falls in that uncertainty, the rays that stopped early are
 * traced again to their exact end. Every sunshine state of the sun (PSUN-2) is then the one of the
 * full profile, and no horizon value at an angle the sun can take at its azimuth changes.
 */
import { DEG } from '../geo';
import { groundAt } from '../elevation/ground';
import type { HeightField } from '../ports/height-field';
import { heightBound } from './height-bound';
import {
  AZIMUTH_COUNT,
  AZIMUTH_STEP_DEG,
  EYE_ABOVE_GROUND_M,
  EYE_ZOOM,
  emptyProfile,
  rayValue,
  setAzimuth,
  type HorizonProfile,
} from './profile';
import { maxReachSlope } from './reach';
import { sunEnvelope, type SunEnvelope } from './sun-envelope';
import { MAX_DISTANCE_M, traceRays, type Observer, type Ray, type RayOutcome, type RayStops } from './trace';

export interface ProfileOptions {
  /** The grid azimuth indices to trace (0 … 1439); all of them when absent. */
  readonly azimuths?: readonly number[];
  /**
   * Stop rays early where the sun of the app's model cannot be seen differently (HOR-5). Only for
   * a full profile used with that sun: a profile for another sun (a test's synthetic or overridden
   * sun) must be traced in full.
   */
  readonly yearClamp?: boolean;
  readonly signal?: AbortSignal;
}

/** The profile of a location; undefined when its ground height is unknown (HOR-8). */
export async function computeProfile(
  field: HeightField,
  at: { readonly lat: number; readonly lon: number },
  options: ProfileOptions = {},
): Promise<HorizonProfile | undefined> {
  const ground = await groundAt(field, at.lat, at.lon, EYE_ZOOM, options.signal);
  if (Number.isNaN(ground)) return undefined;
  const observer: Observer = {
    lat: at.lat,
    lon: at.lon,
    eyeM: ground + EYE_ABOVE_GROUND_M,
    boundM: heightBound(at.lat, at.lon),
  };
  const profile = emptyProfile(ground, observer.eyeM, observer.boundM);
  const indices = options.azimuths ?? Array.from({ length: AZIMUTH_COUNT }, (_, i) => i);
  const rays: Ray[] = indices.map((i) => ({ observer: 0, azimuthDeg: i * AZIMUTH_STEP_DEG }));
  if (options.yearClamp !== true || options.azimuths !== undefined) {
    const outcome = await traceRays(field, [observer], rays, options.signal);
    indices.forEach((i, r) => setAzimuth(profile, i, exactValue(outcome, r, observer)));
    return profile;
  }

  const envelope = sunEnvelope(at.lat);
  const outcome = await traceRays(field, [observer], rays, options.signal, rayStops(envelope));
  const ranges = rangesOf(outcome, observer);
  const again = undecided(outcome, ranges, envelope);
  if (again.length > 0) {
    const exact = await traceRays(
      field,
      [observer],
      again.map((i) => ({ observer: 0, azimuthDeg: i * AZIMUTH_STEP_DEG })),
      options.signal,
    );
    again.forEach((i, k) => {
      outcome.maxSlope[i] = exact.maxSlope[k] as number;
      outcome.gapM[i] = exact.gapM[k] as number;
      outcome.early[i] = 0;
    });
  }
  for (let i = 0; i < AZIMUTH_COUNT; i++) {
    if (outcome.early[i] === 0) {
      setAzimuth(profile, i, exactValue(outcome, i, observer));
      continue;
    }
    // HOR-5: what the traced part shows. A gap on it is the nearest gap, so its bound is exact.
    setAzimuth(
      profile,
      i,
      rayValue(outcome.maxSlope[i] as number, outcome.gapM[i] as number, observer.eyeM, observer.boundM),
    );
    profile.clamped[i] = 1;
  }
  return profile;
}

function exactValue(outcome: RayOutcome, r: number, observer: Observer) {
  return rayValue(outcome.maxSlope[r] as number, outcome.gapM[r] as number, observer.eyeM, observer.boundM);
}

/** The tangent of an angle in degrees, ±∞ at and beyond ±90°. */
function slopeOfDeg(deg: number): number {
  if (deg >= 90) return Infinity;
  if (deg <= -90) return -Infinity;
  return Math.tan(deg * DEG);
}

/** Ray i's thresholds from the bins i − 1 and i on its two sides. */
function rayStops(envelope: SunEnvelope): RayStops {
  const blockedSlope = new Float64Array(AZIMUTH_COUNT);
  const clearSlope = new Float64Array(AZIMUTH_COUNT);
  for (let i = 0; i < AZIMUTH_COUNT; i++) {
    const before = (i + AZIMUTH_COUNT - 1) % AZIMUTH_COUNT;
    blockedSlope[i] = slopeOfDeg(Math.max(envelope.highDeg[before] as number, envelope.highDeg[i] as number));
    clearSlope[i] = slopeOfDeg(Math.min(envelope.lowDeg[before] as number, envelope.lowDeg[i] as number));
  }
  return { blockedSlope, clearSlope };
}

/**
 * Per ray, in degrees: the lowest value its lower bound can have and the highest value its upper
 * bound (or angle) can have. Equal to its values where it ran to its exact end.
 */
function rangesOf(outcome: RayOutcome, observer: Observer): { low: Float64Array; high: Float64Array } {
  const low = new Float64Array(AZIMUTH_COUNT);
  const high = new Float64Array(AZIMUTH_COUNT);
  const reachA = observer.boundM - observer.eyeM;
  for (let i = 0; i < AZIMUTH_COUNT; i++) {
    const v = exactValue(outcome, i, observer);
    low[i] = v.lowerDeg;
    high[i] = v.upperDeg;
    if (outcome.early[i] === 1) {
      const gap = outcome.gapM[i] as number;
      const beyond = gap < Infinity ? maxReachSlope(reachA, gap, MAX_DISTANCE_M) : (outcome.reachSlope[i] as number);
      high[i] = Math.max(v.upperDeg, Math.atan(Math.max(outcome.maxSlope[i] as number, beyond)) / DEG);
    }
  }
  return { low, high };
}

/**
 * The rays stopped early that a sun position can tell apart: per bin with such a ray, the states
 * at an upper edge e are the same for every value the two rays can have unless lowest lower bound
 * < e ≤ highest upper bound, for some e the sun takes in the bin.
 */
function undecided(
  outcome: RayOutcome,
  ranges: { low: Float64Array; high: Float64Array },
  envelope: SunEnvelope,
): number[] {
  const again = new Set<number>();
  for (let i = 0; i < AZIMUTH_COUNT; i++) {
    const j = (i + 1) % AZIMUTH_COUNT;
    if (outcome.early[i] === 0 && outcome.early[j] === 0) continue;
    const low = Math.min(ranges.low[i] as number, ranges.low[j] as number);
    const high = Math.max(ranges.high[i] as number, ranges.high[j] as number);
    if (low < high && (envelope.highDeg[i] as number) > low && (envelope.lowDeg[i] as number) <= high) {
      if (outcome.early[i] === 1) again.add(i);
      if (outcome.early[j] === 1) again.add(j);
    }
  }
  return [...again].sort((a, b) => a - b);
}
