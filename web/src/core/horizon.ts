// The horizon of a point (TERR-4, TERR-5; D4.2).
//
// For each traced azimuth a ray follows the great circle from the observer (EARTH-3) and samples the
// terrain at the zooms of TERR-4's table: 14 below 1.5 km, 12 to 6 km, 11 to 25 km, 10 to 150 km. The
// samples are one pixel of their zoom apart, measured at the observer's latitude, from 5 m out; the
// last one lies at 150 km. Each keeps the largest slope (h − h_eye − d²(1 − k)/(2R)) / d of the terrain
// that is available (the angle, or TERR-5's lower bound), and the largest slope that terrain rising to
// the height bound H could reach where data is missing (TERR-5's upper bound).
//
// A ray stops once no terrain up to H at any farther distance could rise above its largest angle:
// nothing it could still find would change its angle, its upper bound or its completeness, so the
// result is the full profile's (TERR-4).
//
// In a tile that is unavailable (Terrain.unavailable) every sample is unknown and can only raise the
// upper bound, which falls with the distance: once nothing farther can reach above the ray's upper
// bound, the ray passes over the rest of that tile at once. The bounds are those of reading each
// sample, and a horizon with tiles unavailable takes no longer than the complete one (BUDGET-4).
//
// Tiles: a ray pauses at the first sample that needs a tile it has not been given. When every ray
// has paused or stopped, the tiles they wait for are ensured in one batch, in the order in which the
// rays (by azimuth) met them, and the rays go on. So a horizon asks for no tile it does not read,
// yields to its caller only at `terrain.ensure`, and can be aborted between batches. One azimuth is
// traced by the same code whether alone or among 1440 (D6.1).

import { MAX_LATITUDE } from './earth.ts';
import { demPixel, elevationTiles, type Terrain, TileNotEnsuredError } from './terrain.ts';
import type { LatLon, TileKey } from './types.ts';

export const HORIZON_AZIMUTHS = 1440;

/**
 * angles[i] is the horizon at azimuth i * 0.25 degrees; NaN where TERR-5 leaves it unknown.
 *
 * Where a direction is incomplete (TERR-5), angles[i] is its lower bound, the largest angle of the
 * terrain that is available (−90 where none is), and `upper[i]` its upper bound; a direction is
 * complete where `upper` is absent or upper[i] <= angles[i]. Every angle is NaN where there is no
 * horizon (the ground at the position is unknown) and at azimuths that were not traced.
 */
export interface Horizon {
  readonly angles: Float32Array;
  /** TERR-5's upper bounds, where some direction is incomplete; equal to the angle where complete. */
  readonly upper?: Float32Array;
  /** h_eye: the ground height at the position, read at zoom 14 (TERR-4); NaN where it is unknown. */
  readonly eye?: number;
}

export interface HorizonOptions {
  /** Only these indices of the grid are traced (the case kind horizon with single azimuths); default all. */
  readonly azimuthIndices?: readonly number[];
  readonly signal?: AbortSignal;
}

/** The horizon in one direction, by TERR-4 and TERR-5. */
export interface HorizonBounds {
  /** The angle where complete; else the lower bound. NaN without a horizon. */
  readonly lower: number;
  /** The upper bound; equal to `lower` where complete. */
  readonly upper: number;
  readonly complete: boolean;
}

const RAD = Math.PI / 180;
/** EARTH-3. */
const EARTH_RADIUS_M = 6_371_000;
const REFRACTION_K = 0.13;
/** The drop of the line of sight over d is CURVE · d² (EARTH-3). */
const CURVE = (1 - REFRACTION_K) / (2 * EARTH_RADIUS_M);
const GRID_DEG = 360 / HORIZON_AZIMUTHS;
/** TERR-4: distances and zooms. */
const NEAREST_M = 5;
const FARTHEST_M = 150_000;
const BANDS = [
  { zoom: 14, from: NEAREST_M, to: 1_500 },
  { zoom: 12, from: 1_500, to: 6_000 },
  { zoom: 11, from: 6_000, to: 25_000 },
  { zoom: 10, from: 25_000, to: FARTHEST_M },
] as const;
/** Lines of samples per pixel: a ray samples where it crosses a column or row of pixel centres and,
 *  at zoom 14, also halfway between them, where ground close to the observer can peak inside a pixel.
 *  Measured at ten places of spec/testdata against lines every 1/8 px: within 0.05° at every azimuth. */
const LINES_PER_PX: Readonly<Record<number, number>> = { 14: 2, 12: 1, 11: 1, 10: 1 };
const EYE_ZOOM = 14;
/** Exact positions on the great circle every this many pixels of the band's zoom; between them the
 *  ray is straight in pixel coordinates (it deviates from the great circle by far less than a pixel). */
const ANCHOR_PX = 32;
/** TERR-5's height bounds. */
const H_EUROPE_M = 4810;
const H_ELSEWHERE_M = 8849;
const TILE_PX = 512;
const SIN_MAX_LATITUDE = Math.sin(MAX_LATITUDE * RAD);
/** How far inside an unavailable tile's border, in pixels, a ray stops passing over its samples: far more
 *  than the rounding of a sample's position, so that no sample it passes over lies outside the tile. */
const PASS_MARGIN_PX = 1e-6;

/** TERR-5: the height bound H at a position: 4810 m within 35–72° N and 25° W–35° E (bounds included), else 8849 m. */
export function heightBound(p: LatLon): number {
  const lon = ((((p.lon + 180) % 360) + 360) % 360) - 180;
  return p.lat >= 35 && p.lat <= 72 && lon >= -25 && lon <= 35 ? H_EUROPE_M : H_ELSEWHERE_M;
}

/**
 * The segments of a ray, shared by every ray of an observer: segment s runs from distance at[s] up to,
 * not including, at[s + 1], on DEM zoom zoom[s]. The last one is the single point at 150 km.
 */
interface Plan {
  readonly at: Float64Array;
  readonly zoom: Uint8Array;
  /** sin and cos of d / R, the angle at the earth's centre, at each segment's start (EARTH-3). */
  readonly sinDelta: Float64Array;
  readonly cosDelta: Float64Array;
}

function planFor(lat: number): Plan {
  const at: number[] = [];
  const zoom: number[] = [];
  const metresPerRadian = EARTH_RADIUS_M * Math.max(Math.cos(lat * RAD), 1e-3);
  for (const band of BANDS) {
    const step = (ANCHOR_PX * 2 * Math.PI * metresPerRadian) / (TILE_PX * 2 ** band.zoom);
    for (let k = 0; band.from + k * step < band.to; k++) {
      at.push(band.from + k * step);
      zoom.push(band.zoom);
    }
  }
  at.push(FARTHEST_M);
  zoom.push(BANDS[3].zoom);
  return {
    at: Float64Array.from(at),
    zoom: Uint8Array.from(zoom),
    sinDelta: Float64Array.from(at, (d) => Math.sin(d / EARTH_RADIUS_M)),
    cosDelta: Float64Array.from(at, (d) => Math.cos(d / EARTH_RADIUS_M)),
  };
}

/**
 * The state of one ray between batches. Within a segment the ray samples at the segment's start and
 * wherever it crosses a line of pixel centres (a whole column or row of TERR-1's global pixel
 * coordinates): the bilinear terrain has its creases there, so its largest angles lie there or close
 * to them.
 */
interface Ray {
  readonly index: number;
  readonly sinAz: number;
  readonly cosAz: number;
  /** The current segment, −1 before the first. */
  segment: number;
  /** Its start and end distance, and the end's exact position (u, v: Web Mercator as a fraction of the world). */
  dA: number;
  dB: number;
  /** The pixel position at the segment's start and its change per metre, on the segment's zoom. */
  xA: number;
  yA: number;
  ax: number;
  ay: number;
  /** The next sample: the segment's start, or the nearer of the next column and the next row crossing. */
  atStart: boolean;
  nextX: number;
  nextY: number;
  /** Metres between two column or two row crossings. */
  stepX: number;
  stepY: number;
  /** Scratch: the last exact position computed, and the exact position at the current segment's end. */
  atU: number;
  atV: number;
  endU: number;
  endV: number;
  /** The tile that the last read sample's four pixels lay in, once it was known ready. */
  okCode: number;
  /** That tile is unavailable: every height in it is unknown (Terrain.unavailable). */
  okNone: boolean;
  lower: number;
  upper: number;
  done: boolean;
}

const codeOf = (z: number, x: number, y: number): number => (z * 16384 + y) * 16384 + x;

/** Collects the tiles that paused rays wait for, in the order in which they were met. */
class Needs {
  readonly keys: TileKey[] = [];
  readonly codes = new Set<number>();
  add(z: number, x: number, y: number): void {
    const c = codeOf(z, x, y);
    if (this.codes.has(c)) return;
    this.codes.add(c);
    this.keys.push({ z, x, y });
  }
}

class Tracer {
  readonly #terrain: Terrain;
  readonly #plan: Plan;
  readonly #sinLat: number;
  readonly #cosLat: number;
  readonly #lonRad: number;
  readonly #eye: number;
  /** H − h_eye. */
  readonly #rise: number;
  readonly #ready = new Set<number>();
  /** Samples read in the current batch, to tell progress from a terrain that keeps dropping tiles. */
  progress = 0;

  constructor(terrain: Terrain, p: LatLon, eye: number, ready: Iterable<number>) {
    this.#terrain = terrain;
    this.#plan = planFor(p.lat);
    this.#sinLat = Math.sin(p.lat * RAD);
    this.#cosLat = Math.cos(p.lat * RAD);
    this.#lonRad = p.lon * RAD;
    this.#eye = eye;
    this.#rise = heightBound(p) - eye;
    for (const c of ready) this.#ready.add(c);
  }

  ready(keys: readonly TileKey[]): void {
    for (const k of keys) this.#ready.add(codeOf(k.z, k.x, k.y));
  }

  ray(index: number): Ray {
    const az = index * GRID_DEG * RAD;
    return {
      index,
      sinAz: Math.sin(az),
      cosAz: Math.cos(az),
      segment: -1,
      dA: 0,
      dB: 0,
      xA: 0,
      yA: 0,
      ax: 0,
      ay: 0,
      atStart: true,
      nextX: 0,
      nextY: 0,
      stepX: 0,
      stepY: 0,
      atU: 0,
      atV: 0,
      endU: 0,
      endV: 0,
      okCode: -1,
      okNone: false,
      lower: Number.NEGATIVE_INFINITY,
      upper: Number.NEGATIVE_INFINITY,
      done: false,
    };
  }

  /** Sets the ray's `atU` and `atV` to the exact position at the start of segment s, on the great
   *  circle (EARTH-3); NaN past the map's limit (EARTH-2). */
  #at(ray: Ray, s: number): void {
    const sinDelta = this.#plan.sinDelta[s] as number;
    const cosDelta = this.#plan.cosDelta[s] as number;
    const sinPhi = this.#sinLat * cosDelta + this.#cosLat * sinDelta * ray.cosAz;
    if (Math.abs(sinPhi) > SIN_MAX_LATITUDE) {
      ray.atU = Number.NaN;
      ray.atV = Number.NaN;
      return;
    }
    const lon = this.#lonRad + Math.atan2(ray.sinAz * sinDelta * this.#cosLat, cosDelta - this.#sinLat * sinPhi);
    ray.atU = lon / (2 * Math.PI) + 0.5;
    // TERR-1's y: ln(tan φ + 1 / cos φ) = atanh(sin φ).
    ray.atV = 0.5 - Math.log((1 + sinPhi) / (1 - sinPhi)) / (4 * Math.PI);
  }

  #enterSegment(ray: Ray, s: number): void {
    const plan = this.#plan;
    if (ray.segment === s - 1 && ray.segment >= 0) {
      ray.atU = ray.endU;
      ray.atV = ray.endV;
    } else this.#at(ray, s);
    const worldPx = TILE_PX << (plan.zoom[s] as number);
    const uA = ray.atU;
    const vA = ray.atV;
    ray.segment = s;
    ray.dA = plan.at[s] as number;
    ray.xA = uA * worldPx - 0.5;
    ray.yA = vA * worldPx - 0.5;
    ray.atStart = true;
    if (s + 1 >= plan.at.length) {
      // The point at 150 km.
      ray.dB = ray.dA;
      ray.ax = 0;
      ray.ay = 0;
      ray.nextX = Number.POSITIVE_INFINITY;
      ray.nextY = Number.POSITIVE_INFINITY;
      return;
    }
    ray.dB = plan.at[s + 1] as number;
    this.#at(ray, s + 1);
    ray.endU = ray.atU;
    ray.endV = ray.atV;
    const length = ray.dB - ray.dA;
    ray.ax = ((ray.endU - uA) * worldPx) / length;
    ray.ay = ((ray.endV - vA) * worldPx) / length;
    const lines = LINES_PER_PX[plan.zoom[s] as number] ?? 1;
    ray.stepX = 1 / (lines * Math.abs(ray.ax));
    ray.stepY = 1 / (lines * Math.abs(ray.ay));
    // The first line of samples after the start, in the ray's direction, across and along the columns.
    const columnX = (ray.ax > 0 ? Math.floor(ray.xA * lines) + 1 : Math.ceil(ray.xA * lines) - 1) / lines;
    const rowY = (ray.ay > 0 ? Math.floor(ray.yA * lines) + 1 : Math.ceil(ray.yA * lines) - 1) / lines;
    ray.nextX = ray.ax === 0 || Number.isNaN(ray.ax) ? Number.POSITIVE_INFINITY : ray.dA + (columnX - ray.xA) / ray.ax;
    ray.nextY = ray.ay === 0 || Number.isNaN(ray.ay) ? Number.POSITIVE_INFINITY : ray.dA + (rowY - ray.yA) / ray.ay;
  }

  /** The largest slope that terrain up to H could reach at a distance of d or more (TERR-5). */
  #reachBeyond(d: number): number {
    const rise = this.#rise;
    if (rise >= 0) return rise / d - CURVE * d;
    // Above H: the slope (rise / d − CURVE · d) is largest at sqrt(−rise / CURVE).
    const peak = Math.min(Math.max(Math.sqrt(-rise / CURVE), d), FARTHEST_M);
    return rise / peak - CURVE * peak;
  }

  /**
   * Passes over the samples of the current segment that lie in the tile whose pixels start at column
   * loX and row loY (in the ray's own, unwrapped pixel coordinates): the ray leaves the tile's box, less
   * a margin for rounding, at `leave`, and every crossing before it reads only that tile. The crossings
   * advance as they would one sample at a time, so the samples after the tile lie where they would.
   */
  #passTile(ray: Ray, loX: number, loY: number): void {
    let leave = ray.dB;
    if (ray.ax > 0) leave = Math.min(leave, ray.dA + (loX + TILE_PX - 1 - PASS_MARGIN_PX - ray.xA) / ray.ax);
    else if (ray.ax < 0) leave = Math.min(leave, ray.dA + (loX + PASS_MARGIN_PX - ray.xA) / ray.ax);
    if (ray.ay > 0) leave = Math.min(leave, ray.dA + (loY + TILE_PX - 1 - PASS_MARGIN_PX - ray.yA) / ray.ay);
    else if (ray.ay < 0) leave = Math.min(leave, ray.dA + (loY + PASS_MARGIN_PX - ray.yA) / ray.ay);
    while (ray.nextX < leave) ray.nextX += ray.stepX;
    while (ray.nextY < leave) ray.nextY += ray.stepY;
  }

  /** Traces the ray until it ends or needs a tile it was not given; adds that tile to `needs`. */
  trace(ray: Ray, needs: Needs): void {
    const plan = this.#plan;
    const segments = plan.at.length;
    const terrain = this.#terrain;
    const ready = this.#ready;
    const eye = this.#eye;
    const rise = this.#rise;
    let lower = ray.lower;
    let upper = ray.upper;
    let done = false;
    if (ray.segment < 0) this.#enterSegment(ray, 0);
    for (;;) {
      // The next sample's distance, or the next segment.
      let d: number;
      if (ray.atStart) d = ray.dA;
      else {
        d = Math.min(ray.nextX, ray.nextY);
        if (!(d < ray.dB)) {
          const s = ray.segment + 1;
          if (s >= segments) {
            done = true;
            break;
          }
          // At an exact position: the ray ends where nothing farther can rise above its angle.
          if (this.#reachBeyond(plan.at[s] as number) <= lower) {
            done = true;
            break;
          }
          this.#enterSegment(ray, s);
          continue;
        }
      }
      const z = plan.zoom[ray.segment] as number;
      const worldPx = TILE_PX << z;
      const x = ray.xA + ray.ax * (d - ray.dA);
      const y = ray.yA + ray.ay * (d - ray.dA);
      let h: number;
      /** The sample lies in an unavailable tile, which starts at column passX and row passY. */
      let pass = false;
      let passX = 0;
      let passY = 0;
      if (Number.isNaN(x) || Number.isNaN(y)) h = Number.NaN;
      else {
        // The tiles of the pixels that the interpolation reads (TERR-1), as the terrain reads them.
        const rawX0 = Math.floor(x);
        let x0 = rawX0;
        const fx = x - x0;
        let y0 = Math.floor(y);
        let fy = y - y0;
        let clamped = false;
        if (y0 < 0) {
          y0 = 0;
          fy = 0;
          clamped = true;
        } else if (y0 >= worldPx - 1) {
          y0 = worldPx - 1;
          fy = 0;
          clamped = true;
        }
        if (x0 < 0 || x0 >= worldPx) x0 = ((x0 % worldPx) + worldPx) % worldPx;
        const tx = x0 >> 9;
        const ty = y0 >> 9;
        if (((x0 & 511) !== 511 || fx === 0) && ((y0 & 511) !== 511 || fy === 0)) {
          const c = codeOf(z, tx, ty);
          if (c !== ray.okCode) {
            if (!ready.has(c)) {
              // A new tile: not asked for if nothing farther can rise above the ray's angle.
              if (this.#reachBeyond(d) <= lower) done = true;
              else needs.add(z, tx, ty);
              break;
            }
            ray.okCode = c;
            ray.okNone = terrain.unavailable?.(z, tx, ty) === true;
          }
          if (ray.okNone && !clamped) {
            pass = true;
            passX = rawX0 - (x0 & 511);
            passY = y0 - (y0 & 511);
          }
        } else {
          const tx1 = fx === 0 ? tx : (x0 + 1 === worldPx ? 0 : x0 + 1) >> 9;
          const ty1 = fy === 0 ? ty : (y0 + 1) >> 9;
          const quad = [
            [tx, ty],
            [tx1, ty],
            [tx, ty1],
            [tx1, ty1],
          ] as const;
          if (quad.some(([cx, cy]) => !ready.has(codeOf(z, cx, cy)))) {
            if (this.#reachBeyond(d) <= lower) done = true;
            else for (const [cx, cy] of quad) if (!ready.has(codeOf(z, cx, cy))) needs.add(z, cx, cy);
            break;
          }
          ray.okCode = -1;
        }
        try {
          h = terrain.heightAt(z, x, y);
        } catch (error) {
          if (!(error instanceof TileNotEnsuredError)) throw error;
          // Dropped since it was ensured: asked for again.
          const k = error.key;
          ready.delete(codeOf(k.z, k.x, k.y));
          ray.okCode = -1;
          if (this.#reachBeyond(d) <= lower) done = true;
          else needs.add(k.z, k.x, k.y);
          break;
        }
      }
      if (Number.isNaN(h)) {
        // TERR-5: terrain rising to H here could reach this slope.
        const reach = rise / d - CURVE * d;
        if (reach > upper) upper = reach;
      } else {
        const slope = (h - eye - CURVE * d * d) / d;
        if (slope > lower) lower = slope;
      }
      this.progress++;
      // The sample is read: on to the next.
      if (ray.atStart) ray.atStart = false;
      else {
        const crossed = d;
        if (ray.nextX === crossed) ray.nextX += ray.stepX;
        if (ray.nextY === crossed) ray.nextY += ray.stepY;
      }
      // TERR-5 in an unavailable tile: the samples farther on in it are unknown too, and none of them can
      // raise the upper bound once nothing farther can reach above it; the ray passes over them.
      if (pass && this.#reachBeyond(d) <= upper) this.#passTile(ray, passX, passY);
    }
    ray.lower = lower;
    ray.upper = upper;
    ray.done = done;
  }
}

const toAngle = (slope: number): number => (slope === Number.NEGATIVE_INFINITY ? -90 : Math.atan(slope) / RAD);

/** Reads the ground height at the position from zoom 14, ensuring what it needs. */
async function eyeHeight(terrain: Terrain, p: LatLon, signal: AbortSignal | undefined): Promise<number> {
  const keys = elevationTiles(p, EYE_ZOOM);
  if (keys.length === 0) return Number.NaN;
  for (let attempt = 0; ; attempt++) {
    await terrain.ensure(keys);
    signal?.throwIfAborted();
    try {
      const { x, y } = demPixel(p, TILE_PX * 2 ** EYE_ZOOM);
      return terrain.heightAt(EYE_ZOOM, x, y);
    } catch (error) {
      if (!(error instanceof TileNotEnsuredError) || attempt >= 3) throw error;
    }
  }
}

/**
 * TERR-4, TERR-5: the horizon of a position. Rejects with the signal's reason when aborted, which it
 * checks before and after each batch of tiles. Without a ground height at the position every angle
 * is NaN ("there is no horizon").
 */
export async function computeHorizon(terrain: Terrain, p: LatLon, opts?: HorizonOptions): Promise<Horizon> {
  const signal = opts?.signal;
  signal?.throwIfAborted();
  const indices = opts?.azimuthIndices ?? Array.from({ length: HORIZON_AZIMUTHS }, (_, i) => i);
  for (const i of indices)
    if (!Number.isInteger(i) || i < 0 || i >= HORIZON_AZIMUTHS)
      throw new RangeError(`an azimuth index is a whole number from 0 to ${HORIZON_AZIMUTHS - 1}, not ${i}`);
  const angles = new Float32Array(HORIZON_AZIMUTHS).fill(Number.NaN);
  const eye = await eyeHeight(terrain, p, signal);
  if (Number.isNaN(eye)) return { angles, eye };

  const eyeKeys = elevationTiles(p, EYE_ZOOM);
  const tracer = new Tracer(
    terrain,
    p,
    eye,
    eyeKeys.map((k) => codeOf(k.z, k.x, k.y)),
  );
  let active = [...new Set(indices)].map((i) => tracer.ray(i));
  const rays = active;
  let stalled = 0;
  for (;;) {
    const needs = new Needs();
    tracer.progress = 0;
    for (const ray of active) tracer.trace(ray, needs);
    active = active.filter((ray) => !ray.done);
    if (active.length === 0) break;
    stalled = tracer.progress === 0 ? stalled + 1 : 0;
    if (stalled > 3)
      throw new Error('the terrain drops the tiles of a horizon before it reads them: too few tiles kept');
    signal?.throwIfAborted();
    await terrain.ensure(needs.keys);
    signal?.throwIfAborted();
    tracer.ready(needs.keys);
  }

  for (const ray of rays) angles[ray.index] = toAngle(ray.lower);
  if (!rays.some((ray) => ray.upper > ray.lower)) return { angles, eye };
  const upper = Float32Array.from(angles);
  for (const ray of rays) if (ray.upper > ray.lower) upper[ray.index] = toAngle(ray.upper);
  return { angles, upper, eye };
}

/** TERR-4 and TERR-5 in any direction: between grid azimuths the angle (or lower bound) is linear, the
 *  direction is complete only if both neighbours are, and its upper bound is the larger of theirs. */
export function horizonBounds(h: Horizon, azimuth: number): HorizonBounds {
  const position = ((((azimuth / GRID_DEG) % HORIZON_AZIMUTHS) + HORIZON_AZIMUTHS) % HORIZON_AZIMUTHS) as number;
  let i = Math.floor(position);
  let f = position - i;
  if (i >= HORIZON_AZIMUTHS) {
    i = 0;
    f = 0;
  }
  const j = (i + 1) % HORIZON_AZIMUTHS;
  const ai = h.angles[i] as number;
  const ui = h.upper === undefined ? ai : (h.upper[i] as number);
  if (f === 0) {
    const complete = !(ui > ai);
    return Number.isNaN(ai) || Number.isNaN(ui)
      ? { lower: Number.NaN, upper: Number.NaN, complete: false }
      : { lower: ai, upper: complete ? ai : ui, complete };
  }
  const aj = h.angles[j] as number;
  const uj = h.upper === undefined ? aj : (h.upper[j] as number);
  if ([ai, aj, ui, uj].some(Number.isNaN)) return { lower: Number.NaN, upper: Number.NaN, complete: false };
  const lower = ai + (aj - ai) * f;
  const complete = !(ui > ai) && !(uj > aj);
  return { lower, upper: complete ? lower : Math.max(ui, uj), complete };
}

/** TERR-4 between grid azimuths: the angle, or the lower bound where incomplete; NaN without a horizon. */
export function horizonAt(h: Horizon, azimuth: number): number {
  return horizonBounds(h, azimuth).lower;
}

/** Step 23: complete, with this angle at every grid azimuth. */
export function completeHorizon(angle: number): Horizon {
  return { angles: new Float32Array(HORIZON_AZIMUTHS).fill(angle) };
}

/**
 * Step 24, case inputs: one row per grid azimuth, later rows overriding earlier ones. `upper` makes
 * the azimuth incomplete with that upper bound (TERR-5) and `angle` its lower bound. A grid azimuth
 * that no row gives is unknown (NaN). Throws for an azimuth off the grid of 0.25°.
 */
export function horizonFromTable(rows: readonly { azimuth: number; angle: number; upper?: number }[]): Horizon {
  const angles = new Float32Array(HORIZON_AZIMUTHS).fill(Number.NaN);
  let upper: Float32Array | undefined;
  const given = new Map<number, number | undefined>();
  for (const row of rows) {
    const position = row.azimuth / GRID_DEG;
    const i = Math.round(position);
    if (Math.abs(position - i) > 1e-6 || !Number.isFinite(position))
      throw new RangeError(`${row.azimuth}° is no grid azimuth of TERR-4 (every 0.25°)`);
    const index = ((i % HORIZON_AZIMUTHS) + HORIZON_AZIMUTHS) % HORIZON_AZIMUTHS;
    angles[index] = row.angle;
    given.set(index, row.upper);
    if (row.upper !== undefined) upper ??= new Float32Array(HORIZON_AZIMUTHS).fill(Number.NaN);
  }
  if (upper === undefined) return { angles };
  for (const [index, bound] of given) upper[index] = bound ?? (angles[index] as number);
  return { angles, upper };
}
