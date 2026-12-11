/**
 * The cells of a shown step that the agreement check compares (DEBUG-7): at random over the
 * step's area, each as the picture shows it (the first layer whose area holds it), with its state
 * and its sample point as the overlay computed it (SHADE-1: positions exact every 32 cells of a
 * line, linear in between), and the layer whose area's centre gives its sun (SHADE-2).
 */
import { type GeoRect, latitudeOfMercatorY, mercatorY } from '../geo';
import { ANCHOR_EVERY } from '../horizon/trace';
import type { StepResult } from './day';
import { lineOrigin, positionOnLine } from './frame';
import type { CellLayout } from './grid';
import { type LayoutCache, cellAt } from './image';

export interface CellCheck {
  /** The cell's sample point. */
  readonly lat: number;
  readonly lon: number;
  /** CELL_SUN, CELL_SHADE or CELL_UNKNOWN. */
  readonly state: number;
  /** The index of the step's layer the cell belongs to. */
  readonly layer: number;
}

/** The sample point of cell k of line l, as the overlay computed it. */
export function samplePoint(layout: CellLayout, l: number, k: number): { lat: number; lon: number } {
  const k0 = layout.kMin[l] as number;
  const k1 = layout.kMax[l] as number;
  const kA = k0 + Math.floor((k - k0) / ANCHOR_EVERY) * ANCHOR_EVERY;
  const kB = Math.min(kA + ANCHOR_EVERY, k1);
  const a = lineOrigin(layout.frame, (layout.firstLine + l) * layout.cellM);
  const A = positionOnLine(layout.frame, a, kA * layout.cellM);
  if (kB === kA) return A;
  const B = positionOnLine(layout.frame, a, kB * layout.cellM);
  const t = (k - kA) / (kB - kA);
  return { lat: A.lat + (B.lat - A.lat) * t, lon: A.lon + (B.lon - A.lon) * t };
}

/**
 * Up to `count` different cells at positions drawn uniformly over the area as the map shows it
 * (Mercator), from `seed`; positions without a computed cell are drawn again, a bounded number of
 * times.
 */
export function sampleChecks(
  result: StepResult,
  area: GeoRect,
  count: number,
  seed: number,
  layouts: LayoutCache,
): CellCheck[] {
  const random = generator(seed);
  const top = mercatorY(area.north);
  const bottom = mercatorY(area.south);
  const checks: CellCheck[] = [];
  const seen = new Set<string>();
  for (let tries = 0; checks.length < count && tries < count * 8; tries++) {
    const lat = latitudeOfMercatorY(top + (bottom - top) * random());
    const lon = area.west + (area.east - area.west) * random();
    const cell = cellAt(result, lat, lon, layouts);
    if (cell === undefined || cell.state === 0) continue;
    const key = `${cell.layer}:${cell.l}:${cell.k}`;
    if (seen.has(key)) continue;
    seen.add(key);
    checks.push({ ...samplePoint(cell.layout, cell.l, cell.k), state: cell.state, layer: cell.layer });
  }
  return checks;
}

/** A small deterministic generator in [0, 1) (mulberry32): the same step draws the same cells. */
function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
