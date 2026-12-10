/**
 * The point tracer of the terrain horizon (HOR-1 to HOR-7): rays along great circles (DOM-3) from
 * observers' eyes, terrain from 5 m to 150 km with the zoom of HOR-4 for each distance, points half
 * a pixel of that zoom apart at the observer's latitude (the last band ends with a point at
 * 150 km), missing points recorded (HOR-6) and passed.
 *
 * Every ray stops exactly once no terrain up to the observer's height bound H at any further
 * distance could rise above its running maximum (Appendix C.2): the result is the one the full ray
 * gives. Positions are exact every 32 points and interpolated linearly in between (C.2).
 *
 * Tiles are read only where a ray's points read them: all rays advance until each is finished or
 * needs a tile not yet loaded; those tiles are then loaded together and the waiting rays resume.
 * So a ray that stops early never causes a read of the tiles beyond its stop (PERF-18).
 */
import { CURVATURE_PER_M, DEG, EARTH_RADIUS_M } from '../geo';
import type { HeightField, HeightSampler } from '../ports/height-field';
import { maxReachSlope } from './reach';

/** HOR-4: the DEM zoom of each distance band. */
export interface Band {
  readonly zoom: number;
  readonly from: number;
  readonly to: number;
}

export const MIN_DISTANCE_M = 5;
export const MAX_DISTANCE_M = 150_000;

export const HORIZON_BANDS: readonly Band[] = [
  { zoom: 14, from: MIN_DISTANCE_M, to: 1_500 },
  { zoom: 12, from: 1_500, to: 6_000 },
  { zoom: 11, from: 6_000, to: 25_000 },
  { zoom: 10, from: 25_000, to: MAX_DISTANCE_M },
];

/** Exact positions every this many points (C.2). */
export const ANCHOR_EVERY = 32;

export interface Observer {
  readonly lat: number;
  readonly lon: number;
  /** h_eye of HOR-2, metres. */
  readonly eyeM: number;
  /** H of DOM-25 at the observer, metres. */
  readonly boundM: number;
}

export interface Ray {
  /** Index into the observers. */
  readonly observer: number;
  readonly azimuthDeg: number;
}

export interface RayOutcome {
  /** Per ray: the largest tangent of the elevation angle of the available points; −∞ if none. */
  readonly maxSlope: Float64Array;
  /** Per ray: the distance of the nearest missing point (HOR-7's d_gap); +∞ if none. */
  readonly gapM: Float64Array;
  /** Per ray: 1 where it stopped at one of `RayStops`' thresholds rather than at its exact end. */
  readonly early: Uint8Array;
  /**
   * Per ray stopped early: the largest tangent at which terrain up to H beyond its stop could
   * appear; the angle and the bounds lie between the running maximum and this.
   */
  readonly reachSlope: Float64Array;
}

/**
 * HOR-5's early stop: per ray, thresholds beyond which the rest of the ray cannot change whether
 * the sun is visible (./sun-envelope.ts). Rays are checked against them every 32 points.
 */
export interface RayStops {
  /** Stop once the running maximum tangent reaches this: the sun is always below the horizon. */
  readonly blockedSlope: Float64Array;
  /** Stop once no terrain further on, nor a gap, can reach this tangent: the sun is always above. */
  readonly clearSlope: Float64Array;
}

/** Half a pixel of DEM zoom n at latitude φ (HOR-4, ELEV-3). */
export function halfPixelM(lat: number, zoom: number, tileSize: number): number {
  return (Math.PI * EARTH_RADIUS_M * Math.cos(lat * DEG)) / (tileSize * 2 ** zoom);
}

/** The number of points from + j · step below `to` (j ≥ 0). */
export function pointsBelow(from: number, step: number, to: number): number {
  if (!(to > from)) return 0;
  let c = Math.ceil((to - from) / step);
  while (c > 0 && from + (c - 1) * step >= to) c--;
  while (from + c * step < to) c++;
  return c;
}

/** Per ray: the great circle's constants, the observer's numbers and where the ray stands. */
interface RayState {
  readonly lon0: number;
  readonly sinLat0: number;
  readonly cosLat0: number;
  readonly sinAz: number;
  readonly cosAz: number;
  readonly eye: number;
  /** H − h_eye. */
  readonly reachA: number;
  /** Per band: the spacing and the number of regular points. */
  readonly steps: Float64Array;
  readonly counts: Int32Array;
  band: number;
  /** The next point of the band; counts[band] stands for the 150 km end point of the last band. */
  j: number;
}

const WAITING = 0;
const DONE = 1;

/**
 * Writes the global pixel coordinates at distance d along the ray into out[0], out[1]. The
 * longitude stays continuous across the 180° meridian; the samplers wrap columns.
 */
function positionAt(g: RayState, d: number, pixels: number, out: Float64Array): void {
  const delta = d / EARTH_RADIUS_M;
  const sinD = Math.sin(delta);
  const cosD = Math.cos(delta);
  const sinLat = g.sinLat0 * cosD + g.cosLat0 * sinD * g.cosAz;
  const dLon = Math.atan2(g.sinAz * sinD * g.cosLat0, cosD - g.sinLat0 * sinLat);
  out[0] = ((g.lon0 + dLon / DEG + 180) / 360) * pixels - 0.5;
  out[1] = (0.5 - Math.atanh(sinLat) / (2 * Math.PI)) * pixels - 0.5;
}

export async function traceRays(
  field: HeightField,
  observers: readonly Observer[],
  rays: readonly Ray[],
  signal?: AbortSignal,
  stops?: RayStops,
): Promise<RayOutcome> {
  const count = rays.length;
  const maxSlope = new Float64Array(count).fill(-Infinity);
  const gapM = new Float64Array(count).fill(Infinity);
  const early = new Uint8Array(count);
  const reachSlope = new Float64Array(count).fill(NaN);
  const states: RayState[] = rays.map((r) => {
    const o = observers[r.observer] as Observer;
    const az = r.azimuthDeg * DEG;
    const steps = new Float64Array(HORIZON_BANDS.length);
    const counts = new Int32Array(HORIZON_BANDS.length);
    HORIZON_BANDS.forEach((b, i) => {
      steps[i] = halfPixelM(o.lat, b.zoom, field.tileSize);
      counts[i] = pointsBelow(b.from, steps[i], b.to);
    });
    return {
      lon0: o.lon,
      sinLat0: Math.sin(o.lat * DEG),
      cosLat0: Math.cos(o.lat * DEG),
      sinAz: Math.sin(az),
      cosAz: Math.cos(az),
      eye: o.eyeM,
      reachA: o.boundM - o.eyeM,
      steps,
      counts,
      band: 0,
      j: 0,
    };
  });
  const samplers = HORIZON_BANDS.map((b) => field.sampler(b.zoom));
  const tracer = new Tracer(field, samplers, maxSlope, gapM, early, reachSlope, stops);
  let waiting = states.map((_, i) => i);
  while (waiting.length > 0) {
    const next: number[] = [];
    for (const r of waiting) if (tracer.run(states[r] as RayState, r) === WAITING) next.push(r);
    for (const [zoom, tiles] of tracer.takeNeeds()) await field.load(zoom, tiles, signal);
    signal?.throwIfAborted();
    waiting = next;
  }
  return { maxSlope, gapM, early, reachSlope };
}

class Tracer {
  private readonly a = new Float64Array(2);
  private readonly b = new Float64Array(2);
  private needs = new Map<number, Set<number>>();

  constructor(
    private readonly field: HeightField,
    private readonly samplers: readonly HeightSampler[],
    private readonly maxSlopes: Float64Array,
    private readonly gaps: Float64Array,
    private readonly early: Uint8Array,
    private readonly reachSlopes: Float64Array,
    private readonly stops: RayStops | undefined,
  ) {}

  /**
   * Whether ray r may stop here by `stops` (checked only at segment starts, so that where a ray
   * stops does not depend on which tiles were already loaded).
   */
  private stopsEarly(r: number, ms: number, gap: number, reach: number, reachA: number): boolean {
    const stops = this.stops;
    if (stops === undefined) return false;
    let stop = ms >= (stops.blockedSlope[r] as number);
    if (!stop) {
      const upper = Math.max(ms, gap < Infinity ? maxReachSlope(reachA, gap, MAX_DISTANCE_M) : reach);
      stop = upper < (stops.clearSlope[r] as number);
    }
    if (stop) {
      this.early[r] = 1;
      this.reachSlopes[r] = reach;
    }
    return stop;
  }

  takeNeeds(): Map<number, Set<number>> {
    const n = this.needs;
    this.needs = new Map();
    return n;
  }

  /** Advances a ray until it is finished or needs a tile that is not loaded. */
  run(g: RayState, r: number): number {
    const a = this.a;
    const b = this.b;
    const eye = g.eye;
    const reachA = g.reachA;
    let ms = this.maxSlopes[r] as number;
    let gap = this.gaps[r] as number;
    let result = DONE;
    bands: for (; g.band < HORIZON_BANDS.length; g.band++, g.j = 0) {
      const band = HORIZON_BANDS[g.band] as Band;
      const sampler = this.samplers[g.band] as HeightSampler;
      const pixels = this.field.tileSize * 2 ** band.zoom;
      const step = g.steps[g.band] as number;
      const last = (g.counts[g.band] as number) - 1;
      const from = band.from;
      while (g.j <= last) {
        // Anchors stay at multiples of ANCHOR_EVERY from the band's start, so that a ray resumed
        // within a segment interpolates the same positions as one traced without waiting.
        const jS = g.j;
        const jA = jS - (jS % ANCHOR_EVERY);
        const reach = maxReachSlope(reachA, from + jS * step, MAX_DISTANCE_M);
        if (ms >= reach) break bands;
        if (jS === jA && this.stopsEarly(r, ms, gap, reach, reachA)) break bands;
        const jB = Math.min(jA + ANCHOR_EVERY, last);
        const jEnd = jB === last ? last : jB - 1;
        positionAt(g, from + jA * step, pixels, a);
        positionAt(g, from + jB * step, pixels, b);
        const ax = a[0] as number;
        const ay = a[1] as number;
        const dx = (b[0] as number) - ax;
        const dy = (b[1] as number) - ay;
        const inv = jB > jA ? 1 / (jB - jA) : 0;
        // A segment whose tiles are not all loaded is walked point by point: each point first
        // checks the early termination, so a ray requests only the tiles of points it evaluates.
        const walk = this.field.tiled && !this.loaded(band.zoom, ax, ay, dx, dy, inv, jS, jEnd);
        for (let j = jS; j <= jEnd; j++) {
          const t = (j - jA) * inv;
          const x = ax + dx * t;
          const y = ay + dy * t;
          const d = from + j * step;
          if (walk) {
            if (ms >= maxReachSlope(reachA, d, MAX_DISTANCE_M)) {
              g.j = j;
              break bands;
            }
            if (!this.pointLoaded(band.zoom, x, y)) {
              g.j = j;
              result = WAITING;
              break bands;
            }
          }
          const h = sampler.at(x, y);
          if (h !== h) {
            if (d < gap) gap = d;
            continue;
          }
          const s = (h - eye - CURVATURE_PER_M * d * d) / d;
          if (s > ms) ms = s;
        }
        g.j = jEnd + 1;
      }
      if (band.to === MAX_DISTANCE_M && g.j === last + 1) {
        // The last band ends with a point at 150 km.
        const d = MAX_DISTANCE_M;
        if (ms >= maxReachSlope(reachA, d, MAX_DISTANCE_M)) break;
        positionAt(g, d, pixels, a);
        if (this.field.tiled && !this.pointLoaded(band.zoom, a[0] as number, a[1] as number)) {
          result = WAITING;
          break;
        }
        const h = sampler.at(a[0] as number, a[1] as number);
        if (h !== h) {
          if (d < gap) gap = d;
        } else {
          const s = (h - eye - CURVATURE_PER_M * d * d) / d;
          if (s > ms) ms = s;
        }
        g.j++;
      }
    }
    this.maxSlopes[r] = ms;
    this.gaps[r] = gap;
    return result;
  }

  /**
   * Whether every tile that the points jS … jEnd of a segment read is loaded. Most segments lie
   * within one tile; otherwise the points are walked to find the tiles their four pixels lie in.
   */
  private loaded(
    zoom: number,
    ax: number,
    ay: number,
    dx: number,
    dy: number,
    inv: number,
    jS: number,
    jEnd: number,
  ): boolean {
    const field = this.field;
    const size = field.tileSize;
    const across = 2 ** zoom;
    const rows = size * across;
    const jA = jS - (jS % ANCHOR_EVERY);
    const t0 = (jS - jA) * inv;
    const t1 = (jEnd - jA) * inv;
    const x0 = Math.floor(Math.min(ax + dx * t0, ax + dx * t1));
    const x1 = Math.floor(Math.max(ax + dx * t0, ax + dx * t1)) + 1;
    const y0 = Math.max(0, Math.floor(Math.min(ay + dy * t0, ay + dy * t1)));
    const y1 = Math.min(rows - 1, Math.floor(Math.max(ay + dy * t0, ay + dy * t1)) + 1);
    if (y0 > y1) return true;
    const tx0 = Math.floor(x0 / size);
    const ty0 = Math.floor(y0 / size);
    if (tx0 === Math.floor(x1 / size) && ty0 === Math.floor(y1 / size)) {
      return field.has(zoom, ty0 * across + (((tx0 % across) + across) % across));
    }
    for (let j = jS; j <= jEnd; j++) {
      const t = (j - jA) * inv;
      if (!this.pointLoaded(zoom, ax + dx * t, ay + dy * t, false)) return false;
    }
    return true;
  }

  /** Whether the tiles of a point's four pixels are loaded; if not, notes them when asked to. */
  private pointLoaded(zoom: number, x: number, y: number, note = true): boolean {
    const field = this.field;
    const size = field.tileSize;
    const across = 2 ** zoom;
    const i = Math.floor(x);
    const k = Math.floor(y);
    if (k < 0 || k >= size * across - 1) return true;
    let ok = true;
    for (let di = 0; di <= 1; di++) {
      for (let dk = 0; dk <= 1; dk++) {
        const tx = Math.floor((i + di) / size);
        const index = Math.floor((k + dk) / size) * across + (((tx % across) + across) % across);
        if (!field.has(zoom, index)) {
          if (!note) return false;
          this.need(zoom, index);
          ok = false;
        }
      }
    }
    return ok;
  }

  private need(zoom: number, index: number): void {
    let set = this.needs.get(zoom);
    if (set === undefined) this.needs.set(zoom, (set = new Set()));
    set.add(index);
  }
}
