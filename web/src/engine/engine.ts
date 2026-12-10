/**
 * The engine: the terrain computations that run in the app's engine workers (docs/web-architecture.md
 * section 6) and, in-process, in the case runner and the unit tests. Each computation reads ground
 * heights through its own height field: the DEM through the elevation service, or a replacement
 * that the case runner gives (TEST-4).
 */
import { demHeightField } from '../core/elevation/dem-field';
import type { ElevationService } from '../core/elevation/elevation';
import { groundAt } from '../core/elevation/ground';
import { heightBound } from '../core/horizon/height-bound';
import {
  AZIMUTH_COUNT,
  AZIMUTH_STEP_DEG,
  EYE_ABOVE_GROUND_M,
  EYE_ZOOM,
  emptyProfile,
  rayValue,
  setAzimuth,
  type HorizonProfile,
} from '../core/horizon/profile';
import { traceRays, type Observer, type Ray } from '../core/horizon/trace';
import { computeOverlayStep, type OverlayGrid, type OverlayRequest } from '../core/overlay/step';
import { agreementShare, type AgreementResult } from '../core/overlay/agreement';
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

export interface HorizonOptions {
  /** The grid azimuth indices to trace (0 … 1439); all of them when absent. */
  readonly azimuths?: readonly number[];
  readonly signal?: AbortSignal;
}

export interface Engine {
  /** HOR-1 to HOR-8: the horizon profile of a location; undefined when its ground is unknown (HOR-8). */
  horizon(
    at: { readonly lat: number; readonly lon: number },
    options?: HorizonOptions,
  ): Promise<HorizonProfile | undefined>;
  /** SHADE-1 to SHADE-5: the cells of one instant's overlay of a view. */
  overlayStep(request: OverlayRequest, signal?: AbortSignal): Promise<OverlayGrid>;
  /**
   * SHADE-6: the share of cells whose state equals the point sunshine at their sample point with the
   * cell's sun, tracing the two grid azimuths around the sun's azimuth (B.7).
   */
  agreementCells(grid: OverlayGrid, sun: SunDirection, signal?: AbortSignal): Promise<AgreementResult>;
}

export function createEngine(deps: EngineDeps): Engine {
  const field = (): HeightField => {
    if (deps.heights !== undefined) return deps.heights();
    if (deps.elevation === undefined) throw new Error('the engine has no source of ground heights');
    return demHeightField(deps.elevation);
  };
  return {
    async horizon(at, options = {}) {
      const heights = field();
      const ground = await groundAt(heights, at.lat, at.lon, EYE_ZOOM, options.signal);
      if (Number.isNaN(ground)) return undefined;
      const observer: Observer = {
        lat: at.lat,
        lon: at.lon,
        eyeM: ground + EYE_ABOVE_GROUND_M,
        boundM: heightBound(at.lat, at.lon),
      };
      const indices = options.azimuths ?? Array.from({ length: AZIMUTH_COUNT }, (_, i) => i);
      const rays: Ray[] = indices.map((i) => ({ observer: 0, azimuthDeg: i * AZIMUTH_STEP_DEG }));
      const outcome = await traceRays(heights, [observer], rays, options.signal);
      const profile = emptyProfile(ground, observer.eyeM, observer.boundM);
      indices.forEach((i, r) => {
        setAzimuth(
          profile,
          i,
          rayValue(outcome.maxSlope[r] as number, outcome.gapM[r] as number, observer.eyeM, observer.boundM),
        );
      });
      return profile;
    },
    overlayStep(request, signal) {
      return computeOverlayStep(field(), request, signal);
    },
    agreementCells(grid, sun, signal) {
      return agreementShare(field(), grid, sun, signal);
    },
  };
}
