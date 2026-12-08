// The cells of a `Sun & shade` overlay (SHADE-1, SHADE-2, DOM-13, DOM-28): a grid that rotates with
// the sun. Pure.
//
// The frame is the gnomonic projection centred on the computed area's centre (its reference
// point, SHADE-2), where every straight line is a great circle, rotated so that v points towards
// the sun's azimuth A and u to its right (azimuth A + 90°). Units are radians of the earth's
// radius (× R gives metres at the centre). Lines are the great circles u = k · cs, cs the cell
// side (c pt at the centre's map scale, SHADE-1, REF-57); along each line, cell j covers
// v ∈ [(j − ½) cs, (j + ½) cs) and its sample point is (k · cs, j · cs), so the centre cell's sample
// point is the map centre itself. Away from the centre the gnomonic scale grows, so every cell is
// at most c pt on the ground. Per line, the cells are those whose square meets the visible area
// (DOM-13, a Web-Mercator rectangle), so they cover all of it and reach at most one cell beyond.
//
// API:
//   gridGeometry(view, cellPt, azimuth): GridGeometry       — lines and cells of a view.
//   cellAt(g, u, v): index | -1                              — the cell containing a frame point.
//   frameOf(g, lat, lon) / frameOfMerc(g, mx, my): [u, v]    — a position in the frame.
//   pointOf(g, u, v, out): [mx, my, sinLat]                  — the frame point as Web Mercator.
//   Grid: geometry + one 2-bit code per cell (CODE_*).

import { R, latOfMercY, mercX, mercY, metresPerPt } from './geo';

/** A map view: its centre, map zoom (DOM-5) and size in pt (DOM-13). */
export interface OverlayView {
  lat: number;
  lon: number;
  zoom: number;
  width: number;
  height: number;
}

/** Cell codes, 2 bits each. */
export const CODE_SUN = 0;
export const CODE_SHADE = 1;
/** Unknown with a known ground height (DOM-26). */
export const CODE_UNKNOWN = 2;
/** Unknown because the sample point's ground height is unknown (SHADE-4). */
export const CODE_NO_GROUND = 3;

export type CellState = 'sun' | 'shade' | 'unknown';

export function stateOfCode(code: number): CellState {
  return code === CODE_SUN ? 'sun' : code === CODE_SHADE ? 'shade' : 'unknown';
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export interface GridGeometry {
  view: OverlayView;
  cellPt: number;
  /** Sun azimuth the grid is aligned with, degrees. */
  azimuth: number;
  /** Cell side in frame units and in metres at the centre. */
  cs: number;
  cellM: number;
  /** Frame: sin/cos of the centre's latitude, the centre's longitude, sin/cos of A. */
  sinLat0: number;
  cosLat0: number;
  lon0: number;
  sinA: number;
  cosA: number;
  /** Lines kMin … kMin + nLines − 1. */
  kMin: number;
  nLines: number;
  /** Per line: first cell index j, number of cells, offset of its first cell in the cell arrays. */
  j0: Int32Array;
  count: Int32Array;
  offset: Int32Array;
  total: number;
  /** Per line: v where the line's strip leaves the visible area towards the sun (SHADE-3). */
  vExit: Float64Array;
  /** The visible area in normalized Web Mercator (DOM-13). */
  merc: { x0: number; x1: number; y0: number; y1: number };
}

/** The visible area of a view in normalized Web Mercator: centre ± half its size (DOM-5, DOM-13). */
export function viewMerc(view: OverlayView): { x0: number; x1: number; y0: number; y1: number } {
  const world = 512 * 2 ** view.zoom;
  const cx = mercX(view.lon);
  const cy = mercY(view.lat);
  return {
    x0: cx - view.width / 2 / world,
    x1: cx + view.width / 2 / world,
    y0: cy - view.height / 2 / world,
    y1: cy + view.height / 2 / world,
  };
}

/** The frame point (u, v) of a position. */
export function frameOf(g: Pick<GridGeometry, 'sinLat0' | 'cosLat0' | 'lon0' | 'sinA' | 'cosA'>, lat: number, lon: number): [number, number] {
  const p = lat * D2R;
  const sp = Math.sin(p);
  const cp = Math.cos(p);
  const dl = (lon - g.lon0) * D2R;
  const e = cp * Math.sin(dl);
  const n = g.cosLat0 * sp - g.sinLat0 * cp * Math.cos(dl);
  const w = g.sinLat0 * sp + g.cosLat0 * cp * Math.cos(dl);
  return [(e * g.cosA - n * g.sinA) / w, (e * g.sinA + n * g.cosA) / w];
}

export function frameOfMerc(g: Pick<GridGeometry, 'sinLat0' | 'cosLat0' | 'lon0' | 'sinA' | 'cosA'>, mx: number, my: number): [number, number] {
  return frameOf(g, latOfMercY(my), mx * 360 - 180);
}

/**
 * The frame point (u, v) as normalized Web Mercator: out[0] = x (not wrapped, continuous with the
 * centre's longitude), out[1] = y, out[2] = sin(latitude).
 */
export function pointOf(g: Pick<GridGeometry, 'sinLat0' | 'cosLat0' | 'lon0' | 'sinA' | 'cosA'>, u: number, v: number, out: Float64Array, o = 0): void {
  // Local east, north, up of the direction (u, v, 1).
  const e = u * g.cosA + v * g.sinA;
  const n = -u * g.sinA + v * g.cosA;
  const inv = 1 / Math.sqrt(e * e + n * n + 1);
  const en = e * inv;
  const nn = n * inv;
  const wn = inv;
  const x = -nn * g.sinLat0 + wn * g.cosLat0;
  const z = nn * g.cosLat0 + wn * g.sinLat0;
  const dl = Math.atan2(en, x);
  out[o] = (g.lon0 + dl * R2D + 180) / 360;
  out[o + 1] = 0.5 - Math.atanh(z) / (2 * Math.PI);
  out[o + 2] = z;
}

/** Arc length (m) from the line's foot (v = 0) to v, along the line u (a great circle). */
export function arcOf(u: number, v: number): number {
  return R * Math.atan(v / Math.sqrt(1 + u * u));
}

/** The v of the point at arc length s (m) from the line's foot. */
export function vOfArc(u: number, s: number): number {
  return Math.sqrt(1 + u * u) * Math.tan(s / R);
}

/** Points per edge of the visible area's outline in the frame. */
const OUTLINE_STEPS = 16;
/** A margin, in cell sides, that absorbs the outline's chords (they deviate by far less). */
const MARGIN = 1e-3;

/** The lines and cells of a view for a cell side of `cellPt` pt and a grid aligned with azimuth A. */
export function gridGeometry(view: OverlayView, cellPt: number, azimuth: number): GridGeometry {
  const a = azimuth * D2R;
  const frame = {
    sinLat0: Math.sin(view.lat * D2R),
    cosLat0: Math.cos(view.lat * D2R),
    lon0: view.lon,
    sinA: Math.sin(a),
    cosA: Math.cos(a),
  };
  const cellM = cellPt * metresPerPt(view.lat, view.zoom);
  const cs = cellM / R;
  const merc = viewMerc(view);
  // The outline of the visible area in the frame (convex: nearly a rectangle).
  const pu: number[] = [];
  const pv: number[] = [];
  const corners: [number, number][] = [
    [merc.x0, merc.y0],
    [merc.x1, merc.y0],
    [merc.x1, merc.y1],
    [merc.x0, merc.y1],
  ];
  for (let c = 0; c < 4; c++) {
    const [xa, ya] = corners[c];
    const [xb, yb] = corners[(c + 1) % 4];
    for (let i = 0; i < OUTLINE_STEPS; i++) {
      const f = i / OUTLINE_STEPS;
      const [u, v] = frameOfMerc(frame, xa + (xb - xa) * f, ya + (yb - ya) * f);
      pu.push(u);
      pv.push(v);
    }
  }
  const np = pu.length;
  let uMin = Infinity;
  let uMax = -Infinity;
  for (const u of pu) {
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
  }
  const m = MARGIN * cs;
  const kMin = Math.floor((uMin - m) / cs + 0.5);
  const kMax = Math.ceil((uMax + m) / cs - 0.5);
  const nLines = Math.max(0, kMax - kMin + 1);
  const j0 = new Int32Array(nLines);
  const count = new Int32Array(nLines);
  const offset = new Int32Array(nLines);
  const vExit = new Float64Array(nLines);
  let total = 0;
  for (let li = 0; li < nLines; li++) {
    const k = kMin + li;
    const ua = (k - 0.5) * cs - m;
    const ub = (k + 0.5) * cs + m;
    // The v-extent of the outline within the strip ua ≤ u ≤ ub.
    let vLo = Infinity;
    let vHi = -Infinity;
    for (let i = 0; i < np; i++) {
      const u1 = pu[i];
      const v1 = pv[i];
      const u2 = pu[(i + 1) % np];
      const v2 = pv[(i + 1) % np];
      if (u1 >= ua && u1 <= ub) {
        if (v1 < vLo) vLo = v1;
        if (v1 > vHi) vHi = v1;
      }
      for (const uc of [ua, ub]) {
        if ((u1 - uc) * (u2 - uc) < 0) {
          const vc = v1 + ((v2 - v1) * (uc - u1)) / (u2 - u1);
          if (vc < vLo) vLo = vc;
          if (vc > vHi) vHi = vc;
        }
      }
    }
    offset[li] = total;
    if (vLo > vHi) {
      vExit[li] = 0;
      continue;
    }
    vLo -= m;
    vHi += m;
    const first = Math.floor(vLo / cs - 0.5) + 1;
    const last = Math.ceil(vHi / cs + 0.5) - 1;
    j0[li] = first;
    count[li] = Math.max(0, last - first + 1);
    vExit[li] = vHi;
    total += count[li];
  }
  return { view, cellPt, azimuth, cs, cellM, ...frame, kMin, nLines, j0, count, offset, total, vExit, merc };
}

/** The index of the cell that contains the frame point (u, v), or −1 outside the grid. */
export function cellAt(g: GridGeometry, u: number, v: number): number {
  const li = Math.floor(u / g.cs + 0.5) - g.kMin;
  if (li < 0 || li >= g.nLines) return -1;
  const j = Math.floor(v / g.cs + 0.5) - g.j0[li];
  if (j < 0 || j >= g.count[li]) return -1;
  return g.offset[li] + j;
}

/** The line index (0-based) and the cell's j of a cell index. */
export function lineOfCell(g: GridGeometry, index: number): { li: number; j: number } {
  let lo = 0;
  let hi = g.nLines - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (g.offset[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  // Skip empty lines that share the offset.
  while (lo < g.nLines - 1 && g.count[lo] === 0) lo++;
  return { li: lo, j: g.j0[lo] + index - g.offset[lo] };
}

/** A computed grid: its geometry and one 2-bit code per cell, 4 per byte. */
export interface Grid {
  geometry: GridGeometry;
  codes: Uint8Array;
  /** The sun used for every cell (SHADE-2): azimuth and upper edge, degrees. */
  sun: { azimuth: number; upperEdge: number };
  /** Whether the step was decided by SHADE-5's night rule alone. */
  night: boolean;
  /** Whether some cell is unknown (SHADE-11, SHADE-13, SHADE-14). */
  hasUnknown: boolean;
}

export function packedLength(cells: number): number {
  return (cells + 3) >> 2;
}

export function codeAt(codes: Uint8Array, i: number): number {
  return (codes[i >> 2] >> ((i & 3) << 1)) & 3;
}

export function setCode(codes: Uint8Array, i: number, code: number): void {
  const b = i >> 2;
  const sh = (i & 3) << 1;
  codes[b] = (codes[b] & ~(3 << sh)) | (code << sh);
}

/** The code of the cell at a position, or −1 when the grid does not cover it. */
export function codeAtPosition(grid: Grid, lat: number, lon: number): number {
  const [u, v] = frameOf(grid.geometry, lat, lon);
  const i = cellAt(grid.geometry, u, v);
  return i < 0 ? -1 : codeAt(grid.codes, i);
}

/** The northward distance of a latitude from the centre's parallel, as cases measure it (README 2.5). */
export function northOf(view: OverlayView, lat: number): number {
  return (lat - view.lat) * 111_194.93;
}

