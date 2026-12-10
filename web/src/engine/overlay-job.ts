/**
 * The engine workers' `Sun & shade` step job (SHADE-1 to SHADE-5, SHADE-14; architecture section
 * 6): one step of a day over its visible area, without the cells that reused layers cover, as
 * packed states (C.3) transferred to the main thread's day manager.
 */
import type { GeoRect, MapView } from '../core/geo';
import { packStates } from '../core/overlay/packed';
import type { SunDirection } from '../core/sunshine/state';
import type { Engine } from './engine';
import type { JobContext, JobHandler } from './protocol';

export const OVERLAY_STEP_JOB = 'overlay-step';

export interface OverlayStepArgs {
  readonly view: MapView;
  readonly cellPt: number;
  readonly sun: SunDirection;
  readonly covered: readonly GeoRect[];
}

export interface OverlayStepValue {
  /** The area's cells in layout order, 2 bits each; 0 where `covered`. */
  readonly packed: Uint8Array;
  readonly cellCount: number;
  readonly nightOnly: boolean;
}

/** Architecture section 6: a worker takes its messages after about this much compute, ms. */
const SLICE_MS = 8;

/**
 * The job's handler, on the engine that `engineOf` gives for the job (the worker's engine on the
 * job's tile RPC). `now` is the worker's clock of compute time (`performance.now`).
 */
export function overlayStepHandler(engineOf: (ctx: JobContext) => Engine, now: () => number): JobHandler {
  return async (args, ctx) => {
    const { view, cellPt, sun, covered } = args as OverlayStepArgs;
    let sliceStart = now();
    const pause = (): Promise<void> | undefined => {
      if (now() - sliceStart < SLICE_MS) return undefined;
      return ctx.yield().then(() => {
        sliceStart = now();
      });
    };
    const grid = await engineOf(ctx).overlayStep({ view, cellPt, sun, covered }, ctx.signal, pause);
    const packed = packStates(grid.states);
    const value: OverlayStepValue = { packed, cellCount: grid.states.length, nightOnly: grid.nightOnly };
    return { value, transfer: [packed.buffer] };
  };
}
