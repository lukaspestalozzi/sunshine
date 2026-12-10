/**
 * SHADE-6's agreement check (DEBUG-7, B.7): the share of an overlay's cells whose state equals the
 * point sunshine (PSUN-2) at the cell's sample point with the sun the cell used (SHADE-2). The
 * point horizon is the point tracer's (HOR-1 to HOR-8: eye at zoom 14, rays at HOR-4's zooms),
 * traced only at the two grid azimuths around the sun's azimuth that DOM-25 uses (B.7).
 */
import { addTilesOfPixelBox } from '../elevation/tile-grid';
import { globalPixel } from '../geo';
import { heightBound } from '../horizon/height-bound';
import {
  AZIMUTH_STEP_DEG,
  EYE_ABOVE_GROUND_M,
  EYE_ZOOM,
  between,
  gridPosition,
  rayValue,
  type HorizonValue,
} from '../horizon/profile';
import { traceRays, type Observer, type Ray } from '../horizon/trace';
import type { HeightField } from '../ports/height-field';
import { sunshineOf, type Sunshine, type SunDirection } from '../sunshine/state';
import { CELL_SHADE, CELL_SUN, type OverlayGrid } from './step';

export interface AgreementResult {
  readonly cells: number;
  readonly agreeing: number;
  /** 100 · agreeing / cells. */
  readonly percent: number;
}

/** Observers traced together: bounds the memory of the per-ray state. */
const BATCH = 4096;

export async function agreementShare(
  field: HeightField,
  grid: OverlayGrid,
  sun: SunDirection,
  signal?: AbortSignal,
): Promise<AgreementResult> {
  const { i0, i1, f } = gridPosition(sun.azimuthDeg);
  const azimuths = f === 0 ? [i0] : [i0, i1];
  const n = grid.layout.cellCount;
  const { lats, lons } = grid.samplePoints();
  let agreeing = 0;
  if (field.tiled) {
    // The eyes' tiles of every sample point at once (HOR-2).
    const tiles = new Set<number>();
    for (let i = 0; i < n; i++) {
      const p = globalPixel(lats[i] as number, lons[i] as number, EYE_ZOOM, field.tileSize);
      addTilesOfPixelBox(tiles, EYE_ZOOM, field.tileSize, p.x, p.x, p.y, p.y);
    }
    await field.load(EYE_ZOOM, tiles, signal);
  }
  const eyeSampler = field.sampler(EYE_ZOOM);
  for (let first = 0; first < n; first += BATCH) {
    const last = Math.min(n, first + BATCH);
    const observers: Observer[] = [];
    const cellOf: number[] = [];
    const states: Sunshine[] = [];
    for (let i = first; i < last; i++) {
      const lat = lats[i] as number;
      const lon = lons[i] as number;
      const p = globalPixel(lat, lon, EYE_ZOOM, field.tileSize);
      const ground = eyeSampler.at(p.x, p.y);
      states[i - first] = 'unknown';
      if (Number.isNaN(ground)) continue;
      cellOf.push(i);
      observers.push({ lat, lon, eyeM: ground + EYE_ABOVE_GROUND_M, boundM: heightBound(lat, lon) });
    }
    const rays: Ray[] = [];
    observers.forEach((_, o) => azimuths.forEach((a) => rays.push({ observer: o, azimuthDeg: a * AZIMUTH_STEP_DEG })));
    const outcome = await traceRays(field, observers, rays, signal);
    observers.forEach((o, k) => {
      const values: HorizonValue[] = azimuths.map((_, m) => {
        const r = k * azimuths.length + m;
        return rayValue(outcome.maxSlope[r] as number, outcome.gapM[r] as number, o.eyeM, o.boundM);
      });
      const horizon =
        f === 0 ? (values[0] as HorizonValue) : between(values[0] as HorizonValue, values[1] as HorizonValue, f);
      states[(cellOf[k] as number) - first] = sunshineOf(horizon, sun.upperEdgeDeg);
    });
    for (let i = first; i < last; i++) {
      const cell = grid.states[i];
      const state: Sunshine = cell === CELL_SUN ? 'sun' : cell === CELL_SHADE ? 'shade' : 'unknown';
      if (state === states[i - first]) agreeing++;
    }
  }
  return { cells: n, agreeing, percent: n === 0 ? 100 : (100 * agreeing) / n };
}

/** A cell to compare (DEBUG-7): its sample point, its state, and the sun its area used. */
export interface CellToCheck {
  readonly lat: number;
  readonly lon: number;
  /** CELL_SUN, CELL_SHADE or CELL_UNKNOWN. */
  readonly state: number;
  readonly sun: SunDirection;
}

export interface CheckOutcome {
  /** The cells compared: those whose horizon profile could be computed (HOR-8). */
  readonly cells: number;
  readonly agreeing: number;
}

/**
 * DEBUG-7: compares each cell with the point sunshine at its sample point with its own sun, by the
 * point tracer at the two grid azimuths around that sun's azimuth (B.7). A cell whose eye has no
 * ground height has no horizon profile (HOR-8) and is skipped.
 */
export async function checkCells(
  field: HeightField,
  cells: readonly CellToCheck[],
  signal?: AbortSignal,
): Promise<CheckOutcome> {
  if (field.tiled) {
    const tiles = new Set<number>();
    for (const c of cells) {
      const p = globalPixel(c.lat, c.lon, EYE_ZOOM, field.tileSize);
      addTilesOfPixelBox(tiles, EYE_ZOOM, field.tileSize, p.x, p.x, p.y, p.y);
    }
    await field.load(EYE_ZOOM, tiles, signal);
  }
  const eyeSampler = field.sampler(EYE_ZOOM);
  const observers: Observer[] = [];
  const checked: CellToCheck[] = [];
  const rays: Ray[] = [];
  const firstRay: number[] = [];
  for (const c of cells) {
    const p = globalPixel(c.lat, c.lon, EYE_ZOOM, field.tileSize);
    const ground = eyeSampler.at(p.x, p.y);
    if (Number.isNaN(ground)) continue;
    const o = observers.length;
    observers.push({ lat: c.lat, lon: c.lon, eyeM: ground + EYE_ABOVE_GROUND_M, boundM: heightBound(c.lat, c.lon) });
    checked.push(c);
    firstRay.push(rays.length);
    const { i0, i1, f } = gridPosition(c.sun.azimuthDeg);
    rays.push({ observer: o, azimuthDeg: i0 * AZIMUTH_STEP_DEG });
    if (f !== 0) rays.push({ observer: o, azimuthDeg: i1 * AZIMUTH_STEP_DEG });
  }
  const outcome = await traceRays(field, observers, rays, signal);
  let agreeing = 0;
  checked.forEach((c, o) => {
    const observer = observers[o] as Observer;
    const value = (r: number): HorizonValue =>
      rayValue(outcome.maxSlope[r] as number, outcome.gapM[r] as number, observer.eyeM, observer.boundM);
    const { f } = gridPosition(c.sun.azimuthDeg);
    const r = firstRay[o] as number;
    const horizon = f === 0 ? value(r) : between(value(r), value(r + 1), f);
    const point = sunshineOf(horizon, c.sun.upperEdgeDeg);
    const cell: Sunshine = c.state === CELL_SUN ? 'sun' : c.state === CELL_SHADE ? 'shade' : 'unknown';
    if (point === cell) agreeing++;
  });
  return { cells: checked.length, agreeing };
}
