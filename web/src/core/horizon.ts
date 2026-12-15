// The horizon of a point (TERR-4, TERR-5; D4.2). A typed stub: package 15 writes the bodies.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { Terrain } from './terrain.ts';
import type { LatLon } from './types.ts';

export const HORIZON_AZIMUTHS = 1440;

/** angles[i] is the horizon at azimuth i * 0.25 degrees; NaN where TERR-5 leaves it unknown. */
export interface Horizon {
  readonly angles: Float32Array;
}

export interface HorizonOptions {
  /** Only these indices of the grid are traced (the case kind horizon with single azimuths); default all. */
  readonly azimuthIndices?: readonly number[];
  readonly signal?: AbortSignal;
}

export function computeHorizon(terrain: Terrain, p: LatLon, opts?: HorizonOptions): Promise<Horizon> {
  throw new Error('not implemented: computeHorizon');
}

/** TERR-4 between grid azimuths. */
export function horizonAt(h: Horizon, azimuth: number): number {
  throw new Error('not implemented: horizonAt');
}

/** Step 23. */
export function completeHorizon(angle: number): Horizon {
  throw new Error('not implemented: completeHorizon');
}

/** Step 24, case inputs. */
export function horizonFromTable(rows: readonly { azimuth: number; angle: number }[]): Horizon {
  throw new Error('not implemented: horizonFromTable');
}
