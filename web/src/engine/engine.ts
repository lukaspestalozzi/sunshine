/**
 * The engine: the terrain computations that run in the app's engine workers (docs/web-architecture.md
 * section 6) and, in-process, in the case runner and the unit tests. Each computation reads ground
 * heights through its own height field: the DEM through the elevation service, or a replacement
 * that the case runner gives (TEST-4).
 */
import { demHeightField } from '../core/elevation/dem-field';
import type { ElevationService } from '../core/elevation/elevation';
import { computeProfile, type ProfileOptions } from '../core/horizon/horizon';
import type { HorizonProfile } from '../core/horizon/profile';
import { computeOverlayStep, type OverlayGrid, type OverlayRequest } from '../core/overlay/step';
import {
  agreementShare,
  checkCells,
  type AgreementResult,
  type CellToCheck,
  type CheckOutcome,
} from '../core/overlay/agreement';
import type { HeightField } from '../core/ports/height-field';
import type { SunDirection } from '../core/sunshine/state';

export interface EngineDeps {
  /** The DEM through the elevation service. */
  readonly elevation?: ElevationService;
  /**
   * A replacement of the source of ground heights for every computation (B.6's synthetic terrain
   * in the case runner); a new field per computation.
   */
  readonly heights?: () => HeightField;
}

export type HorizonOptions = ProfileOptions;

export interface Engine {
  /** HOR-1 to HOR-8: the horizon profile of a location; undefined when its ground is unknown (HOR-8). */
  horizon(
    at: { readonly lat: number; readonly lon: number },
    options?: HorizonOptions,
  ): Promise<HorizonProfile | undefined>;
  /**
   * SHADE-1 to SHADE-5: the cells of one instant's overlay of a view. `pause` lets a worker take
   * messages between swept lines (see computeOverlayStep).
   */
  overlayStep(
    request: OverlayRequest,
    signal?: AbortSignal,
    pause?: () => Promise<void> | undefined,
  ): Promise<OverlayGrid>;
  /**
   * SHADE-6: the share of cells whose state equals the point sunshine at their sample point with the
   * cell's sun, tracing the two grid azimuths around the sun's azimuth (B.7).
   */
  agreementCells(grid: OverlayGrid, sun: SunDirection, signal?: AbortSignal): Promise<AgreementResult>;
  /** DEBUG-7: chosen cells of a shown step against the point tracer; cells without a profile skipped. */
  checkCells(cells: readonly CellToCheck[], signal?: AbortSignal): Promise<CheckOutcome>;
}

export function createEngine(deps: EngineDeps): Engine {
  const field = (): HeightField => {
    if (deps.heights !== undefined) return deps.heights();
    if (deps.elevation === undefined) throw new Error('the engine has no source of ground heights');
    return demHeightField(deps.elevation);
  };
  return {
    horizon(at, options = {}) {
      return computeProfile(field(), at, options);
    },
    overlayStep(request, signal, pause) {
      return computeOverlayStep(field(), request, signal, pause);
    },
    agreementCells(grid, sun, signal) {
      return agreementShare(field(), grid, sun, signal);
    },
    checkCells(cells, signal) {
      return checkCells(field(), cells, signal);
    },
  };
}
