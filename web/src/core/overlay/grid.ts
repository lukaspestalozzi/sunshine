/**
 * SHADE-1's cells of a computed area: squares of side c (the cell size in pt at the map scale of the
 * area's centre, DOM-5) in the sun frame, in lines that point at the sun. Line i lies at v = i·c,
 * cell k of a line at s = k·c, its sample point in its middle; the centre's cell is centred on the
 * centre. Exactly the cells that overlap the area are kept: they cover it and reach at most one cell
 * beyond its edges.
 */
import type { GeoRect } from '../geo';
import { toFrame, type SunFrame } from './frame';

export interface CellLayout {
  readonly frame: SunFrame;
  /** The cell side on the ground, metres. */
  readonly cellM: number;
  /** The first line's index i (v = i · cellM). */
  readonly firstLine: number;
  readonly lineCount: number;
  /** Per line: the first and last cell index k (s = k · cellM); kMax < kMin for no cell. */
  readonly kMin: Int32Array;
  readonly kMax: Int32Array;
  /** Per line: the index of its first cell in the flat per-cell arrays. */
  readonly offset: Int32Array;
  /** Per line: the largest s of the area within the line's strip, where the area ends towards the sun. */
  readonly exitS: Float64Array;
  readonly cellCount: number;
}

/** Points per edge of the area's outline in the frame; the edges curve by millimetres between them. */
const POINTS_PER_EDGE = 64;

/** The area's outline in the frame, as [s, v] pairs. */
export function outline(frame: SunFrame, area: GeoRect): Float64Array {
  const out = new Float64Array(POINTS_PER_EDGE * 4 * 2);
  let n = 0;
  const add = (lat: number, lon: number): void => {
    const p = toFrame(frame, lat, lon);
    out[n++] = p.s;
    out[n++] = p.v;
  };
  for (let i = 0; i < POINTS_PER_EDGE; i++) {
    const t = i / POINTS_PER_EDGE;
    add(area.north, area.west + (area.east - area.west) * t);
  }
  for (let i = 0; i < POINTS_PER_EDGE; i++) {
    const t = i / POINTS_PER_EDGE;
    add(area.north + (area.south - area.north) * t, area.east);
  }
  for (let i = 0; i < POINTS_PER_EDGE; i++) {
    const t = i / POINTS_PER_EDGE;
    add(area.south, area.east + (area.west - area.east) * t);
  }
  for (let i = 0; i < POINTS_PER_EDGE; i++) {
    const t = i / POINTS_PER_EDGE;
    add(area.south + (area.north - area.south) * t, area.west);
  }
  return out;
}

/**
 * The range of s of the polygon's part within lo ≤ v ≤ hi, or undefined if none: the extremes of s
 * over that part lie at its vertices, which are the polygon's vertices inside the strip and the
 * points where its edges cross the strip's two bounds.
 */
export function stripRange(poly: Float64Array, lo: number, hi: number): [number, number] | undefined {
  let min = Infinity;
  let max = -Infinity;
  const n = poly.length / 2;
  for (let i = 0; i < n; i++) {
    const s1 = poly[2 * i] as number;
    const v1 = poly[2 * i + 1] as number;
    if (v1 >= lo && v1 <= hi) {
      if (s1 < min) min = s1;
      if (s1 > max) max = s1;
    }
    const j = i + 1 === n ? 0 : i + 1;
    const s2 = poly[2 * j] as number;
    const v2 = poly[2 * j + 1] as number;
    if (v1 < lo !== v2 < lo) {
      const s = s1 + ((s2 - s1) * (lo - v1)) / (v2 - v1);
      if (s < min) min = s;
      if (s > max) max = s;
    }
    if (v1 > hi !== v2 > hi) {
      const s = s1 + ((s2 - s1) * (hi - v1)) / (v2 - v1);
      if (s < min) min = s;
      if (s > max) max = s;
    }
  }
  return min <= max ? [min, max] : undefined;
}

export function layoutCells(frame: SunFrame, area: GeoRect, cellM: number): CellLayout {
  const poly = outline(frame, area);
  const h = cellM / 2;
  let vLo = Infinity;
  let vHi = -Infinity;
  for (let i = 1; i < poly.length; i += 2) {
    const v = poly[i] as number;
    if (v < vLo) vLo = v;
    if (v > vHi) vHi = v;
  }
  // Cell or line i spans [i·c − c/2, i·c + c/2]; keep those that overlap (lo, hi).
  const firstLine = Math.floor((vLo - h) / cellM) + 1;
  const lastLine = Math.ceil((vHi + h) / cellM) - 1;
  const lineCount = Math.max(0, lastLine - firstLine + 1);
  const kMin = new Int32Array(lineCount);
  const kMax = new Int32Array(lineCount);
  const offset = new Int32Array(lineCount);
  const exitS = new Float64Array(lineCount);
  const { min, max } = stripRanges(poly, firstLine, lineCount, cellM);
  let cells = 0;
  for (let l = 0; l < lineCount; l++) {
    offset[l] = cells;
    const lo = min[l] as number;
    const hi = max[l] as number;
    if (!(lo <= hi)) {
      kMin[l] = 0;
      kMax[l] = -1;
      exitS[l] = NaN;
      continue;
    }
    kMin[l] = Math.floor((lo - h) / cellM) + 1;
    kMax[l] = Math.ceil((hi + h) / cellM) - 1;
    exitS[l] = hi;
    cells += Math.max(0, (kMax[l] as number) - (kMin[l] as number) + 1);
  }
  return { frame, cellM, firstLine, lineCount, kMin, kMax, offset, exitS, cellCount: cells };
}

/**
 * stripRange of every line's strip [v − c/2, v + c/2] at once, to the same values: each vertex and
 * each edge visits only the lines whose strip or strip bound it can lie across, found from its v,
 * and adds what stripRange adds there, by the same comparisons and the same arithmetic (min and
 * max do not depend on the order). Lines × vertices became lines + vertices: laying out an area
 * no longer costs a pass over the outline per line.
 */
export function stripRanges(
  poly: Float64Array,
  firstLine: number,
  lineCount: number,
  cellM: number,
): { readonly min: Float64Array; readonly max: Float64Array } {
  const h = cellM / 2;
  const lo = new Float64Array(lineCount);
  const hi = new Float64Array(lineCount);
  for (let l = 0; l < lineCount; l++) {
    const v = (firstLine + l) * cellM;
    lo[l] = v - h;
    hi[l] = v + h;
  }
  const min = new Float64Array(lineCount).fill(Infinity);
  const max = new Float64Array(lineCount).fill(-Infinity);
  const add = (l: number, s: number): void => {
    if (s < (min[l] as number)) min[l] = s;
    if (s > (max[l] as number)) max[l] = s;
  };
  // Below this line every strip lies more than a cell under v, by the lines' spacing.
  const below = (v: number): number => Math.max(0, Math.floor(v / cellM) - firstLine - 1);
  const n = poly.length / 2;
  for (let i = 0; i < n; i++) {
    const s1 = poly[2 * i] as number;
    const v1 = poly[2 * i + 1] as number;
    const j = i + 1 === n ? 0 : i + 1;
    const s2 = poly[2 * j] as number;
    const v2 = poly[2 * j + 1] as number;
    const vMin = Math.min(v1, v2);
    const vMax = Math.max(v1, v2);
    // The vertex, in each strip that holds it.
    for (let l = below(v1 - h); l < lineCount && (lo[l] as number) <= v1; l++) {
      if (v1 >= (lo[l] as number) && v1 <= (hi[l] as number)) add(l, s1);
    }
    // The edge where it crosses a strip's lower bound, then an upper one.
    for (let l = below(vMin + h); l < lineCount && (lo[l] as number) <= vMax; l++) {
      const b = lo[l] as number;
      if (v1 < b !== v2 < b) add(l, s1 + ((s2 - s1) * (b - v1)) / (v2 - v1));
    }
    for (let l = below(vMin - h); l < lineCount && (hi[l] as number) <= vMax; l++) {
      const b = hi[l] as number;
      if (v1 > b !== v2 > b) add(l, s1 + ((s2 - s1) * (b - v1)) / (v2 - v1));
    }
  }
  return { min, max };
}
