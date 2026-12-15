// The crosshair's altitude, horizon, sun periods and strip (INFO-1, INFO-2, INFO-6 to INFO-8;
// D4.9). A typed stub: package 26 writes it; the altitude is package 20's (`point-altitude.ts`).

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext, HarnessSeed } from '../app/context.ts';
import type { Horizon } from '../core/horizon.ts';
import type { SunEvents, SunPosition } from '../core/sun.ts';
import type { SunPeriods } from '../core/sunshine.ts';
import type { Instant, LatLon, StepState } from '../core/types.ts';
import { createAltitudeSignal } from './point-altitude.ts';

export type Loadable<T> =
  { readonly is: 'pending' } | { readonly is: 'ready'; readonly value: T } | { readonly is: 'unknown' };

export interface StripStep {
  readonly start: Instant;
  readonly state: StepState;
}

export interface PointService {
  /** Follows the camera every frame (VIEW-8). */
  readonly location: ReadonlySignal<LatLon>;
  /** The stated sun of step 202 where one applies. */
  readonly sun: ReadonlySignal<SunPosition>;
  readonly events: ReadonlySignal<SunEvents>;
  /** INFO-1 */
  readonly altitude: ReadonlySignal<Loadable<number>>;
  /** Of the resting crosshair (INFO-2); a stated horizon of 4.3 replaces the computed one. */
  readonly horizon: ReadonlySignal<Loadable<Horizon>>;
  /** INFO-8 */
  readonly periods: ReadonlySignal<Loadable<SunPeriods>>;
  /** INFO-7, of the selected time. */
  readonly state: ReadonlySignal<StepState>;
  /** INFO-6, of the selected day. */
  readonly strip: ReadonlySignal<readonly StripStep[]>;
  /** INFO-6 */
  readonly progress: ReadonlySignal<{ done: number; total: number } | null>;
  /** The hook's world steps (D5.3): stated horizons and a stated sun for the crosshair. */
  setStatedHorizons(horizons: HarnessSeed['horizons']): void;
  setStatedSun(sun: SunPosition | null): void;
}

/** Inert: the camera's centre as it was when the app was composed, a sun that is nowhere, no event, and
 *  everything of the terrain not computed yet. */
export function createPointService(ctx: AppContext): PointService {
  return {
    location: signal<LatLon>(ctx.camera.camera.value.centre),
    sun: signal<SunPosition>({ azimuth: 0, elevation: 0 }),
    events: signal<SunEvents>({
      sunrise: null,
      sunset: null,
      civilDawn: null,
      civilDusk: null,
      dayLengthMs: 0,
      wholeDay: null,
    }),
    altitude: createAltitudeSignal(ctx),
    horizon: signal<Loadable<Horizon>>({ is: 'pending' }),
    periods: signal<Loadable<SunPeriods>>({ is: 'pending' }),
    state: signal<StepState>('not computed'),
    strip: signal<readonly StripStep[]>([]),
    progress: signal<{ done: number; total: number } | null>(null),
    setStatedHorizons(): void {},
    setStatedSun(): void {},
  };
}
