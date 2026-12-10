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
