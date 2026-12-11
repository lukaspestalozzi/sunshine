/**
 * One instant's `Sun & shade` overlay of a computed area (SHADE-1 to SHADE-5), by the convex-hull
 * directional sweep of Appendix C.3:
 *
 * 1. Lay out the cells in the sun frame (grid.ts) and read every sample point's ground at z_v.
 * 2. Night (SHADE-5): with the upper edge below −3.5°, every cell where H is 4810 m is shade if its
 *    ground is known, unknown if not; only the area's own z_v tiles are read for them.
 * 3. Otherwise sweep each line from far upwind towards its downwind end, keeping the upper convex
 *    hull of the terrain samples seen so far in g = h − c·s²; a cell's horizon is the tangent from
 *    its eye to the hull, (g_j − G_p) / (s_j − s_p) + 2c·s_p, exact with earth curvature.
 *    Terrain is sampled half a pixel apart of SHADE-3's zoom for its distance beyond where the line
 *    leaves the area (z_v up to 1.5 km, then 12, 11, 10 up to 150 km), only from 5 m beyond a cell
 *    (HOR-4), and only as far as terrain could still rise above the sun's upper edge (C.3's exact
 *    upwind cut). Missing samples are not pushed; the nearest one upwind gives a cell's d_gap and
 *    HOR-7's upper bound. A stretch of 32 samples whose highest ground (the sampler's `maxIn`)
 *    cannot reach the upper edge from any cell still to be decided is not read: it could not
 *    change a state, only the angle below the sun (on a plain in daylight, every stretch).
 */
import {
  CURVATURE_PER_M,
  DEG,
  EARTH_RADIUS_M,
  type GeoRect,
  type MapView,
  mercatorX,
  mercatorY,
  metresPerPt,
  visibleArea,
} from '../geo';
import { addTilesOfPixelBox } from '../elevation/tile-grid';
import { EUROPE_HEIGHT_BOUND_M, heightBound } from '../horizon/height-bound';
import { EYE_ABOVE_GROUND_M } from '../horizon/profile';
import { maxReachSlope } from '../horizon/reach';
import { ANCHOR_EVERY, MAX_DISTANCE_M, MIN_DISTANCE_M, halfPixelM, pointsBelow } from '../horizon/trace';
import type { HeightField, HeightSampler } from '../ports/height-field';
import { isOverlayNightStep } from '../sun';
import type { SunDirection } from '../sunshine/state';
import { lineOrigin, pixelOnLine, positionOnLine, sunFrame } from './frame';
import { layoutCells, type CellLayout } from './grid';
import { UpperHull } from './hull';

export const CELL_SUN = 1;
export const CELL_SHADE = 2;
export const CELL_UNKNOWN = 3;

export interface OverlayRequest {
  /** The view whose visible area (DOM-13) is the computed area. */
  readonly view: MapView;
  /** The cell side c of the shade resolution, pt (SHADE-15). */
  readonly cellPt: number;
  /** The sun at the area's centre at the instant (SHADE-2), used for every cell. */
  readonly sun: SunDirection;
  /**
   * Areas whose overlay of this instant comes from earlier days (SHADE-14): a cell that lies
   * wholly inside one of them is not computed and keeps the state 0, nor are its terrain and tiles
   * read. Longitudes counted continuously, as the area's own (DOM-13).
   */
  readonly covered?: readonly GeoRect[];
}

export interface OverlayGrid {
  readonly request: OverlayRequest;
  readonly area: GeoRect;
  readonly layout: CellLayout;
  /** SHADE-3's z_v = min(14, ⌊map zoom⌋ + 2). */
  readonly zv: number;
  /** Per cell (in layout order): CELL_SUN, CELL_SHADE or CELL_UNKNOWN; 0 where `covered`. */
  readonly states: Uint8Array;
  /** Per cell: the sample point's ground at z_v, NaN when unknown. */
  readonly grounds: Float64Array;
  /** Per cell: the sample point, computed on first use. */
  samplePoints(): { readonly lats: Float64Array; readonly lons: Float64Array };
  /** Whether SHADE-5 decided every cell, so that no terrain was swept. */
  readonly nightOnly: boolean;
}

/** SHADE-3: beyond where a line leaves the area, the zoom of each distance band. */
const FAR_BANDS: readonly { readonly zoom: number; readonly from: number; readonly to: number }[] = [
  { zoom: 12, from: 1_500, to: 6_000 },
  { zoom: 11, from: 6_000, to: 25_000 },
  { zoom: 10, from: 25_000, to: MAX_DISTANCE_M },
];
const NEAR_BAND_M = 1_500;
/** Ground this close below what reaches the sun is still read: no rounding can then skip a sample that counts. */
const SKIP_MARGIN_M = 0.001;

export function zvOf(mapZoom: number): number {
  return Math.min(14, Math.floor(mapZoom) + 2);
}

/** C.3's exact upwind cut: beyond this distance no terrain up to `riseM` above the lowest eye reaches the tangent `tanE`. */
export function upwindCutM(tanE: number, riseM: number): number {
  const c = CURVATURE_PER_M;
  const disc = tanE * tanE + 4 * c * riseM;
  if (disc < 0) return 0;
  return Math.max(0, (-tanE + Math.sqrt(disc)) / (2 * c));
}

/**
 * `pause` is asked after every swept line; where it returns a promise, the sweep waits for it, so
 * that a worker can take messages (a cancel) between lines (architecture section 6).
 */
export async function computeOverlayStep(
  field: HeightField,
  request: OverlayRequest,
  signal?: AbortSignal,
  pause?: () => Promise<void> | undefined,
): Promise<OverlayGrid> {
  const { view, sun } = request;
  const area = visibleArea(view);
  const frame = sunFrame(view.lat, view.lon, sun.azimuthDeg);
  const cellM = request.cellPt * metresPerPt(view.lat, view.zoom);
  const layout = layoutCells(frame, area, cellM);
  const zv = zvOf(view.zoom);
  const n = layout.cellCount;
  const origins = Array.from({ length: layout.lineCount }, (_, l) => lineOrigin(frame, (layout.firstLine + l) * cellM));
  let positions: { lats: Float64Array; lons: Float64Array } | undefined;
  const samplePoints = (): { lats: Float64Array; lons: Float64Array } =>
    (positions ??= samplePointsOf(layout, origins));
  // Per line, the cells to compute: kFrom … kTo (all of them unless `covered`).
  // 1. Sample points at z_v: exact every 32 cells from each line's first cell, linear in between
  // (C.2, C.3); first these anchors, then the cells to compute (SHADE-14), the tiles they need and
  // the grounds.
  const pixelsV = field.tileSize * 2 ** zv;
  const anchorStart = new Int32Array(layout.lineCount + 1);
  for (let l = 0; l < layout.lineCount; l++) {
    const cells = (layout.kMax[l] as number) - (layout.kMin[l] as number);
    anchorStart[l + 1] = (anchorStart[l] as number) + (cells < 0 ? 0 : Math.ceil(cells / ANCHOR_EVERY) + 1);
  }
  const ax = new Float64Array(anchorStart[layout.lineCount] as number);
  const ay = new Float64Array(ax.length);
  const pa = new Float64Array(2);
  const pb = new Float64Array(2);
  for (let l = 0; l < layout.lineCount; l++) {
    const kMin = layout.kMin[l] as number;
    const kMax = layout.kMax[l] as number;
    const a = origins[l] as [number, number, number];
    for (let m = anchorStart[l] as number, k = kMin; m < (anchorStart[l + 1] as number); m++) {
      pixelOnLine(frame, a, k * cellM, pixelsV, pa);
      ax[m] = pa[0] as number;
      ay[m] = pa[1] as number;
      k = Math.min(k + ANCHOR_EVERY, kMax);
    }
  }
  const needed = neededCells(layout, anchorStart, ax, ay, area, request.covered, pixelsV);
  const kFrom = Int32Array.from(layout.kMin);
  const kTo = Int32Array.from(layout.kMax);
  if (needed !== undefined) narrowToNeeded(layout, needed, kFrom, kTo);
  if (field.tiled) {
    const zvTiles = new TilePlan(zv, field.tileSize);
    for (let l = 0; l < layout.lineCount; l++) {
      const kMin = layout.kMin[l] as number;
      const k0 = kFrom[l] as number;
      const k1 = kTo[l] as number;
      if (k1 < k0) continue;
      const first = anchorStart[l] as number;
      const last = (anchorStart[l + 1] as number) - 1;
      // The segments that hold the cells k0 … k1: between anchors m and m + 1.
      for (
        let m = first + Math.floor((k0 - kMin) / ANCHOR_EVERY);
        m <= first + Math.floor((k1 - kMin) / ANCHOR_EVERY);
        m++
      ) {
        const m1 = Math.min(m + 1, last);
        zvTiles.add(ax[m] as number, ax[m1] as number, ay[m] as number, ay[m1] as number);
      }
    }
    await field.load(zv, zvTiles.tiles, signal);
  }
  signal?.throwIfAborted();
  const groundSampler = field.sampler(zv);
  const grounds = new Float64Array(n).fill(NaN);
  for (let l = 0; l < layout.lineCount; l++) {
    const kMin = layout.kMin[l] as number;
    const kMax = layout.kMax[l] as number;
    const base = (layout.offset[l] as number) - kMin;
    const first = anchorStart[l] as number;
    for (let k = kFrom[l] as number; k <= (kTo[l] as number); k++) {
      const m = first + Math.floor((k - kMin) / ANCHOR_EVERY);
      const kA = kMin + (m - first) * ANCHOR_EVERY;
      const kB = Math.min(kA + ANCHOR_EVERY, kMax);
      const t = kB > kA ? (k - kA) / (kB - kA) : 0;
      const m1 = kB > kA ? m + 1 : m;
      const x = (ax[m] as number) + ((ax[m1] as number) - (ax[m] as number)) * t;
      const y = (ay[m] as number) + ((ay[m1] as number) - (ay[m] as number)) * t;
      grounds[base + k] = groundSampler.at(x, y);
    }
  }

  // 2. The height bound of each cell (DOM-25), and night (SHADE-5).
  const bounds = new Float64Array(n);
  const uniform = uniformBound(area, cellM);
  if (uniform !== undefined) bounds.fill(uniform);
  else {
    const { lats, lons } = samplePoints();
    for (let i = 0; i < n; i++) bounds[i] = heightBound(lats[i] as number, lons[i] as number);
  }
  const states = new Uint8Array(n);
  const night = isOverlayNightStep(sun.upperEdgeDeg);
  let open = 0;
  let zMin = Infinity;
  let boundMax = -Infinity;
  for (let i = 0; i < n; i++) {
    if (needed !== undefined && needed[i] === 0) continue;
    const g = grounds[i] as number;
    const h = bounds[i] as number;
    if (g !== g) states[i] = CELL_UNKNOWN;
    else if (night && h === EUROPE_HEIGHT_BOUND_M) states[i] = CELL_SHADE;
    else {
      open++;
      if (g < zMin) zMin = g;
      if (h > boundMax) boundMax = h;
    }
  }
  const grid: OverlayGrid = { request, area, layout, zv, states, grounds, samplePoints, nightOnly: open === 0 };
  if (open === 0) return grid;

  // 3. The sweep.
  const tanE = Math.tan(sun.upperEdgeDeg * DEG);
  const cut = upwindCutM(tanE, boundMax - (zMin + EYE_ABOVE_GROUND_M));
  const plans: LinePlan[] = [];
  const tilesByZoom = new Map<number, TilePlan>();
  let capacity = 0;
  for (let l = 0; l < layout.lineCount; l++) {
    const plan = planLine(layout, l, kFrom[l] as number, kTo[l] as number, cut, zv, view.lat, field.tileSize);
    plans.push(plan);
    capacity = Math.max(capacity, plan.samples);
    if (!field.tiled) continue;
    // The positions of each segment's ends, kept for the sweep, and the tiles its box needs.
    const a = origins[l] as [number, number, number];
    for (const band of plan.bands) {
      let tiles = tilesByZoom.get(band.zoom);
      if (tiles === undefined) tilesByZoom.set(band.zoom, (tiles = new TilePlan(band.zoom, field.tileSize)));
      const pixels = field.tileSize * 2 ** band.zoom;
      const segments = band.count === 0 ? 0 : Math.floor((band.count - 1) / ANCHOR_EVERY) + 1;
      const anchors = new Float64Array(2 * (segments + 2));
      for (let m = 0; m <= segments && band.count > 0; m++) {
        pixelOnLine(frame, a, band.start + Math.min(m * ANCHOR_EVERY, band.count - 1) * band.step, pixels, pa);
        anchors[2 * m] = pa[0] as number;
        anchors[2 * m + 1] = pa[1] as number;
        if (m > 0) {
          tiles.add(anchors[2 * m - 2] as number, pa[0] as number, anchors[2 * m - 1] as number, pa[1] as number);
        }
      }
      if (band.end !== undefined) {
        pixelOnLine(frame, a, band.end, pixels, pa);
        anchors[2 * segments + 2] = pa[0] as number;
        anchors[2 * segments + 3] = pa[1] as number;
        tiles.add(pa[0] as number, pa[0] as number, pa[1] as number, pa[1] as number);
      }
      band.anchors = anchors;
    }
  }
  for (const [zoom, tiles] of tilesByZoom) await field.load(zoom, tiles.tiles, signal);
  signal?.throwIfAborted();

  const samplers = new Map<number, HeightSampler>();
  const samplerOf = (zoom: number): HeightSampler => {
    let s = samplers.get(zoom);
    if (s === undefined) samplers.set(zoom, (s = field.sampler(zoom)));
    return s;
  };
  const sweep = new LineSweep(grid, bounds, tanE, capacity + 2);
  for (let l = 0; l < layout.lineCount; l++) {
    const plan = plans[l] as LinePlan;
    const a = origins[l] as [number, number, number];
    sweep.run(plan, l, kFrom[l] as number, kTo[l] as number, a, samplerOf, field.tileSize, pa, pb);
    const wait = pause?.();
    if (wait !== undefined) {
      await wait;
      signal?.throwIfAborted();
    }
  }
  return grid;
}

/** The samples of a line in one band: s = start + j · step for j < count, and an end point. */
interface BandSamples {
  readonly zoom: number;
  readonly start: number;
  readonly step: number;
  readonly count: number;
  /** The last band's point at 150 km beyond the exit, if the cut keeps it. */
  readonly end?: number;
  /**
   * Where the tiles were planned: global pixel (x, y) of anchor m at sample min(32 m, count − 1)
   * for m = 0 … ⌊(count − 1) / 32⌋ + 1, then the end point's.
   */
  anchors?: Float64Array;
}

interface LinePlan {
  /** From near to far. */
  readonly bands: readonly BandSamples[];
  readonly samples: number;
}

function planLine(
  layout: CellLayout,
  l: number,
  k0: number,
  k1: number,
  cut: number,
  zv: number,
  lat: number,
  tileSize: number,
): LinePlan {
  if (k1 < k0) return { bands: [], samples: 0 };
  const exit = layout.exitS[l] as number;
  const near = k0 * layout.cellM + MIN_DISTANCE_M;
  // Terrain farther than the cut from every cell, i.e. beyond the most upwind cell plus the cut,
  // cannot rise above the sun's upper edge for any cell of the line.
  // The near band always reaches past the most upwind cell's own point at 5 m.
  const far = Math.max(
    Math.min(exit + MAX_DISTANCE_M, k1 * layout.cellM + cut),
    k1 * layout.cellM + 2 * MIN_DISTANCE_M,
  );
  const bands: BandSamples[] = [];
  let samples = 0;
  const nearStep = halfPixelM(lat, zv, tileSize);
  const nearCount = pointsBelow(near, nearStep, Math.min(exit + NEAR_BAND_M, far + 1e-6));
  bands.push({ zoom: zv, start: near, step: nearStep, count: nearCount });
  samples += nearCount;
  for (const b of FAR_BANDS) {
    const start = exit + b.from;
    const step = halfPixelM(lat, b.zoom, tileSize);
    const last = b.to === MAX_DISTANCE_M;
    const count = pointsBelow(start, step, Math.min(exit + b.to, far + 1e-6));
    const end = last && far >= exit + b.to ? exit + b.to : undefined;
    if (count === 0 && end === undefined) continue;
    bands.push(end === undefined ? { zoom: b.zoom, start, step, count } : { zoom: b.zoom, start, step, count, end });
    samples += count + (end === undefined ? 0 : 1);
  }
  return { bands, samples };
}

/**
 * The tiles of one zoom that the samples need: those of each segment's box, which mostly lies in
 * the same single tile as the one before.
 */
class TilePlan {
  readonly tiles = new Set<number>();
  private readonly across: number;
  private readonly shift: number;
  private readonly n: number;
  private last = -1;

  constructor(
    private readonly zoom: number,
    private readonly tileSize: number,
  ) {
    this.across = 2 ** zoom;
    this.shift = Math.log2(tileSize);
    this.n = tileSize * this.across;
  }

  /** As addTilesOfPixelBox(…, x0, x1, y0, y1). */
  add(x0: number, x1: number, y0: number, y1: number): void {
    const c0 = Math.floor(Math.min(x0, x1));
    const c1 = Math.floor(Math.max(x0, x1)) + 1;
    const r0 = Math.floor(Math.min(y0, y1));
    const r1 = Math.floor(Math.max(y0, y1)) + 1;
    const tx = c0 >> this.shift;
    const ty = r0 >> this.shift;
    if (c0 >= 0 && c1 < this.n && r0 >= 0 && r1 < this.n && c1 >> this.shift === tx && r1 >> this.shift === ty) {
      const index = ty * this.across + tx;
      if (index !== this.last) {
        this.tiles.add(index);
        this.last = index;
      }
      return;
    }
    this.last = -1;
    addTilesOfPixelBox(this.tiles, this.zoom, this.tileSize, x0, x1, y0, y1);
  }
}

/**
 * The sweep of one line at a time (C.3). Samples arrive from far upwind towards the downwind end;
 * before the first sample nearer than 5 m beyond a cell, that cell's own point at exactly 5 m is
 * added (the point tracer's first point, HOR-4, which on steep ground often holds the horizon), and
 * the cell is decided from the hull of every sample at least 5 m upwind of it.
 */
class LineSweep {
  private readonly hull: UpperHull;
  private nearestGap = Infinity;
  private nextCell = 0;
  private base = 0;
  private lastS = Infinity;
  /** The nearest sample added to the hull so far (NaN while none): the witness of `shadesAll`. */
  private witnessS = 0;
  private witnessH = NaN;

  constructor(
    private readonly grid: OverlayGrid,
    private readonly bounds: Float64Array,
    private readonly tanE: number,
    capacity: number,
  ) {
    this.hull = new UpperHull(capacity);
  }

  run(
    plan: LinePlan,
    l: number,
    k0: number,
    k1: number,
    origin: readonly [number, number, number],
    samplerOf: (zoom: number) => HeightSampler,
    tileSize: number,
    pa: Float64Array,
    pb: Float64Array,
  ): void {
    const layout = this.grid.layout;
    if (k1 < k0) return;
    this.hull.reset(plan.samples + (k1 - k0) + 2);
    this.base = (layout.offset[l] as number) - (layout.kMin[l] as number);
    this.nearestGap = Infinity;
    this.nextCell = k1;
    this.lastS = Infinity;
    this.witnessH = NaN;
    const frame = layout.frame;
    const cellM = layout.cellM;
    this.measureEyes(k0, k1);
    const minEye = this.lowEyes;
    const tanE = this.tanE;
    for (let bi = plan.bands.length - 1; bi >= 0; bi--) {
      const band = plan.bands[bi] as BandSamples;
      const sampler = samplerOf(band.zoom);
      const pixels = tileSize * 2 ** band.zoom;
      const anchors = band.anchors;
      const count = band.count;
      if (band.end !== undefined) {
        const m = 2 * ((count === 0 ? 0 : Math.floor((count - 1) / ANCHOR_EVERY) + 1) + 1);
        if (anchors === undefined) pixelOnLine(frame, origin, band.end, pixels, pa);
        else pa.set(anchors.subarray(m, m + 2));
        this.push(band.end, sampler.at(pa[0] as number, pa[1] as number));
      }
      if (count === 0) continue;
      const lastSegment = Math.floor((count - 1) / ANCHOR_EVERY) * ANCHOR_EVERY;
      for (let jA = lastSegment; jA >= 0; jA -= ANCHOR_EVERY) {
        if (this.shadesAll(k0, cellM)) {
          // Nearer terrain can only raise the horizons: every cell left is shade (at low sun, on
          // a plain, once the sweep has passed where the earth's curvature hides the sun).
          while (this.nextCell >= k0) this.decide(this.nextCell--);
          return;
        }
        const jB = Math.min(jA + ANCHOR_EVERY, count - 1);
        const jTop = Math.min(jA + ANCHOR_EVERY - 1, count - 1);
        const sA = band.start + jA * band.step;
        const sB = band.start + jB * band.step;
        let ax: number;
        let ay: number;
        let dx: number;
        let dy: number;
        if (anchors === undefined) {
          pixelOnLine(frame, origin, sA, pixels, pa);
          pixelOnLine(frame, origin, sB, pixels, pb);
          ax = pa[0] as number;
          ay = pa[1] as number;
          dx = (pb[0] as number) - ax;
          dy = (pb[1] as number) - ay;
        } else {
          const m = 2 * (jA / ANCHOR_EVERY);
          ax = anchors[m] as number;
          ay = anchors[m + 1] as number;
          dx = (anchors[m + 2] as number) - ax;
          dy = (anchors[m + 3] as number) - ay;
        }
        const inv = jB > jA ? 1 / (jB - jA) : 0;
        if (sampler.maxIn !== undefined && this.nextCell >= k0) {
          // Every sample of this segment, and every cell's own point at 5 m within it, lies in the
          // box from A to B. Where no ground there can reach the sun's upper edge from any cell
          // still to be decided (the lowest of their eyes, at the distance that needs the least
          // height), the segment changes no state (SHADE-4 compares the horizon with the upper
          // edge only; a gap makes the box NaN): its cells are decided without reading it.
          const top = this.maxSpan(sampler, ax, ay, ax + dx, ay + dy);
          if (top === top) {
            const kTop = this.nextCell;
            const dMin = Math.max(MIN_DISTANCE_M, sA - kTop * cellM);
            const dMax = sB - k0 * cellM;
            let d = -tanE / (2 * CURVATURE_PER_M);
            if (d > dMax) d = dMax;
            if (d < dMin) d = dMin;
            if (top + SKIP_MARGIN_M < (minEye[kTop - k0] as number) + d * (tanE + CURVATURE_PER_M * d)) {
              while (this.nextCell >= k0 && this.nextCell * cellM + MIN_DISTANCE_M > sA) this.decide(this.nextCell--);
              continue;
            }
          }
        }
        for (let j = jTop; j >= jA; j--) {
          const s = band.start + j * band.step;
          while (this.nextCell >= k0 && this.nextCell * cellM + MIN_DISTANCE_M > s) {
            // The cell's own point at 5 m lies between the last sample and this one.
            const s5 = this.nextCell * cellM + MIN_DISTANCE_M;
            if (s5 < this.lastS) {
              const t = ((s5 - sA) / band.step) * inv;
              this.push(s5, sampler.at(ax + dx * t, ay + dy * t));
            }
            this.decide(this.nextCell--);
          }
          const t = (j - jA) * inv;
          this.push(s, sampler.at(ax + dx * t, ay + dy * t));
        }
      }
    }
    while (this.nextCell >= k0) this.decide(this.nextCell--);
  }

  private lowEyes = new Float64Array(0);
  private highEyes = new Float64Array(0);

  /**
   * Per cell k of k0 … k1, at k − k0: the lowest and the highest eye of the cells k0 … k with a known
   * ground (+∞ and −∞ while there is none).
   */
  private measureEyes(k0: number, k1: number): void {
    if (this.lowEyes.length < k1 - k0 + 1) {
      this.lowEyes = new Float64Array(k1 - k0 + 1);
      this.highEyes = new Float64Array(k1 - k0 + 1);
    }
    const low = this.lowEyes;
    const high = this.highEyes;
    const grounds = this.grid.grounds;
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = k0; k <= k1; k++) {
      const eye = (grounds[this.base + k] as number) + EYE_ABOVE_GROUND_M;
      if (eye < lo) lo = eye;
      if (eye > hi) hi = eye;
      low[k - k0] = lo;
      high[k - k0] = hi;
    }
  }

  /**
   * Whether the witness alone already reaches the sun's upper edge from every cell still to be
   * decided (from the highest of their eyes, at the distance that needs the most height: the
   * nearest or the farthest, as h ≥ eye + d · tan e + c · d² is convex in d). Their states are then
   * shade whatever lies nearer (SHADE-4: a horizon at or above the upper edge is shade, also with a
   * gap).
   */
  private shadesAll(k0: number, cellM: number): boolean {
    const h = this.witnessH;
    if (h !== h || this.nextCell < k0) return false;
    const tanE = this.tanE;
    const c = CURVATURE_PER_M;
    const dNear = this.witnessS - this.nextCell * cellM;
    const dFar = this.witnessS - k0 * cellM;
    const need = Math.max(dNear * (tanE + c * dNear), dFar * (tanE + c * dFar));
    return h >= (this.highEyes[this.nextCell - k0] as number) + need + SKIP_MARGIN_M;
  }

  private maxSpan(sampler: HeightSampler, x0: number, y0: number, x1: number, y1: number): number {
    return (sampler.maxIn as NonNullable<HeightSampler['maxIn']>).call(
      sampler,
      Math.min(x0, x1),
      Math.min(y0, y1),
      Math.max(x0, x1),
      Math.max(y0, y1),
    );
  }

  private push(s: number, h: number): void {
    this.lastS = s;
    if (h !== h) this.nearestGap = s;
    else {
      this.hull.add(s, h);
      this.witnessS = s;
      this.witnessH = h;
    }
  }

  private decide(k: number): void {
    const { states, grounds, layout } = this.grid;
    const i = this.base + k;
    if (states[i] !== 0) return;
    const sP = k * layout.cellM;
    const eye = (grounds[i] as number) + EYE_ABOVE_GROUND_M;
    const slope = this.hull.tangent(sP, eye);
    const tanE = this.tanE;
    if (this.nearestGap === Infinity) {
      states[i] = tanE > slope ? CELL_SUN : CELL_SHADE;
      return;
    }
    const upper = maxReachSlope((this.bounds[i] as number) - eye, this.nearestGap - sP, MAX_DISTANCE_M);
    if (upper <= slope) states[i] = tanE > slope ? CELL_SUN : CELL_SHADE;
    else states[i] = tanE <= slope ? CELL_SHADE : tanE > upper ? CELL_SUN : CELL_UNKNOWN;
  }
}

/**
 * DOM-25's height bound when it is the same for every cell: the area grown by a cell (as far as
 * sample points reach) lies on one side of every edge of the 4810 m region; else undefined.
 */
function uniformBound(area: GeoRect, cellM: number): number | undefined {
  const grow = cellM / EARTH_RADIUS_M / DEG;
  const poleward = Math.min(89, Math.max(Math.abs(area.north), Math.abs(area.south)) + grow);
  const growLon = grow / Math.cos(poleward * DEG);
  const corners = [
    heightBound(area.north + grow, area.west - growLon),
    heightBound(area.north + grow, area.east + growLon),
    heightBound(area.south - grow, area.west - growLon),
    heightBound(area.south - grow, area.east + growLon),
  ];
  // The 4810 m region is a box of latitude and longitude, so a box with all corners inside lies inside.
  if (corners.every((h) => h === EUROPE_HEIGHT_BOUND_M)) return EUROPE_HEIGHT_BOUND_M;
  return undefined;
}

/** Every cell's sample point, exact every 32 cells and linear in between. */
function samplePointsOf(
  layout: CellLayout,
  origins: readonly (readonly [number, number, number])[],
): { lats: Float64Array; lons: Float64Array } {
  const lats = new Float64Array(layout.cellCount);
  const lons = new Float64Array(layout.cellCount);
  for (let l = 0; l < layout.lineCount; l++) {
    const k0 = layout.kMin[l] as number;
    const k1 = layout.kMax[l] as number;
    const base = (layout.offset[l] as number) - k0;
    const a = origins[l] as [number, number, number];
    for (let kA = k0; kA <= k1;) {
      const kB = Math.min(kA + ANCHOR_EVERY, k1);
      const A = positionOnLine(layout.frame, a, kA * layout.cellM);
      const B = positionOnLine(layout.frame, a, kB * layout.cellM);
      for (let k = kA; k <= kB; k++) {
        const t = kB > kA ? (k - kA) / (kB - kA) : 0;
        lats[base + k] = A.lat + (B.lat - A.lat) * t;
        lons[base + k] = A.lon + (B.lon - A.lon) * t;
      }
      kA = kB === k1 ? k1 + 1 : kB;
    }
  }
  return { lats, lons };
}

/**
 * Per cell, 1 where it must be computed: where the part of its square (a cell's half diagonal
 * around its sample point) within the area does not lie wholly inside one of the covered areas.
 * An edge of a covered area at or beyond the area's own edge bounds nothing that is shown.
 * Undefined when nothing is covered. Tested in z_v's Mercator pixels, where a covered area is a box
 * and the sample points lie on straight segments between positions exact every 32 cells: a segment
 * with both ends in a box lies in it, one with both ends beyond the same side lies outside, and
 * only the rest is tested cell by cell.
 */
function neededCells(
  layout: CellLayout,
  anchorStart: Int32Array,
  ax: Float64Array,
  ay: Float64Array,
  area: GeoRect,
  covered: readonly GeoRect[] | undefined,
  pixels: number,
): Uint8Array | undefined {
  if (covered === undefined || covered.length === 0) return undefined;
  const reach = (layout.cellM * Math.SQRT1_2) / EARTH_RADIUS_M / DEG;
  const boxes = covered
    .map((r) => {
      const poleward = Math.min(89, Math.max(Math.abs(r.north), Math.abs(r.south)) + reach);
      const reachLon = reach / Math.cos(poleward * DEG);
      const south = r.south <= area.south ? -Infinity : r.south + reach;
      const north = r.north >= area.north ? Infinity : r.north - reach;
      const west = r.west <= area.west ? -Infinity : r.west + reachLon;
      const east = r.east >= area.east ? Infinity : r.east - reachLon;
      return {
        x0: west === -Infinity ? -Infinity : mercatorX(west) * pixels - 0.5,
        x1: east === Infinity ? Infinity : mercatorX(east) * pixels - 0.5,
        y0: north === Infinity ? -Infinity : mercatorY(north) * pixels - 0.5,
        y1: south === -Infinity ? Infinity : mercatorY(south) * pixels - 0.5,
        empty: south > north || west > east,
      };
    })
    .filter((b) => !b.empty);
  const needed = new Uint8Array(layout.cellCount).fill(1);
  for (let l = 0; l < layout.lineCount; l++) {
    const k0 = layout.kMin[l] as number;
    const k1 = layout.kMax[l] as number;
    if (k1 < k0) continue;
    const base = (layout.offset[l] as number) - k0;
    for (let m = anchorStart[l] as number, kA = k0; kA <= k1; m++) {
      const kB = Math.min(kA + ANCHOR_EVERY, k1);
      const m1 = kB > kA ? m + 1 : m;
      const xa = ax[m] as number;
      const ya = ay[m] as number;
      const xb = ax[m1] as number;
      const yb = ay[m1] as number;
      for (const b of boxes) {
        const inA = xa >= b.x0 && xa <= b.x1 && ya >= b.y0 && ya <= b.y1;
        const inB = xb >= b.x0 && xb <= b.x1 && yb >= b.y0 && yb <= b.y1;
        if (inA && inB) {
          needed.fill(0, base + kA, base + kB + 1);
          break;
        }
        if (
          (xa < b.x0 && xb < b.x0) ||
          (xa > b.x1 && xb > b.x1) ||
          (ya < b.y0 && yb < b.y0) ||
          (ya > b.y1 && yb > b.y1)
        ) {
          continue;
        }
        for (let k = kA; k <= kB; k++) {
          const t = kB > kA ? (k - kA) / (kB - kA) : 0;
          const x = xa + (xb - xa) * t;
          const y = ya + (yb - ya) * t;
          if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) needed[base + k] = 0;
        }
      }
      kA = kB === k1 ? k1 + 1 : kB;
    }
  }
  return needed;
}

/** Narrows each line's range to its first and last needed cell (empty when it has none). */
function narrowToNeeded(layout: CellLayout, needed: Uint8Array, kFrom: Int32Array, kTo: Int32Array): void {
  for (let l = 0; l < layout.lineCount; l++) {
    const k0 = layout.kMin[l] as number;
    const k1 = layout.kMax[l] as number;
    const base = (layout.offset[l] as number) - k0;
    let a = k0;
    while (a <= k1 && needed[base + a] === 0) a++;
    let b = k1;
    while (b >= a && needed[base + b] === 0) b--;
    kFrom[l] = a;
    kTo[l] = b;
  }
}
