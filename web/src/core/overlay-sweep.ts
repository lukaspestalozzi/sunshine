// The `Sun & shade` cells of one instant (SHADE-2 to SHADE-5, DOM-24 to DOM-26): the convex-hull
// directional sweep. Pure apart from awaiting the terrain's tile loads.
//
// Every line of the grid (overlay-grid.ts) is a great circle pointing at the sun. It is walked from
// far upwind towards the sun's opposite direction, keeping the upper convex hull of the terrain
// samples seen so far; the tangent from a cell's eye to the hull is the cell's horizon towards the
// sun (amortised O(1) per sample, a binary search per cell). Earth curvature and refraction
// (HOR-3) are exact: with x = −s the position along the line and g = h − c·x², the tangent from an
// eye (x_p, G_p = g_p + 1.7 m) to a sample is (g_j − G_p)/(x_p − x_j) − 2c·x_p, and the hull runs on
// g unchanged. A cell sees the samples at least 5 m upwind of its sample point (HOR-4).
//
// Terrain by distance beyond the area's edge towards the sun (SHADE-3): z_v up to 1.5 km, 12 to
// 6 km, 11 to 25 km, 10 to 150 km, sampled half a pixel of that zoom apart (at the centre's
// latitude). From 6 km on, neighbouring lines share their samples in bundles of 2^ℓ lines fixed by
// line index, sampled on the bundle's centre line, which lies at most d·tan(0.125°) sideways of
// each of its lines (SHADE-3's allowance), so any split of the lines gives the same cells.
//
// Missing terrain (HOR-6, HOR-7, SHADE-4): a missing sample is not pushed, and the line remembers
// its nearest gap; the cell's upper bound is what terrain at the height bound could reach from
// there. The exact upwind cut: terrain farther than d_max cannot rise above the sun's upper edge
// e from any eye at or above the lowest ground of the cells, so lines stop there; no result
// changes. Night (SHADE-5): with the upper edge below −3.5° every cell where H is 4810 m is shade
// when its ground is known, unknown otherwise, and no terrain beyond the cells' ground is read.
//
// API:
//   computeGridPart(terrain, geometry, sun, opts): Promise<GridPart>   — the codes of lines [l0, l1).

import { CURV, heightBound, latOfMercY, pixelSizeM, tileKey, wrapIndex } from './geo';
import { boundTangent, EYE_ABOVE_GROUND, MAX_DISTANCE, MIN_DISTANCE, type HorizonProfile } from './horizon';
import { stateFor } from './sunshine';
import { OVERLAY_NIGHT_THRESHOLD, sunPosition, upperEdge } from './sun';
import { clampRow, NOT_LOADED, TILE_SIZE, type Terrain } from './terrain';
import {
  arcOf,
  CODE_NO_GROUND,
  CODE_SHADE,
  CODE_SUN,
  CODE_UNKNOWN,
  pointOf,
  vOfArc,
  type GridGeometry,
} from './overlay-grid';

/** SHADE-3's near-field zoom z_v = min(14, ⌊map zoom⌋ + 2). */
export function nearZoom(mapZoom: number): number {
  return Math.min(14, Math.floor(mapZoom) + 2);
}

/** Distances beyond the area's edge where the zoom changes (SHADE-3), metres. */
const NEAR = 1_500;
const MID = 6_000;
const FAR = 25_000;
/** SHADE-3's sideways allowance: tan(0.125°). */
const SIDEWAYS = Math.tan((0.125 * Math.PI) / 180);
/** Samples between two exactly computed positions. */
const EXACT_EVERY = 32;
/** Height bound of SHADE-5's night rule, metres. */
const NIGHT_BOUND = 4810;

export interface OverlaySun {
  azimuth: number;
  /** The sun's upper edge (DOM-22), degrees. */
  upperEdge: number;
}

/** The sun of a computed area (SHADE-2): azimuth and upper edge at its centre, the reference point. */
export function sunOfArea(lat: number, lon: number, instant: number): OverlaySun {
  const p = sunPosition(lat, lon, instant);
  return { azimuth: p.azimuth, upperEdge: upperEdge(p.elevation) };
}

/** Whether SHADE-5's night rule applies to the sun of the reference point. */
export function isNightSun(sun: OverlaySun): boolean {
  return sun.upperEdge < OVERLAY_NIGHT_THRESHOLD;
}

/**
 * Optional direct access to held tiles (the app's overlay terrain has it): the sweep then reads a
 * segment of samples that lies inside one tile from its array, with the arithmetic of TileHeights,
 * so the heights are the same as through heightAtMerc.
 */
export interface TileArrays {
  readonly tileSize: number;
  tileArray(zoom: number, x: number, y: number): Float32Array | null | undefined;
}

function hasTileArrays(t: Terrain): t is Terrain & TileArrays {
  return typeof (t as Partial<TileArrays>).tileArray === 'function';
}

export interface GridPartOptions {
  /** Lines (0-based within the geometry) to compute: [l0, l1); default all. */
  l0?: number;
  l1?: number;
  /** z_v; default from the view's map zoom. */
  nearZoom?: number;
  signal?: AbortSignal;
  /** Awaited between chunks of lines, so that the caller can take messages (cancellation). */
  pause?: () => Promise<void>;
  /** Lines per chunk. */
  chunk?: number;
  /**
   * The tests' replacement of every horizon (SEAMS.md 4; TEST-4 allows replacing the horizon
   * profile): each cell takes this profile's state at the sun; the ground is still read, and no
   * terrain beyond it.
   */
  horizon?: HorizonProfile | null;
}

export interface GridPart {
  l0: number;
  l1: number;
  /** One code per cell of the lines (CODE_*), from the first cell of line l0. */
  codes: Uint8Array;
  /** Every cell was decided by SHADE-5 alone. */
  night: boolean;
  samples: number;
  /** Samples whose tile the plan missed (never expected; they count as missing). */
  unplanned: number;
}

interface Region {
  u: number;
  sHi: number;
  sLo: number;
  zoom: number;
}

class AbortError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

/** A growable upper convex hull of points (x, g), x increasing. */
class Hull {
  x = new Float64Array(256);
  g = new Float64Array(256);
  n = 0;
  /** x of the most downwind missing sample (−∞: none). */
  gap = -Infinity;

  reset(): void {
    this.n = 0;
    this.gap = -Infinity;
  }

  copyFrom(o: Hull): void {
    if (this.x.length < o.n) {
      this.x = new Float64Array(o.x.length);
      this.g = new Float64Array(o.g.length);
    }
    this.x.set(o.x.subarray(0, o.n));
    this.g.set(o.g.subarray(0, o.n));
    this.n = o.n;
    this.gap = o.gap;
  }

  push(px: number, pg: number): void {
    const x = this.x;
    const g = this.g;
    let n = this.n;
    while (n >= 2) {
      const ax = x[n - 2];
      const ag = g[n - 2];
      // Keep the last vertex only if it lies strictly above the segment from the one before to p.
      if ((g[n - 1] - ag) * (px - ax) - (pg - ag) * (x[n - 1] - ax) > 0) break;
      n--;
    }
    if (n === x.length) {
      const nx = new Float64Array(n * 2);
      const ng = new Float64Array(n * 2);
      nx.set(x);
      ng.set(g);
      this.x = nx;
      this.g = ng;
    }
    this.x[n] = px;
    this.g[n] = pg;
    this.n = n + 1;
  }

  /** The largest slope (g_j − G)/(xp − x_j) from the eye (xp, G), right of every vertex; −∞ if empty. */
  tangent(xp: number, G: number): number {
    const n = this.n;
    if (n === 0) return -Infinity;
    const x = this.x;
    const g = this.g;
    // The smallest i ≥ 1 where the eye lies above the line through vertices i−1 and i: from there
    // on, moving left improves; the tangent vertex is i − 1 (or n − 1 when there is none).
    let lo = 1;
    let hi = n; // hi = n: none
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const ax = x[mid - 1];
      const ag = g[mid - 1];
      if ((x[mid] - ax) * (G - ag) - (g[mid] - ag) * (xp - ax) > 0) hi = mid;
      else lo = mid + 1;
    }
    const t = lo - 1;
    return (g[t] - G) / (xp - x[t]);
  }
}

/** The tile keys of a rectangle of global pixels at a zoom (columns wrap, rows clamp). */
function addPixelRect(out: Set<string>, zoom: number, c0: number, r0: number, c1: number, r1: number): void {
  const tiles = 2 ** zoom;
  const n = TILE_SIZE * tiles;
  const ty0 = Math.floor(clampRow(r0, n) / TILE_SIZE);
  const ty1 = Math.floor(clampRow(r1, n) / TILE_SIZE);
  const tx0 = Math.floor(c0 / TILE_SIZE);
  const tx1 = Math.floor(c1 / TILE_SIZE);
  for (let tx = tx0; tx <= tx1; tx++) {
    for (let ty = ty0; ty <= ty1; ty++) out.add(tileKey(zoom, wrapIndex(tx, tiles), ty));
  }
}

/** The tiles that bilinear interpolation along a straight Mercator segment reads (its pixel box). */
function addSegment(out: Set<string>, zoom: number, mx0: number, my0: number, mx1: number, my1: number): void {
  const n = TILE_SIZE * 2 ** zoom;
  const xa = Math.min(mx0, mx1) * n - 0.5;
  const xb = Math.max(mx0, mx1) * n - 0.5;
  const ya = Math.min(my0, my1) * n - 0.5;
  const yb = Math.max(my0, my1) * n - 0.5;
  addPixelRect(out, zoom, Math.floor(xa), Math.floor(ya), Math.floor(xb) + 1, Math.floor(yb) + 1);
}

/** One computation of the lines [l0, l1) of a grid at one instant. */
export class GridJob {
  readonly l0: number;
  readonly l1: number;
  readonly zv: number;
  readonly night: boolean;
  /** Per cell of the job: Mercator x, y of the sample point, ground height (NaN: unknown). */
  private readonly cx: Float64Array;
  private readonly cy: Float64Array;
  private readonly ground: Float64Array;
  /** Per cell: the height bound H (DOM-25). */
  private readonly hb: Float64Array;
  readonly codes: Uint8Array;
  private readonly first: number;
  private readonly halfPx = new Map<number, number>();
  private readonly levels: number;
  private readonly levelStart: number[] = [];
  private zMin = Infinity;
  private hMax = NIGHT_BOUND;
  /** Cells left for the sweep (not decided by the night rule). */
  private sweepNeeded: Uint8Array;
  private readonly horizon: HorizonProfile | null;
  private dTop = 0;
  private tanE: number;
  samples = 0;
  unplanned = 0;
  // Sweep state.
  private next: number;
  private hulls: Hull[] = [];
  private bundleIds: number[] = [];
  private bundleTop: number[] = [];
  private readonly pt = new Float64Array(6);
  /** The line being swept: its index, the arc position of each cell, the next cell to decide. */
  private cellS = new Float64Array(64);
  private curLine = -1;
  private nextCell = -1;
  private nextCellS = -Infinity;

  constructor(
    private readonly terrain: Terrain,
    readonly g: GridGeometry,
    readonly sun: OverlaySun,
    opts: GridPartOptions = {},
  ) {
    this.l0 = opts.l0 ?? 0;
    this.l1 = opts.l1 ?? g.nLines;
    this.zv = opts.nearZoom ?? nearZoom(g.view.zoom);
    this.night = isNightSun(sun);
    this.horizon = opts.horizon ?? null;
    this.tanE = Math.tan((sun.upperEdge * Math.PI) / 180);
    this.first = this.l0 < g.nLines ? g.offset[this.l0] : g.total;
    const last = this.l1 < g.nLines ? g.offset[this.l1] : g.total;
    const n = last - this.first;
    this.cx = new Float64Array(n);
    this.cy = new Float64Array(n);
    this.ground = new Float64Array(n);
    this.hb = new Float64Array(n);
    this.codes = new Uint8Array(n);
    this.sweepNeeded = new Uint8Array(g.nLines);
    this.next = this.l0;
    for (const z of [this.zv, 12, 11, 10]) this.halfPx.set(z, pixelSizeM(z, g.view.lat) / 2);
    // Bundle levels: 2^ℓ lines share samples from D_ℓ beyond the edge on (SHADE-3's allowance).
    const spacing = g.cellM;
    let levels = 0;
    this.levelStart.push(0);
    for (let l = 1; ; l++) {
      const d = Math.max(MID, ((2 ** l) * spacing) / 2 / SIDEWAYS);
      if (d >= MAX_DISTANCE) break;
      this.levelStart.push(d);
      levels = l;
    }
    this.levels = levels;
    for (let l = 0; l <= levels + 1; l++) {
      this.hulls.push(new Hull());
      this.bundleIds.push(NaN);
      this.bundleTop.push(0);
    }
    this.positionCells();
  }

  /** Exact sample points every 32 cells along each line, linear in Mercator in between. */
  private positionCells(): void {
    const g = this.g;
    const a = new Float64Array(3);
    const b = new Float64Array(3);
    for (let li = this.l0; li < this.l1; li++) {
      const cnt = g.count[li];
      if (!cnt) continue;
      const u = (g.kMin + li) * g.cs;
      const base = g.offset[li] - this.first;
      for (let s = 0; s < cnt; s += EXACT_EVERY) {
        const e = Math.min(s + EXACT_EVERY, cnt - 1);
        pointOf(g, u, (g.j0[li] + s) * g.cs, a);
        pointOf(g, u, (g.j0[li] + e) * g.cs, b);
        const span = e - s || 1;
        const stop = e === cnt - 1 ? cnt : e;
        for (let i = s; i < stop; i++) {
          const f = (i - s) / span;
          this.cx[base + i] = a[0] + (b[0] - a[0]) * f;
          this.cy[base + i] = a[1] + (b[1] - a[1]) * f;
        }
      }
    }
  }

  /** The z_v tiles of the cells' ground heights (SHADE-3, SHADE-5). */
  groundTiles(): string[] {
    const out = new Set<string>();
    const g = this.g;
    for (let li = this.l0; li < this.l1; li++) {
      const cnt = g.count[li];
      if (!cnt) continue;
      const base = g.offset[li] - this.first;
      for (let s = 0; s < cnt; s += EXACT_EVERY) {
        const e = Math.min(s + EXACT_EVERY, cnt - 1);
        addSegment(out, this.zv, this.cx[base + s], this.cy[base + s], this.cx[base + e], this.cy[base + e]);
      }
    }
    return [...out];
  }

  /** Reads the cells' ground heights and decides the cells of the night rule (SHADE-5). */
  readGround(): void {
    const g = this.g;
    const hb0 = heightBound(g.view.lat, g.view.lon);
    const m = g.merc;
    const uniform =
      heightBound(latOfMercY(m.y0), m.x0 * 360 - 180) === hb0 &&
      heightBound(latOfMercY(m.y0), m.x1 * 360 - 180) === hb0 &&
      heightBound(latOfMercY(m.y1), m.x0 * 360 - 180) === hb0 &&
      heightBound(latOfMercY(m.y1), m.x1 * 360 - 180) === hb0;
    this.readGrounds(0, this.ground.length);
    for (let li = this.l0; li < this.l1; li++) {
      const cnt = g.count[li];
      if (!cnt) continue;
      const base = g.offset[li] - this.first;
      let open = false;
      for (let i = 0; i < cnt; i++) {
        const c = base + i;
        let h = this.ground[c];
        if (h === NOT_LOADED) {
          this.unplanned++;
          h = NaN;
        }
        const hbc = uniform ? hb0 : heightBound(latOfMercY(this.cy[c]), this.cx[c] * 360 - 180);
        this.ground[c] = h;
        this.hb[c] = hbc;
        if (h !== h) {
          this.codes[c] = CODE_NO_GROUND;
          continue;
        }
        if (this.night && hbc === NIGHT_BOUND) {
          this.codes[c] = CODE_SHADE;
          continue;
        }
        open = true;
        if (h < this.zMin) this.zMin = h;
        if (hbc > this.hMax) this.hMax = hbc;
      }
      this.sweepNeeded[li] = open ? 1 : 0;
    }
    if (this.horizon) {
      const st = stateFor(this.horizon, this.sun.azimuth, this.sun.upperEdge);
      const code = st === 'sun' ? CODE_SUN : st === 'shade' ? CODE_SHADE : CODE_UNKNOWN;
      this.codes.fill(code);
      this.sweepNeeded.fill(0);
      return;
    }
    // The exact upwind cut (beyond the farthest cell, at most one cell beyond the edge).
    if (this.zMin < Infinity) {
      const rise = this.hMax - this.zMin;
      const t2 = this.tanE * this.tanE + 4 * CURV * Math.max(0, rise);
      const dCut = (-this.tanE + Math.sqrt(t2)) / (2 * CURV);
      this.dTop = Math.min(MAX_DISTANCE, dCut + g.cellM);
    }
  }

  /** The cells' ground at z_v (NaN: unknown, NOT_LOADED: not planned): from the held tile's array
   * when the four pixels lie in one tile, with the arithmetic of TileHeights, else heightAtMerc. */
  private readGrounds(first: number, count: number): void {
    const t = this.terrain;
    const zv = this.zv;
    const cx = this.cx;
    const cy = this.cy;
    const out = this.ground;
    const arrays = hasTileArrays(t) ? t : null;
    const size = arrays ? arrays.tileSize : 0;
    const n = size * 2 ** zv;
    let tile: Float32Array | null | undefined = undefined;
    let ctx = -1;
    let cty = -1;
    for (let c = first; c < first + count; c++) {
      const mx = cx[c];
      const my = cy[c];
      if (arrays) {
        const px = mx * n - 0.5;
        const py = my * n - 0.5;
        const x0 = Math.floor(px);
        const y0 = Math.floor(py);
        const tx = Math.floor(x0 / size);
        const ty = Math.floor(y0 / size);
        const ic = x0 - tx * size;
        const ir = y0 - ty * size;
        if (x0 >= 0 && y0 >= 0 && x0 + 1 < n && ic < size - 1 && ir < size - 1) {
          if (tx !== ctx || ty !== cty) {
            tile = arrays.tileArray(zv, tx, ty);
            ctx = tx;
            cty = ty;
          }
          if (tile === null) {
            out[c] = NaN;
            continue;
          }
          if (tile !== undefined) {
            const fx = px - x0;
            const fy = py - y0;
            const k = ir * size + ic;
            const a = tile[k];
            const b = tile[k + 1];
            const d0 = tile[k + size];
            const d1 = tile[k + size + 1];
            out[c] = (a + (b - a) * fx) * (1 - fy) + (d0 + (d1 - d0) * fx) * fy;
            continue;
          }
        }
      }
      out[c] = t.heightAtMerc(zv, mx, my, null);
    }
  }

  /** Whether no cell needs the sweep (every cell decided by its ground or the night rule). */
  get decided(): boolean {
    for (let li = this.l0; li < this.l1; li++) if (this.sweepNeeded[li]) return false;
    return true;
  }

  // ---- the schedule of samples ----------------------------------------------------------------

  private lineU(li: number): number {
    return (this.g.kMin + li) * this.g.cs;
  }

  /** The lines of a bundle (level ℓ, index b) present in the grid, as 0-based line indices. */
  private bundleLines(level: number, b: number): [number, number] {
    const g = this.g;
    const size = 2 ** level;
    const k0 = Math.max(g.kMin, b * size);
    const k1 = Math.min(g.kMin + g.nLines - 1, (b + 1) * size - 1);
    return [k0 - g.kMin, k1 - g.kMin];
  }

  /** A bundle's centre line u and its exit v (the largest of its lines that have cells). */
  private bundleInfo(level: number, b: number): { u: number; vx: number } {
    const g = this.g;
    const [a, z] = this.bundleLines(level, b);
    let vx = -Infinity;
    for (let li = a; li <= z; li++) if (g.count[li] && g.vExit[li] > vx) vx = g.vExit[li];
    const u = ((a + z) / 2 + g.kMin) * g.cs;
    return { u, vx };
  }

  /** The regions of a bundle at level ≥ 1 within topV, and the top its children continue from. */
  private bundleRegions(level: number, b: number, topV: number | null, out: Region[]): { childTop: number; u: number } {
    const { u, vx } = this.bundleInfo(level, b);
    const sE = arcOf(u, vx);
    const top = topV === null ? vOfArc(u, sE + this.dTop) : topV;
    const bottom = vOfArc(u, sE + this.levelStart[level]);
    if (top > bottom) {
      const sHi = arcOf(u, top);
      const sLo = arcOf(u, bottom);
      const sFar = sE + FAR;
      if (sHi > sFar) out.push({ u, sHi, sLo: Math.max(sLo, sFar), zoom: 10 });
      if (sFar > sLo) out.push({ u, sHi: Math.min(sHi, sFar), sLo, zoom: 11 });
    }
    return { childTop: Math.min(top, bottom), u };
  }

  /** The regions of a line from topV down to just upwind of its last cell, with the zooms of SHADE-3. */
  private lineRegions(li: number, topV: number | null, out: Region[]): void {
    const g = this.g;
    const u = this.lineU(li);
    const sE = arcOf(u, g.vExit[li]);
    const sHi0 = topV === null ? sE + this.dTop : arcOf(u, topV);
    const sEnd = arcOf(u, g.j0[li] * g.cs) + MIN_DISTANCE;
    const bounds: [number, number][] = [
      [sE + FAR, 10],
      [sE + MID, 11],
      [sE + NEAR, 12],
      [-Infinity, this.zv],
    ];
    let hi = sHi0;
    for (const [lo, zoom] of bounds) {
      const sLo = Math.max(lo, sEnd);
      if (hi > sLo) out.push({ u, sHi: hi, sLo, zoom });
      if (sLo === sEnd && lo < sEnd) break;
      hi = Math.min(hi, lo);
    }
  }

  /** Walks the sample regions of the lines needing a sweep, in processing order. */
  private schedule(visit: (kind: 'bundle' | 'line', level: number, id: number, regions: Region[]) => void): void {
    const ids = new Array<number>(this.levels + 1).fill(NaN);
    const tops = new Array<number | null>(this.levels + 2).fill(null);
    for (let li = this.l0; li < this.l1; li++) {
      if (!this.sweepNeeded[li]) continue;
      const k = this.g.kMin + li;
      for (let l = this.levels; l >= 1; l--) {
        const b = Math.floor(k / 2 ** l);
        if (ids[l] === b) continue;
        ids[l] = b;
        for (let m = l - 1; m >= 1; m--) ids[m] = NaN;
        const regions: Region[] = [];
        const r = this.bundleRegions(l, b, l === this.levels ? null : tops[l + 1], regions);
        tops[l] = r.childTop;
        visit('bundle', l, b, regions);
      }
      const regions: Region[] = [];
      this.lineRegions(li, this.levels >= 1 ? tops[1] : null, regions);
      visit('line', 0, li, regions);
    }
  }

  /** The exact position at arc length s on line u, as Mercator into pt[o], pt[o + 1]. */
  private exact(u: number, s: number, o: number): void {
    pointOf(this.g, u, vOfArc(u, s), this.pt, o);
  }

  /** The tiles of every sample upwind of the cells (call after readGround). */
  upwindTiles(): string[] {
    const out = new Set<string>();
    const pt = this.pt;
    this.schedule((_kind, _level, _id, regions) => {
      for (const r of regions) {
        const step = this.halfPx.get(r.zoom)!;
        const n = Math.ceil((r.sHi - r.sLo) / step);
        for (let a = 0; a < n; a += EXACT_EVERY) {
          const e = Math.min(a + EXACT_EVERY, n - 1);
          this.exact(r.u, r.sHi - a * step, 0);
          this.exact(r.u, r.sHi - e * step, 3);
          addSegment(out, r.zoom, pt[0], pt[1], pt[3], pt[4]);
        }
      }
    });
    return [...out];
  }

  // ---- the sweep ------------------------------------------------------------------------------

  /** Pushes the samples of a region into the hull; before each sample, the cells it must not reach. */
  private sweepRegion(hull: Hull, r: Region): void {
    const t = this.terrain;
    const arrays = hasTileArrays(t) ? t : null;
    const pt = this.pt;
    const step = this.halfPx.get(r.zoom)!;
    const n = Math.ceil((r.sHi - r.sLo) / step);
    for (let a = 0; a < n; a += EXACT_EVERY) {
      const e = Math.min(a + EXACT_EVERY, n - 1);
      this.exact(r.u, r.sHi - a * step, 0);
      this.exact(r.u, r.sHi - e * step, 3);
      const mx0 = pt[0];
      const my0 = pt[1];
      const span = e - a || 1;
      const dmx = (pt[3] - mx0) / span;
      const dmy = (pt[4] - my0) / span;
      const stop = e === n - 1 ? n : e;
      // The fast path: the segment's bilinear footprint lies inside one held tile.
      let arr: Float32Array | null | undefined;
      let nPx = 0;
      let tx0 = 0;
      let ty0 = 0;
      if (arrays) {
        const size = arrays.tileSize;
        nPx = size * 2 ** r.zoom;
        const xa = Math.floor(Math.min(mx0, pt[3]) * nPx - 0.5);
        const xb = Math.floor(Math.max(mx0, pt[3]) * nPx - 0.5) + 1;
        const ya = Math.floor(Math.min(my0, pt[4]) * nPx - 0.5);
        const yb = Math.floor(Math.max(my0, pt[4]) * nPx - 0.5) + 1;
        tx0 = Math.floor(xa / size);
        ty0 = Math.floor(ya / size);
        if (xa >= 0 && ya >= 0 && xb < nPx && yb < nPx && tx0 === Math.floor(xb / size) && ty0 === Math.floor(yb / size)) {
          arr = arrays.tileArray(r.zoom, tx0, ty0);
        }
      }
      if (arr === null) {
        // The whole segment is missing (HOR-6).
        for (let i = a; i < stop; i++) {
          const s = r.sHi - i * step;
          if (s - MIN_DISTANCE < this.nextCellS) this.queryCells(hull, s - MIN_DISTANCE);
          this.samples++;
          if (-s > hull.gap) hull.gap = -s;
        }
        continue;
      }
      if (arr) {
        const size = arrays!.tileSize;
        const ox = tx0 * size;
        const oy = ty0 * size;
        for (let i = a; i < stop; i++) {
          const s = r.sHi - i * step;
          if (s - MIN_DISTANCE < this.nextCellS) this.queryCells(hull, s - MIN_DISTANCE);
          const f = i - a;
          const px = (mx0 + dmx * f) * nPx - 0.5;
          const py = (my0 + dmy * f) * nPx - 0.5;
          const x0 = Math.floor(px);
          const y0 = Math.floor(py);
          const fx = px - x0;
          const fy = py - y0;
          const k = (y0 - oy) * size + (x0 - ox);
          const pa = arr[k];
          const pb = arr[k + 1];
          const pc = arr[k + size];
          const pd = arr[k + size + 1];
          const h = (pa + (pb - pa) * fx) * (1 - fy) + (pc + (pd - pc) * fx) * fy;
          this.samples++;
          hull.push(-s, h - CURV * s * s);
        }
        continue;
      }
      for (let i = a; i < stop; i++) {
        const s = r.sHi - i * step;
        if (s - MIN_DISTANCE < this.nextCellS) this.queryCells(hull, s - MIN_DISTANCE);
        const f = i - a;
        let h = t.heightAtMerc(r.zoom, mx0 + dmx * f, my0 + dmy * f, null);
        this.samples++;
        if (h === NOT_LOADED) {
          this.unplanned++;
          h = NaN;
        }
        if (h !== h) {
          if (-s > hull.gap) hull.gap = -s;
          continue;
        }
        hull.push(-s, h - CURV * s * s);
      }
    }
  }

  /** Decides the pending cells of the current line whose sample point lies beyond `limit` (s > limit). */
  private queryCells(hull: Hull, limit: number): void {
    const g = this.g;
    const li = this.curLine;
    const base = g.offset[li] - this.first;
    const cellS = this.cellS;
    while (this.nextCell >= 0) {
      const s = cellS[this.nextCell];
      if (s <= limit) break;
      const c = base + this.nextCell;
      this.nextCell--;
      if (this.codes[c] === CODE_NO_GROUND || (this.night && this.hb[c] === NIGHT_BOUND)) continue;
      const h = this.ground[c];
      const xp = -s;
      const G = h - CURV * s * s + EYE_ABOVE_GROUND;
      const slope = hull.tangent(xp, G);
      const tLow = slope === -Infinity ? -Infinity : slope - 2 * CURV * xp;
      const tanE = this.tanE;
      let code: number;
      if (hull.gap === -Infinity) code = tanE > tLow ? CODE_SUN : CODE_SHADE;
      else {
        const up = boundTangent(xp - hull.gap, h + EYE_ABOVE_GROUND, this.hb[c]);
        if (up <= tLow) code = tanE > tLow ? CODE_SUN : CODE_SHADE;
        else if (tanE > up) code = CODE_SUN;
        else if (tanE <= tLow) code = CODE_SHADE;
        else code = CODE_UNKNOWN;
      }
      this.codes[c] = code;
    }
    this.nextCellS = this.nextCell >= 0 ? cellS[this.nextCell] : -Infinity;
  }

  private startLine(li: number): void {
    const g = this.g;
    const cnt = g.count[li];
    if (this.cellS.length < cnt) this.cellS = new Float64Array(cnt * 2);
    const u = this.lineU(li);
    for (let i = 0; i < cnt; i++) this.cellS[i] = arcOf(u, (g.j0[li] + i) * g.cs);
    this.curLine = li;
    this.nextCell = cnt - 1;
    this.nextCellS = cnt ? this.cellS[cnt - 1] : -Infinity;
  }

  /** Sweeps up to `maxLines` more lines; true when every line is done. */
  sweep(maxLines: number): boolean {
    let done = 0;
    while (this.next < this.l1 && done < maxLines) {
      const li = this.next++;
      if (!this.sweepNeeded[li]) continue;
      done++;
      const k = this.g.kMin + li;
      for (let l = this.levels; l >= 1; l--) {
        const b = Math.floor(k / 2 ** l);
        if (this.bundleIds[l] === b) continue;
        this.bundleIds[l] = b;
        for (let m = l - 1; m >= 1; m--) this.bundleIds[m] = NaN;
        const hull = this.hulls[l];
        if (l === this.levels) hull.reset();
        else hull.copyFrom(this.hulls[l + 1]);
        const regions: Region[] = [];
        const r = this.bundleRegions(l, b, l === this.levels ? null : this.bundleTop[l + 1], regions);
        this.bundleTop[l] = r.childTop;
        for (const reg of regions) this.sweepRegion(hull, reg);
      }
      const hull = this.hulls[0];
      if (this.levels >= 1) hull.copyFrom(this.hulls[1]);
      else hull.reset();
      const regions: Region[] = [];
      this.lineRegions(li, this.levels >= 1 ? this.bundleTop[1] : null, regions);
      this.startLine(li);
      for (const reg of regions) this.sweepRegion(hull, reg);
      this.queryCells(hull, -Infinity);
      this.nextCellS = -Infinity;
    }
    return this.next >= this.l1;
  }
}

/**
 * Computes the codes of the lines [l0, l1) of a grid at one instant (SHADE-2 to SHADE-5): loads
 * the cells' ground tiles, then (unless SHADE-5 decides every cell) the upwind tiles, then sweeps.
 */
export async function computeGridPart(terrain: Terrain, g: GridGeometry, sun: OverlaySun, opts: GridPartOptions = {}): Promise<GridPart> {
  const check = () => {
    if (opts.signal?.aborted) throw new AbortError();
  };
  // A load that waits for a slow server ends at once when the signal aborts.
  const load = (keys: string[]): Promise<void> => {
    const signal = opts.signal;
    if (!signal) return terrain.load(keys);
    return new Promise<void>((resolve, reject) => {
      const onAbort = () => reject(new AbortError());
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
      terrain.load(keys, signal).then(
        () => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        },
        (e) => {
          signal.removeEventListener('abort', onAbort);
          reject(e);
        },
      );
    });
  };
  // Between the phases, as between chunks of lines: the caller can take messages (PERF-8, SHADE-12).
  const between = async () => {
    if (opts.pause) await opts.pause();
    check();
  };
  const job = new GridJob(terrain, g, sun, opts);
  if (terrain.usesTiles) {
    const keys = job.groundTiles();
    await between();
    if (keys.length) {
      await load(keys);
      await between();
    }
  }
  job.readGround();
  const night = job.decided && job.night;
  if (!job.decided) {
    await between();
    if (terrain.usesTiles) {
      const keys = job.upwindTiles();
      await between();
      if (keys.length) {
        await load(keys);
        await between();
      }
    }
    const chunk = opts.chunk ?? 16;
    while (!job.sweep(chunk)) {
      if (opts.pause) await opts.pause();
      check();
    }
  }
  return { l0: job.l0, l1: job.l1, codes: job.codes, night, samples: job.samples, unplanned: job.unplanned };
}
