// The horizon profile (HOR-1 to HOR-8, DOM-24, DOM-25): for every azimuth of the 0.25° grid, the
// largest elevation angle of the terrain seen from the eye, with the lower and upper bounds where
// terrain data is missing. Rays follow great circles from 5 m to 150 km; the terrain at distance d
// is read at the DEM zoom of HOR-4, at points half a pixel of that zoom apart (at the observer's
// latitude), exact every 32 points and interpolated linearly in Web Mercator in between. A ray
// stops once no terrain up to the height bound could rise above its running maximum, which leaves
// the result unchanged (HOR-5). Pure apart from awaiting the terrain's tile loads.

import { CURV, heightBound, mercY, pixelSizeM, toRad } from './geo';
import { NOT_LOADED, type Terrain } from './terrain';

/** Azimuths of the grid (HOR-1). */
export const GRID = 1440;
/** Grid step in degrees (HOR-1). */
export const GRID_STEP = 0.25;
/** Eye above the ground, metres (HOR-2). */
export const EYE_ABOVE_GROUND = 1.7;
/** Zoom of the eye's ground height (HOR-2). */
export const EYE_ZOOM = 14;
/** Nearest and farthest terrain considered, metres (HOR-4). */
export const MIN_DISTANCE = 5;
export const MAX_DISTANCE = 150_000;

/** The DEM zoom by distance (HOR-4): [from, to) with its zoom; the last band includes 150 km. */
export const BANDS: readonly { zoom: number; from: number; to: number }[] = [
  { zoom: 14, from: 5, to: 1_500 },
  { zoom: 12, from: 1_500, to: 6_000 },
  { zoom: 11, from: 6_000, to: 25_000 },
  { zoom: 10, from: 25_000, to: 150_000 },
];

/** Points between two exactly computed ray positions. */
const EXACT_EVERY = 32;

/** A horizon profile on the grid of HOR-1. Angles in degrees. */
export interface HorizonProfile {
  lat: number;
  lon: number;
  /** Ground height at the location (zoom 14 with the fallback of ELEV-4), metres. */
  ground: number;
  /** Eye height (HOR-2), metres. */
  eye: number;
  /** Height bound H of DOM-25 at the location, metres. */
  heightBound: number;
  /** Per grid azimuth: the horizon angle, or its lower bound where incomplete (HOR-6). */
  angle: Float32Array;
  /** Per grid azimuth: the upper bound (HOR-7); equal to the angle where complete. */
  upper: Float32Array;
  /** Per grid azimuth: 1 when complete. */
  complete: Uint8Array;
  /** Grid azimuths not traced because the sun never reaches them (HOR-5); they hold 90°. */
  skipped?: number[];
}

export interface HorizonStats {
  /** Terrain points evaluated. */
  samples: number;
  /** Time spent waiting for tile loads, ms. */
  loadMs: number;
  /** Number of load rounds. */
  loads: number;
}

export interface HorizonOptions {
  /** Compute only these grid indices; the others are left NaN (a partial profile). */
  indices?: number[];
  /** Aborts with an AbortError, also a load that waits for tiles (which are then no longer needed). */
  signal?: AbortSignal;
  /** Clock for the load timing (default performance.now). */
  now?: () => number;
  /** Trace every ray to 150 km without the early termination (for tests: the result is the same). */
  exhaustive?: boolean;
  /**
   * Trace every grid azimuth, also those the sun never reaches (HOR-5 lets a profile record
   * "always blocked" there instead). Default false: such azimuths hold 90°, complete, and are
   * listed in `skipped`.
   */
  allAzimuths?: boolean;
}

/** Largest declination of the sun from 1900 to 2100 (obliquity and nutation), with a margin, degrees. */
const MAX_DECLINATION = 23.5;
/** Margin of the skipped azimuths, degrees, beyond the grid neighbour that interpolation reads. */
const REACH_MARGIN = 0.5;

/**
 * The grid azimuths whose horizon can never matter (HOR-5): the sun is never in the two grid
 * intervals around them with its upper edge above the lowest horizon this eye can have (all
 * terrain at −1000 m out to 150 km), on any day of the year. A horizon of 90° (sun always blocked)
 * there gives the same sunshine as the full profile at every instant: wherever the sun can be
 * there, its upper edge lies at or below every possible horizon, i.e. the state is shade anyway.
 * Only for |latitude| ≥ 25°, away from the tropics; otherwise none.
 */
export function unreachedIndices(lat: number, eye: number): Set<number> {
  const out = new Set<number>();
  if (Math.abs(lat) < MAX_DECLINATION + 1.5) return out;
  const delta = eye + 1000;
  const dStar = Math.min(MAX_DISTANCE, Math.sqrt(delta / CURV));
  const lowest = Math.atan(-delta / dStar - CURV * dStar) * R2D; // the lowest possible horizon
  // Geometric elevation of the centre at which the upper edge reaches it (no refraction below 0°),
  // with a margin.
  const h = (lowest - 0.266 - 0.2) * (Math.PI / 180);
  const phi = Math.abs(lat) * (Math.PI / 180);
  const dec = MAX_DECLINATION * (Math.PI / 180);
  const c = (Math.sin(dec) - Math.sin(phi) * Math.sin(h)) / (Math.cos(phi) * Math.cos(h));
  if (c >= 1 || c <= -1) return out; // circumpolar at that elevation: every azimuth is reached
  // From the pole-ward direction, the sun never comes closer than `edge` degrees of azimuth.
  const edge = Math.acos(c) * R2D;
  const limit = edge - GRID_STEP - REACH_MARGIN;
  for (let i = 0; i < GRID; i++) {
    const az = i * GRID_STEP;
    const fromPole = lat > 0 ? Math.min(az, 360 - az) : Math.abs(180 - az);
    if (fromPole < limit) out.add(i);
  }
  return out;
}

interface BandSamples {
  zoom: number;
  dist: Float64Array;
  invD: Float64Array;
  drop: Float64Array;
}

/** The sample distances of each band (HOR-4): half a pixel of the band's zoom apart, from the band's start. */
export function bandSamples(lat: number): BandSamples[] {
  return BANDS.map((b, bi) => {
    const step = pixelSizeM(b.zoom, lat) / 2;
    const last = bi === BANDS.length - 1;
    const ds: number[] = [];
    for (let i = 0; ; i++) {
      const d = b.from + i * step;
      if (d >= b.to) break;
      ds.push(d);
    }
    if (last) ds.push(b.to);
    const dist = Float64Array.from(ds);
    return {
      zoom: b.zoom,
      dist,
      invD: dist.map((d) => 1 / d),
      drop: dist.map((d) => CURV * d * d),
    };
  });
}

/**
 * The largest tangent at which terrain no higher than H can appear at a distance d′ ≥ d (up to
 * 150 km) from an eye at `eye` (HOR-7): max of f(d′) = (H − eye) / d′ − CURV · d′.
 */
export function boundTangent(d: number, eye: number, h: number): number {
  let x = d;
  if (eye > h) {
    const star = Math.sqrt((eye - h) / CURV);
    if (star > x) x = Math.min(star, MAX_DISTANCE);
  }
  return (h - eye) / x - CURV * x;
}

const R2D = 180 / Math.PI;

class AbortError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

/**
 * Computes the horizon profile at a location (HOR-1 to HOR-8). Returns null when the ground height
 * at the location cannot be obtained (HOR-8).
 */
export async function computeProfile(
  terrain: Terrain,
  lat: number,
  lon: number,
  options: HorizonOptions = {},
  stats: HorizonStats = { samples: 0, loadMs: 0, loads: 0 },
): Promise<HorizonProfile | null> {
  const now = options.now ?? (() => performance.now());
  const load = async (keys: string[]) => {
    const t0 = now();
    await terrain.load(keys, options.signal);
    stats.loadMs += now() - t0;
    stats.loads++;
    if (options.signal?.aborted) throw new AbortError();
  };

  // The eye (HOR-2).
  if (terrain.usesTiles) {
    const keys = terrain.tilesFor(EYE_ZOOM, lat, lon);
    if (!keys.length) return null;
    await load(keys);
  }
  const ground = terrain.heightAt(EYE_ZOOM, lat, lon);
  if (ground === null) return null;
  const eye = ground + EYE_ABOVE_GROUND;
  const hb = heightBound(lat, lon);

  const angle = new Float32Array(GRID).fill(NaN);
  const upper = new Float32Array(GRID).fill(NaN);
  const complete = new Uint8Array(GRID);

  const bands = bandSamples(lat);
  const skipped = options.allAzimuths ? new Set<number>() : unreachedIndices(lat, eye);
  const indices = (options.indices ?? Array.from({ length: GRID }, (_, i) => i)).filter((i) => !skipped.has(i));
  for (const i of skipped) {
    angle[i] = 90;
    upper[i] = 90;
    complete[i] = 1;
  }
  const nr = indices.length;

  // Ray state.
  const band = new Int32Array(nr); // current band
  const pos = new Int32Array(nr); // next sample index within the band
  const maxT = new Float64Array(nr).fill(-Infinity);
  const gap = new Float64Array(nr).fill(Infinity);
  const done = new Uint8Array(nr);
  const sinA = new Float64Array(nr);
  const cosA = new Float64Array(nr);
  indices.forEach((gi, r) => {
    const a = toRad(gi * GRID_STEP);
    sinA[r] = Math.sin(a);
    cosA[r] = Math.cos(a);
  });

  const p1 = toRad(lat);
  const sp1 = Math.sin(p1);
  const cp1 = Math.cos(p1);
  const lon0 = lon;

  // Exact position at distance d on ray r, as normalized Web Mercator.
  const exact = (r: number, d: number, out: Float64Array, o: number) => {
    const delta = d / 6_371_000;
    const sd = Math.sin(delta);
    const cd = Math.cos(delta);
    const sp2 = sp1 * cd + cp1 * sd * cosA[r];
    const p2 = Math.asin(sp2 > 1 ? 1 : sp2 < -1 ? -1 : sp2);
    const dl = Math.atan2(sinA[r] * sd * cp1, cd - sp1 * sp2);
    out[o] = (lon0 + dl * R2D + 180) / 360;
    out[o + 1] = mercY(p2 * R2D);
  };

  const exhaustive = options.exhaustive === true;
  const skipMissing = typeof terrain.missingBetween === 'function';
  const ends = new Float64Array(4);
  const wanted = new Set<string>();
  const scratch = new Set<string>();
  let active = nr;

  const advance = (r: number): void => {
    let tMax = maxT[r];
    let g = gap[r];
    while (band[r] < bands.length) {
      const b = bands[band[r]];
      const n = b.dist.length;
      let i = pos[r];
      while (i < n) {
        // Segment [a, e] between exact positions.
        const a = i - (i % EXACT_EVERY);
        const e = Math.min(a + EXACT_EVERY, n - 1);
        if (i === a && !exhaustive) {
          // Exact early termination (HOR-5): nothing farther can rise above the running maximum.
          if (boundTangent(b.dist[i], eye, hb) <= tMax) {
            maxT[r] = tMax;
            gap[r] = g;
            done[r] = 1;
            band[r] = bands.length;
            return;
          }
        }
        exact(r, b.dist[a], ends, 0);
        if (e > a) exact(r, b.dist[e], ends, 2);
        else {
          ends[2] = ends[0];
          ends[3] = ends[1];
        }
        const da = b.dist[a];
        const span = e > a ? b.dist[e] - da : 1;
        const dmx = ends[2] - ends[0];
        const dmy = ends[3] - ends[1];
        const stop = e === n - 1 ? n : e;
        if (i === a && skipMissing && terrain.missingBetween!(b.zoom, ends[0], ends[1], ends[2], ends[3])) {
          // Every point of the segment is missing (HOR-6): the nearest gap is its first point.
          stats.samples += stop - i;
          if (da < g) g = da;
          i = stop;
          continue;
        }
        for (; i < stop; i++) {
          const f = (b.dist[i] - da) / span;
          const h = terrain.heightAtMerc(b.zoom, ends[0] + dmx * f, ends[1] + dmy * f, scratch);
          if (h === NOT_LOADED) {
            // Before asking for a tile, the exact stop test at this very point (HOR-5): a ray that
            // can stop here never reads the tile.
            if (!exhaustive && boundTangent(b.dist[i], eye, hb) <= tMax) {
              scratch.clear();
              maxT[r] = tMax;
              gap[r] = g;
              done[r] = 1;
              band[r] = bands.length;
              return;
            }
            for (const k of scratch) wanted.add(k);
            scratch.clear();
            pos[r] = i;
            maxT[r] = tMax;
            gap[r] = g;
            return;
          }
          stats.samples++;
          if (h !== h) {
            // Missing (HOR-6): the ray continues; the nearest gap gives the upper bound.
            if (b.dist[i] < g) g = b.dist[i];
            continue;
          }
          const t = (h - eye - b.drop[i]) * b.invD[i];
          if (t > tMax) tMax = t;
        }
      }
      band[r]++;
      pos[r] = 0;
    }
    maxT[r] = tMax;
    gap[r] = g;
    done[r] = 1;
  };

  const loadedKeys = new Set<string>();
  while (active > 0) {
    if (options.signal?.aborted) throw new AbortError();
    active = 0;
    for (let r = 0; r < nr; r++) {
      if (done[r]) continue;
      advance(r);
      if (!done[r]) active++;
    }
    if (active > 0) {
      const keys = [...wanted];
      wanted.clear();
      for (const k of keys) {
        if (loadedKeys.has(k)) throw new Error(`tile ${k} still not loaded after its load`);
        loadedKeys.add(k);
      }
      await load(keys);
    }
  }

  indices.forEach((gi, r) => {
    const lowerT = maxT[r];
    const lowerDeg = lowerT === -Infinity ? -90 : Math.atan(lowerT) * R2D;
    if (gap[r] === Infinity) {
      angle[gi] = lowerDeg;
      upper[gi] = lowerDeg;
      complete[gi] = 1;
      return;
    }
    const upT = boundTangent(gap[r], eye, hb);
    if (upT <= lowerT) {
      angle[gi] = lowerDeg;
      upper[gi] = lowerDeg;
      complete[gi] = 1;
    } else {
      angle[gi] = lowerDeg;
      upper[gi] = Math.atan(upT) * R2D;
      complete[gi] = 0;
    }
  });

  return { lat, lon, ground, eye, heightBound: hb, angle, upper, complete, skipped: [...skipped].sort((a, b) => a - b) };
}

/** A complete profile with the same angle at every grid azimuth (a synthetic horizon, REF-21). */
export function constantProfile(lat: number, lon: number, angleDeg: number, ground = 0): HorizonProfile {
  return {
    lat,
    lon,
    ground,
    eye: ground + EYE_ABOVE_GROUND,
    heightBound: heightBound(lat, lon),
    angle: new Float32Array(GRID).fill(angleDeg),
    upper: new Float32Array(GRID).fill(angleDeg),
    complete: new Uint8Array(GRID).fill(1),
  };
}
