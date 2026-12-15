// The overlay's grid and the cells of one step (OVL-3, OVL-4, LOOK-3; D4.3, D8 decision 11).
//
// Every cell is decided at one point, its sample point (the cell's centre), by LIGHT-1: with the one
// sun position of the map view's centre (OVL-3) it is night, or the sun's upper edge e is compared
// with the horizon of the sample point towards the sun (TERR-4, TERR-5). Only that one direction is
// needed, and only whether the terrain rises to e, so the test is one of heights: terrain at
// distance d of height h shades a point of ground height h_eye when h − tan(e)·d − C·d² ≥ h_eye
// (C = (1 − k) / 2R, EARTH-3); a gap in the data at distance d leaves the point unknown when terrain
// rising to the height bound H there would (H − tan(e)·d − C·d² ≥ h_eye, TERR-5).
//
// The sweep. Rays from all cells run in one direction, so they are shared: the terrain is sampled
// once along parallel great circles ("lines") in the sun's direction, `LINE_SPACING_M` apart, at the
// zoom that TERR-4 gives for each distance. For a point on a line, the largest h − tan(e)·d − C·d²
// within each band of distances is a sliding-window maximum over the line's samples, found for all
// the line's points in one pass (the curvature term is taken linearly on short sub-bands, within a
// 0.01°). A cell takes the two lines on either side of it and interpolates linearly across
// (as TERR-4 interpolates between grid azimuths); a gap counts if either line has one (as TERR-5's
// upper bound is the larger of the two neighbours'). The nearest `NEAR_M` of every cell's own ray are
// traced exactly from its sample point on zoom 14, where terrain next to the cell decides most.
//
// Nothing is read at night (SKY-4). Rays end where nothing up to H can rise to the sun ("stopping
// where the sun can never be", TERR-4), so a high sun reads few distant tiles (BUDGET-5). The tiles are
// asked for before they are read, and only those that are read; the near parts read the tiles of the
// cells and the lines, and ask for a tile that those did not have when they meet it.
//
// OVL-4 against the point's own horizon (`ref-65`, two grid azimuths per cell): 99.90 % to 99.97 % of
// the cells agree at Lauterbrunnen and Interlaken, in December and June, at map zoom 12.

import { MAX_LATITUDE, metresPerPt, project, unproject, worldSize, wrapLongitude } from './earth.ts';
import { heightBound } from './horizon.ts';
import { type SunPosition, sunPosition } from './sun.ts';
import { isNight, sunUpperEdge } from './sunshine.ts';
import { type Terrain, TileNotEnsuredError } from './terrain.ts';
import type { Instant, LatLon, TileKey, ViewArea } from './types.ts';

/** Cells are squares of cellPt on a lattice fixed to the world at `zoom`: cell (c, r) covers the world pt
 *  [c * cellPt, (c + 1) * cellPt) x [r * cellPt, (r + 1) * cellPt). The lattice does not move with the view,
 *  so cells of two views of one zoom and cell size coincide (OVL-8). */
export interface OverlayGrid {
  readonly zoom: number;
  readonly cellPt: number;
  readonly c0: number;
  readonly r0: number;
  readonly cols: number;
  readonly rows: number;
  /** The centre of the map view whose sun the overlay uses (OVL-3); where absent, the middle of the cells. */
  readonly centre?: LatLon;
}

/** OVL-9: the cell size and the time step of the named resolutions (`Custom` is the user's). */
export const RESOLUTIONS = {
  Fast: { cellPt: 4, stepMin: 10 },
  Normal: { cellPt: 2, stepMin: 5 },
  Detailed: { cellPt: 1, stepMin: 5 },
} as const;

/** The cells that the resting view shows, with at most the cells that its edge cuts (OVL-3). */
export function overlayGrid(view: ViewArea, cellPt: number): OverlayGrid {
  if (!(cellPt > 0)) throw new RangeError(`a cell is larger than 0 pt, not ${cellPt}`);
  const size = worldSize(view.zoom);
  const c = project(view.centre, view.zoom);
  const x0 = c.x - view.widthPt / 2;
  const x1 = c.x + view.widthPt / 2;
  // The world ends at its top and bottom (EARTH-2); it repeats east and west.
  const y0 = Math.max(0, c.y - view.heightPt / 2);
  const y1 = Math.min(size, c.y + view.heightPt / 2);
  const c0 = Math.floor(x0 / cellPt);
  const r0 = Math.floor(y0 / cellPt);
  return {
    zoom: view.zoom,
    cellPt,
    c0,
    r0,
    cols: Math.max(0, Math.ceil(x1 / cellPt) - c0),
    rows: Math.max(0, Math.ceil(y1 / cellPt) - r0),
    centre: view.centre,
  };
}

/** The sample point of the cell in column `col` and row `row` of the grid (from 0, from the north-west): its centre. */
export function cellPoint(grid: OverlayGrid, col: number, row: number): LatLon {
  const p = unproject({ x: (grid.c0 + col + 0.5) * grid.cellPt, y: (grid.r0 + row + 0.5) * grid.cellPt }, grid.zoom);
  return { lat: p.lat, lon: wrapLongitude(p.lon) };
}

/** The centre of the map view (OVL-3), or the middle of the grid's cells. */
export function gridCentre(grid: OverlayGrid): LatLon {
  if (grid.centre !== undefined) return grid.centre;
  const p = unproject(
    { x: (grid.c0 + grid.cols / 2) * grid.cellPt, y: (grid.r0 + grid.rows / 2) * grid.cellPt },
    grid.zoom,
  );
  return { lat: p.lat, lon: wrapLongitude(p.lon) };
}

/** OVL-3: the one sun position of an overlay, that of the map view's centre at the instant. */
export function overlaySun(grid: OverlayGrid, t: Instant): SunPosition {
  return sunPosition(t, gridCentre(grid));
}

export const CELL_SUN = 0,
  CELL_SHADE = 1,
  CELL_UNKNOWN = 2,
  CELL_NIGHT = 3;

/** D8 decision 11: the hatching is 2 pt of Hatch in every 8 pt, measured across the stripes, at 45°. */
const HATCH_PERIOD_PT = 8;
const HATCH_STRIPE_PT = 2;

/** The hatching of LOOK-3 in world pt, fixed to the terrain: true where a Hatch stripe lies. */
export function hatchAt(worldXPt: number, worldYPt: number): boolean {
  const across = (worldXPt + worldYPt) / Math.SQRT2;
  const phase = ((across % HATCH_PERIOD_PT) + HATCH_PERIOD_PT) % HATCH_PERIOD_PT;
  return phase < HATCH_STRIPE_PT;
}

// --- The sweep -----------------------------------------------------------------------------------

const RAD = Math.PI / 180;
/** EARTH-3. */
const EARTH_RADIUS_M = 6_371_000;
const CURVE = (1 - 0.13) / (2 * EARTH_RADIUS_M);
const TILE_PX = 512;
const SIN_MAX_LATITUDE = Math.sin(MAX_LATITUDE * RAD);
/** TERR-4: distances and zooms. */
const NEAREST_M = 5;
const FARTHEST_M = 150_000;
const BANDS = [
  { zoom: 14, from: NEAREST_M, to: 1_500 },
  { zoom: 12, from: 1_500, to: 6_000 },
  { zoom: 11, from: 6_000, to: 25_000 },
  { zoom: 10, from: 25_000, to: FARTHEST_M },
] as const;
const EYE_ZOOM = 14;
/** The near part of a cell's ray samples where it crosses a column or a row of pixel centres of zoom 14. */
const NEAR_SAMPLES_PER_PX = 1;
/** The sweep's lines, from `NEAR_M` on, sample once per pixel along their main axis. Measured at
 *  Lauterbrunnen (`ref-65`): 40 % fewer samples than at every crossing, 0.01 % fewer cells agreeing. */
const LINE_SAMPLES_PER_PX = 1;
const LINE_MAJOR_ONLY = true;
/** Exact positions on a ray every this many pixels; between them it is straight in pixel coordinates. */
const ANCHOR_PX = 32;
/** The part of each cell's ray that is traced from the cell's own sample point. Measured at
 *  Lauterbrunnen (`ref-65`), the cells agreeing with their points: 99.87 % at 50 m, 99.91 % at 100 m,
 *  99.93 % at 200 m. */
export const NEAR_M = 100;
/** The largest distance between the lines of the sweep, in metres; the cell's size where that is smaller.
 *  Measured at Lauterbrunnen with 52 m cells (`Fast` at map zoom 12, `Normal` at 11), the cells agreeing
 *  with their points: 99.94 % and 99.91 % with lines 26 m apart, 99.87 % and 99.81 % at 40 m, 99.81 % and
 *  99.74 % at 52 m; 40 m takes a third less time than 26 m. */
export const LINE_SPACING_M = 40;
/** Lines whose tiles are asked for together. */
const LINES_PER_BATCH = 48;
/** A tile that is missing again right after it was asked for is asked for at most this often. */
const RETRIES = 8;

const codeOf = (z: number, x: number, y: number): number => (z * 16384 + y) * 16384 + x;

/** Tiles to ask for, each once, in the order in which they were met. */
class Needs {
  readonly keys: TileKey[] = [];
  readonly #codes = new Set<number>();
  #last = -1;

  /** The tiles of the pixels that the bilinear interpolation at (x, y) of zoom z reads (TERR-1). */
  at(z: number, x: number, y: number): void {
    if (Number.isNaN(x) || Number.isNaN(y)) return;
    const worldPx = TILE_PX << z;
    let x0 = Math.floor(x);
    const fx = x - x0;
    let y0 = Math.floor(y);
    let fy = y - y0;
    if (y0 < 0) {
      y0 = 0;
      fy = 0;
    } else if (y0 >= worldPx - 1) {
      y0 = worldPx - 1;
      fy = 0;
    }
    if (x0 < 0 || x0 >= worldPx) x0 = ((x0 % worldPx) + worldPx) % worldPx;
    const tx = x0 >> 9;
    const ty = y0 >> 9;
    const code = codeOf(z, tx, ty);
    if (code !== this.#last) {
      this.#last = code;
      this.add(z, tx, ty);
    }
    const tx1 = fx > 0 && (x0 & 511) === 511 ? (x0 + 1 === worldPx ? 0 : (x0 + 1) >> 9) : tx;
    const ty1 = fy > 0 && (y0 & 511) === 511 ? (y0 + 1) >> 9 : ty;
    if (tx1 !== tx) this.add(z, tx1, ty);
    if (ty1 !== ty) {
      this.add(z, tx, ty1);
      if (tx1 !== tx) this.add(z, tx1, ty1);
    }
  }

  add(z: number, x: number, y: number): void {
    const c = codeOf(z, x, y);
    if (this.#codes.has(c)) return;
    this.#codes.add(c);
    this.keys.push({ z, x, y });
  }
}

/** Samples along a ray: the distance and the global pixel position on the band's zoom. */
class Samples {
  u = new Float64Array(1024);
  x = new Float64Array(1024);
  y = new Float64Array(1024);
  h = new Float32Array(1024);
  n = 0;

  push(u: number, x: number, y: number): void {
    if (this.n === this.u.length) {
      const grow = <T extends Float64Array | Float32Array>(a: T): T => {
        const b = new (a.constructor as new (n: number) => T)(a.length * 2);
        b.set(a);
        return b;
      };
      this.u = grow(this.u);
      this.x = grow(this.x);
      this.y = grow(this.y);
      this.h = grow(this.h);
    }
    this.u[this.n] = u;
    this.x[this.n] = x;
    this.y[this.n] = y;
    this.n++;
  }
}

/**
 * The samples of a straight piece of a ray in pixel coordinates, from distance uA (included) to uB
 * (excluded): its start, and wherever it crosses a column or row of pixel centres (and, with two
 * lines per pixel, the lines halfway between), where the bilinear terrain has its creases (TERR-1);
 * with `majorOnly`, only the crossings of the lines across its main direction.
 */
function walkSegment(
  out: Samples,
  uA: number,
  uB: number,
  xA: number,
  yA: number,
  xB: number,
  yB: number,
  lines: number,
  majorOnly = false,
): void {
  out.push(uA, xA, yA);
  if (!(uB > uA) || Number.isNaN(xA + yA + xB + yB)) return;
  const len = uB - uA;
  const ax = (xB - xA) / len;
  const ay = (yB - yA) / len;
  const stepX = ax === 0 ? Number.POSITIVE_INFINITY : 1 / (lines * Math.abs(ax));
  const stepY = ay === 0 ? Number.POSITIVE_INFINITY : 1 / (lines * Math.abs(ay));
  const columnX = (ax > 0 ? Math.floor(xA * lines) + 1 : Math.ceil(xA * lines) - 1) / lines;
  const rowY = (ay > 0 ? Math.floor(yA * lines) + 1 : Math.ceil(yA * lines) - 1) / lines;
  let nextX = ax === 0 ? Number.POSITIVE_INFINITY : uA + (columnX - xA) / ax;
  let nextY = ay === 0 ? Number.POSITIVE_INFINITY : uA + (rowY - yA) / ay;
  if (majorOnly) {
    if (Math.abs(ax) >= Math.abs(ay)) nextY = Number.POSITIVE_INFINITY;
    else nextX = Number.POSITIVE_INFINITY;
  }
  for (;;) {
    const d = Math.min(nextX, nextY);
    if (!(d < uB)) break;
    out.push(d, xA + ax * (d - uA), yA + ay * (d - uA));
    if (nextX === d) nextX += stepX;
    if (nextY === d) nextY += stepY;
  }
}

/** A unit vector of the sphere as global pixel coordinates of a world of `worldPx` pixels (TERR-1);
 *  the longitude is unwrapped to lie within 180° of `lonRef` (radians), so that rays stay continuous. */
function toPixel(vx: number, vy: number, vz: number, worldPx: number, lonRef: number, out: Float64Array): void {
  if (Math.abs(vz) > SIN_MAX_LATITUDE) {
    out[0] = Number.NaN;
    out[1] = Number.NaN;
    return;
  }
  let lon = Math.atan2(vy, vx);
  if (lon - lonRef > Math.PI) lon -= 2 * Math.PI;
  else if (lon - lonRef < -Math.PI) lon += 2 * Math.PI;
  out[0] = (lon / (2 * Math.PI) + 0.5) * worldPx - 0.5;
  out[1] = (0.5 - Math.log((1 + vz) / (1 - vz)) / (4 * Math.PI)) * worldPx - 0.5;
}

/** Pieces of a band of distances on which C·d² is taken as its chord, within about 2·10⁻⁴ of the distance in height (0.01°). */
function subBands(from: number, to: number): { lo: number; hi: number }[] {
  const out: { lo: number; hi: number }[] = [];
  for (let a = from; a < to; ) {
    const err = Math.max(0.05, 2e-4 * a);
    const b = Math.min(to, a + 2 * Math.sqrt(err / CURVE));
    out.push({ lo: a, hi: b });
    a = b;
  }
  return out;
}

/** Runs `work` again after asking for a tile that it met unasked, or that the terrain dropped from memory meanwhile;
 *  `work` resumes where it stopped. */
async function withTiles<T>(terrain: Terrain, signal: AbortSignal | undefined, work: () => T): Promise<T> {
  let previous = '';
  let again = 0;
  for (;;) {
    try {
      return work();
    } catch (error) {
      if (!(error instanceof TileNotEnsuredError)) throw error;
      const id = `${error.key.z}/${error.key.x}/${error.key.y}`;
      again = id === previous ? again + 1 : 0;
      previous = id;
      if (again >= RETRIES) throw new Error(`the terrain keeps dropping the elevation tile ${id} before it is read`);
      signal?.throwIfAborted();
      await terrain.ensure([error.key]);
      signal?.throwIfAborted();
    }
  }
}

async function ensure(terrain: Terrain, keys: readonly TileKey[], signal: AbortSignal | undefined): Promise<void> {
  if (keys.length === 0) return;
  signal?.throwIfAborted();
  await terrain.ensure(keys);
  signal?.throwIfAborted();
}

/** The overlay's options; `sun` replaces the computed sun (a stated sun may give its upper edge, `StatedSun`). */
export interface OverlayOptions {
  readonly sun?: SunPosition;
  readonly signal?: AbortSignal;
}

/** One byte per cell, row by row from the north-west. At night every cell is CELL_NIGHT and no tile is read (SKY-4). */
export async function computeOverlayStep(
  terrain: Terrain,
  grid: OverlayGrid,
  t: Instant,
  opts?: OverlayOptions,
): Promise<Uint8Array> {
  const signal = opts?.signal;
  signal?.throwIfAborted();
  const n = grid.cols * grid.rows;
  const cells = new Uint8Array(n);
  const sun = opts?.sun ?? overlaySun(grid, t);
  const edge = sunUpperEdge(sun);
  if (isNight(edge)) return cells.fill(CELL_NIGHT);
  if (n === 0) return cells;
  // A sun at or above the zenith is above every horizon.
  if (edge >= 90) return cells.fill(CELL_SUN);
  const tanE = Math.tan(edge * RAD);
  const az = sun.azimuth * RAD;
  const sinA = Math.sin(az);
  const cosA = Math.cos(az);

  // The frame of the sweep: the centre O, the direction of the sun there (t0) and the pole of the
  // great circle through O towards the sun (p). A point X = (n0·cos β + p·sin β)·cos α + t0·sin α lies
  // α·R along the line β·R across; the lines are the great circles of constant β, with direction t0.
  const centre = gridCentre(grid);
  const lat0 = centre.lat * RAD;
  const lon0 = centre.lon * RAD;
  const n0x = Math.cos(lat0) * Math.cos(lon0);
  const n0y = Math.cos(lat0) * Math.sin(lon0);
  const n0z = Math.sin(lat0);
  const ex = -Math.sin(lon0);
  const ey = Math.cos(lon0);
  const nx = -Math.sin(lat0) * Math.cos(lon0);
  const ny = -Math.sin(lat0) * Math.sin(lon0);
  const nz = Math.cos(lat0);
  const t0x = ex * sinA + nx * cosA;
  const t0y = ey * sinA + ny * cosA;
  const t0z = nz * cosA;
  const px = n0y * t0z - n0z * t0y;
  const py = n0z * t0x - n0x * t0z;
  const pz = n0x * t0y - n0y * t0x;

  // The cells: sample points, their place in the frame, their ground (h_eye, TERR-4) and H (TERR-5).
  const cellM = grid.cellPt * metresPerPt(centre.lat, grid.zoom);
  const spacing = Math.min(LINE_SPACING_M, cellM);
  const lat = new Float64Array(n);
  const lon = new Float64Array(n);
  const along = new Float64Array(n);
  const across = new Float64Array(n);
  const eye = new Float64Array(n);
  const bound = new Float64Array(n);
  const eyeX = new Float64Array(n);
  const eyeY = new Float64Array(n);
  const eyeWorld = TILE_PX * 2 ** EYE_ZOOM;
  const eyeNeeds = new Needs();
  for (let row = 0, k = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++, k++) {
      const p = cellPoint(grid, col, row);
      lat[k] = p.lat;
      lon[k] = p.lon;
      bound[k] = heightBound(p);
      const phi = p.lat * RAD;
      const lam = p.lon * RAD;
      const vx = Math.cos(phi) * Math.cos(lam);
      const vy = Math.cos(phi) * Math.sin(lam);
      const vz = Math.sin(phi);
      along[k] = Math.asin(Math.max(-1, Math.min(1, vx * t0x + vy * t0y + vz * t0z))) * EARTH_RADIUS_M;
      across[k] = Math.atan2(vx * px + vy * py + vz * pz, vx * n0x + vy * n0y + vz * n0z) * EARTH_RADIUS_M;
      if (Math.abs(p.lat) > MAX_LATITUDE) {
        eyeX[k] = Number.NaN;
        eyeY[k] = Number.NaN;
      } else {
        eyeX[k] = ((p.lon + 180) / 360) * eyeWorld - 0.5;
        eyeY[k] = (0.5 - Math.log((1 + vz) / (1 - vz)) / (4 * Math.PI)) * eyeWorld - 0.5;
        eyeNeeds.at(EYE_ZOOM, eyeX[k] as number, eyeY[k] as number);
      }
    }
  }
  await ensure(terrain, eyeNeeds.keys, signal);
  await withTiles(terrain, signal, () => {
    for (let k = 0; k < n; k++) {
      const x = eyeX[k] as number;
      eye[k] = Number.isNaN(x) ? Number.NaN : terrain.heightAt(EYE_ZOOM, x, eyeY[k] as number);
    }
  });

  // How far any ray can matter: beyond dMax, nothing up to H rises to the sun for any cell.
  let lowest = Number.POSITIVE_INFINITY;
  let highestBound = 0;
  for (let k = 0; k < n; k++) {
    const h = eye[k] as number;
    if (!Number.isNaN(h) && h < lowest) lowest = h;
    if ((bound[k] as number) > highestBound) highestBound = bound[k] as number;
  }
  if (lowest === Number.POSITIVE_INFINITY) return cells.fill(CELL_UNKNOWN);
  const reachOf = (rise: number): number =>
    rise <= 0 ? 0 : Math.min(FARTHEST_M, (-tanE + Math.sqrt(tanE * tanE + 4 * CURVE * rise)) / (2 * CURVE));
  const dMax = reachOf(highestBound - lowest);

  // The far part of every ray, from the lines: per cell, the largest h − tan(e)·d − C·d² of each of
  // its two lines (zLo, zHi) and the distance of the nearest gap in the data (gapLo, gapHi).
  const zLo = new Float64Array(n).fill(Number.NEGATIVE_INFINITY);
  const zHi = new Float64Array(n).fill(Number.NEGATIVE_INFINITY);
  const gapLo = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const gapHi = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const weight = new Float64Array(n);
  const lineOf = new Int32Array(n);
  let jMin = Number.POSITIVE_INFINITY;
  let jMax = Number.NEGATIVE_INFINITY;
  for (let k = 0; k < n; k++) {
    if (Number.isNaN(eye[k] as number)) continue;
    const f = (across[k] as number) / spacing;
    const j = Math.floor(f);
    lineOf[k] = j;
    weight[k] = f - j;
    if (j < jMin) jMin = j;
    if (j + 1 > jMax) jMax = j + 1;
  }
  const bands = BANDS.map((b) => ({ ...b, from: Math.max(b.from, NEAR_M) }))
    .filter((b) => b.from < b.to && b.from < dMax)
    .map((b) => {
      const to = Math.min(b.to, dMax);
      return { zoom: b.zoom, from: b.from, to, last: b.to === FARTHEST_M, parts: subBands(b.from, to) };
    });

  if (bands.length > 0) {
    // The cells of each line, by their distance along it: slot 0 is a cell's line below, slot 1 above.
    const lines = jMax - jMin + 1;
    const counts = new Int32Array(lines + 1);
    for (let k = 0; k < n; k++) {
      if (Number.isNaN(eye[k] as number)) continue;
      const j = (lineOf[k] as number) - jMin;
      counts[j + 1] = (counts[j + 1] as number) + 1;
      if ((weight[k] as number) > 0) counts[j + 2] = (counts[j + 2] as number) + 1;
    }
    for (let j = 0; j < lines; j++) counts[j + 1] = (counts[j + 1] as number) + (counts[j] as number);
    const queries = new Int32Array(counts[lines] as number);
    const fill = counts.slice(0, lines);
    for (let k = 0; k < n; k++) {
      if (Number.isNaN(eye[k] as number)) continue;
      const j = (lineOf[k] as number) - jMin;
      const at = fill[j] as number;
      queries[at] = k * 2;
      fill[j] = at + 1;
      if ((weight[k] as number) > 0) {
        const above = fill[j + 1] as number;
        queries[above] = k * 2 + 1;
        fill[j + 1] = above + 1;
      }
    }
    for (let j = 0; j < lines; j++) {
      const part = queries.subarray(counts[j] as number, counts[j + 1] as number);
      part.sort((a, b) => (along[a >> 1] as number) - (along[b >> 1] as number));
    }

    const xy = new Float64Array(2);
    const pool: Samples[] = [];
    for (let batch = 0; batch < lines; batch += LINES_PER_BATCH) {
      const last = Math.min(lines, batch + LINES_PER_BATCH);
      // The samples of each line and band of the batch, and the tiles that they read.
      const needs = new Needs();
      const sampled: Samples[][] = [];
      let used = 0;
      for (let j = batch; j < last; j++) {
        const from = counts[j] as number;
        const to = counts[j + 1] as number;
        const perBand: Samples[] = [];
        sampled.push(perBand);
        if (from === to) continue;
        const uFirst = along[(queries[from] as number) >> 1] as number;
        const uLast = along[(queries[to - 1] as number) >> 1] as number;
        const beta = ((j + jMin) * spacing) / EARTH_RADIUS_M;
        const qx = n0x * Math.cos(beta) + px * Math.sin(beta);
        const qy = n0y * Math.cos(beta) + py * Math.sin(beta);
        const qz = n0z * Math.cos(beta) + pz * Math.sin(beta);
        for (const band of bands) {
          const s = pool[used] ?? new Samples();
          pool[used++] = s;
          s.n = 0;
          perBand.push(s);
          const worldPx = TILE_PX * 2 ** band.zoom;
          const anchorM = (ANCHOR_PX * 2 * Math.PI * EARTH_RADIUS_M * Math.cos(lat0)) / worldPx;
          const lines = LINE_SAMPLES_PER_PX;
          const uStart = uFirst + band.from;
          const uEnd = uLast + band.to;
          const at = (u: number): void => {
            const a = u / EARTH_RADIUS_M;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            toPixel(qx * ca + t0x * sa, qy * ca + t0y * sa, qz * ca + t0z * sa, worldPx, lon0, xy);
          };
          at(uStart);
          let xA = xy[0] as number;
          let yA = xy[1] as number;
          for (let uA = uStart; uA < uEnd; ) {
            const uB = Math.min(uEnd, uA + anchorM);
            at(uB);
            const xB = xy[0] as number;
            const yB = xy[1] as number;
            walkSegment(s, uA, uB, xA, yA, xB, yB, lines, LINE_MAJOR_ONLY);
            uA = uB;
            xA = xB;
            yA = yB;
          }
          // TERR-4: the profile ends at 150 km, which it includes.
          if (band.last) s.push(uEnd, xA, yA);
          for (let i = 0; i < s.n; i++) needs.at(band.zoom, s.x[i] as number, s.y[i] as number);
        }
      }
      await ensure(terrain, needs.keys, signal);

      for (let j = batch; j < last; j++) {
        const perBand = sampled[j - batch] as Samples[];
        if (perBand.length === 0) continue;
        const from = counts[j] as number;
        const to = counts[j + 1] as number;
        await withTiles(terrain, signal, () => {
          for (let b = 0; b < bands.length; b++) {
            const s = perBand[b] as Samples;
            const z = (bands[b] as (typeof bands)[number]).zoom;
            for (let i = 0; i < s.n; i++) {
              const x = s.x[i] as number;
              s.h[i] = Number.isNaN(x) ? Number.NaN : terrain.heightAt(z, x, s.y[i] as number);
            }
          }
        });
        for (let b = 0; b < bands.length; b++)
          sweepLine(
            perBand[b] as Samples,
            bands[b] as (typeof bands)[number],
            queries.subarray(from, to),
            along,
            tanE,
            zLo,
            zHi,
            gapLo,
            gapHi,
          );
      }
    }
  }

  // Each cell: its far part from the lines, then the near part of its own ray.
  const near = new Samples();
  const nearWorld = TILE_PX * 2 ** EYE_ZOOM;
  const lonRef = new Float64Array(2);
  const decide = (k: number): number => {
    const h0 = eye[k] as number;
    if (Number.isNaN(h0)) return CELL_UNKNOWN;
    const w = weight[k] as number;
    const a = zLo[k] as number;
    const b = w > 0 ? (zHi[k] as number) : a;
    const far = a === Number.NEGATIVE_INFINITY || b === Number.NEGATIVE_INFINITY ? Math.max(a, b) : a + (b - a) * w;
    if (far >= h0) return CELL_SHADE;
    let gap = Math.min(gapLo[k] as number, w > 0 ? (gapHi[k] as number) : Number.POSITIVE_INFINITY);
    const reach = Math.min(NEAR_M, reachOf((bound[k] as number) - h0));
    if (reach > NEAREST_M) {
      // The near part of the cell's own ray: straight on zoom 14 from 5 m to `reach`.
      const phi = (lat[k] as number) * RAD;
      const lam = (lon[k] as number) * RAD;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const cl = Math.cos(lam);
      const sl = Math.sin(lam);
      const dx = -sl * sinA - sp * cl * cosA;
      const dy = cl * sinA - sp * sl * cosA;
      const dz = cp * cosA;
      const point = (d: number): void => {
        const c = Math.cos(d / EARTH_RADIUS_M);
        const s = Math.sin(d / EARTH_RADIUS_M);
        toPixel(cp * cl * c + dx * s, cp * sl * c + dy * s, sp * c + dz * s, nearWorld, lam, lonRef);
      };
      point(NEAREST_M);
      const xA = lonRef[0] as number;
      const yA = lonRef[1] as number;
      point(reach);
      near.n = 0;
      walkSegment(near, NEAREST_M, reach, xA, yA, lonRef[0] as number, lonRef[1] as number, NEAR_SAMPLES_PER_PX);
      for (let i = 0; i < near.n; i++) {
        const d = near.u[i] as number;
        const x = near.x[i] as number;
        const h = Number.isNaN(x) ? Number.NaN : terrain.heightAt(EYE_ZOOM, x, near.y[i] as number);
        if (Number.isNaN(h)) {
          if (d < gap) gap = d;
        } else if (h - tanE * d - CURVE * d * d >= h0) return CELL_SHADE;
      }
    }
    if (gap !== Number.POSITIVE_INFINITY && (bound[k] as number) - tanE * gap - CURVE * gap * gap >= h0)
      return CELL_UNKNOWN;
    return CELL_SUN;
  };

  // The near parts read the tiles of the cells' own ground and of the lines' zoom 14, which are in
  // memory; a tile that none of them read (at the view's edge towards the sun) is asked for when met.
  let k = 0;
  await withTiles(terrain, signal, () => {
    // Resumed at the cell whose tile was dropped, once it is back.
    for (; k < n; k++) cells[k] = decide(k);
  });
  return cells;
}

/**
 * One band of one line: for each of the line's cells (queries, sorted by their distance along the
 * line; a query is 2·cell, +1 for the cell's line above), the largest h − tan(e)·d − C·d² of the
 * band's samples at distances d from the band's start up to its end, and the nearest gap.
 */
function sweepLine(
  s: Samples,
  band: {
    readonly from: number;
    readonly to: number;
    readonly last: boolean;
    readonly parts: readonly { lo: number; hi: number }[];
  },
  queries: Int32Array,
  along: Float64Array,
  tanE: number,
  zLo: Float64Array,
  zHi: Float64Array,
  gapLo: Float64Array,
  gapHi: Float64Array,
): void {
  const count = s.n;
  if (count === 0) return;
  const u = s.u;
  const h = s.h;
  // The nearest gap at or after each sample.
  const nextGap = new Int32Array(count + 1);
  nextGap[count] = count;
  for (let i = count - 1; i >= 0; i--) nextGap[i] = Number.isNaN(h[i] as number) ? i : (nextGap[i + 1] as number);
  let first = 0;
  for (let q = 0; q < queries.length; q++) {
    const query = queries[q] as number;
    const k = query >> 1;
    const u0 = along[k] as number;
    while (first < count && (u[first] as number) < u0 + band.from) first++;
    const g = nextGap[first] as number;
    if (g < count) {
      const d = (u[g] as number) - u0;
      if (d < band.to || (band.last && d <= band.to)) {
        const gaps = query & 1 ? gapHi : gapLo;
        if (d < (gaps[k] as number)) gaps[k] = d;
      }
    }
  }
  // Each sub-band: a sliding-window maximum of h − m·u, with the curvature as its chord.
  const deque = new Int32Array(count);
  const value = new Float64Array(count);
  for (const part of band.parts) {
    const m = tanE + CURVE * (part.lo + part.hi);
    const lift = CURVE * part.lo * part.hi;
    for (let i = 0; i < count; i++) value[i] = (h[i] as number) - m * (u[i] as number);
    const end = band.last && part.hi === band.to;
    let head = 0;
    let tail = 0;
    let next = 0;
    for (let q = 0; q < queries.length; q++) {
      const query = queries[q] as number;
      const k = query >> 1;
      const u0 = along[k] as number;
      const lo = u0 + part.lo;
      const hi = u0 + part.hi;
      while (next < count && ((u[next] as number) < hi || (end && (u[next] as number) <= hi))) {
        const g = value[next] as number;
        if (!Number.isNaN(g)) {
          while (tail > head && (value[deque[tail - 1] as number] as number) <= g) tail--;
          deque[tail++] = next;
        }
        next++;
      }
      while (tail > head && (u[deque[head] as number] as number) < lo) head++;
      if (tail > head) {
        const z = (value[deque[head] as number] as number) + m * u0 + lift;
        const zs = query & 1 ? zHi : zLo;
        if (z > (zs[k] as number)) zs[k] = z;
      }
    }
  }
}
