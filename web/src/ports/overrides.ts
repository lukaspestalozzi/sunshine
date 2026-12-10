/**
 * Test-only replacements of computed values (STEPS.md 4.3 and 4.6 item 7). Production: none. The
 * app asks for them where it would compute the value, so the code path stays the same in both
 * builds.
 */
import type { LatLon } from '../e2e/test-api';

/** One row of an injected horizon profile (steps 23, 24); later rows override earlier ones. */
export interface HorizonOverrideRow {
  /** Clockwise, both ends included, degrees. */
  readonly azimuths: readonly [number, number];
  /** The horizon angle; the lower bound (HOR-6) where `upperDeg` is not null. */
  readonly angleDeg: number;
  readonly upperDeg: number | null;
}

/** The profile to use as the point horizon at `at` instead of tracing the terrain, if any. */
export type HorizonOverride = (at: LatLon) => readonly HorizonOverrideRow[] | undefined;

/** Step 202: the sun position of the selected location at the selected instant, if replaced. */
export interface SunOverrideValue {
  readonly azimuthDeg: number;
  /** The geometric elevation (DOM-20); the app derives the apparent one (DOM-21). */
  readonly elevationDeg: number;
}
export type SunOverride = () => SunOverrideValue | null;

export const NO_HORIZON_OVERRIDE: HorizonOverride = () => undefined;
export const NO_SUN_OVERRIDE: SunOverride = () => null;
