/**
 * The engine workers' `Sun & shade` jobs (architecture section 6): one step of a day over its
 * visible area, without the cells that reused layers cover, as packed states (C.3) transferred to
 * the main thread's day manager (SHADE-1 to SHADE-5, SHADE-14); and the agreement check of chosen
 * cells of a shown step (DEBUG-7).
 */
import type { GeoRect, MapView } from '../core/geo';
import type { CellToCheck, CheckOutcome } from '../core/overlay/agreement';
import { packStates } from '../core/overlay/packed';
import type { SunDirection } from '../core/sunshine/state';
import type { Engine } from './engine';
import type { JobContext, JobHandler } from './protocol';

export const OVERLAY_STEP_JOB = 'overlay-step';
export const OVERLAY_CHECK_JOB = 'overlay-check';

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
  /** DEBUG-4 `Grid`: the job's own work, ms, without the waits for tiles. */
  readonly computeMs: number;
  /** DEBUG-5: the tiles the job read first from the worker's own decoded tiles. */
  readonly cachedKeys: readonly string[];
}

export interface OverlayCheckArgs {
  readonly cells: readonly CellToCheck[];
}

export type OverlayCheckValue = CheckOutcome;

/** Architecture section 6: a worker takes its messages after about this much compute, ms. */
const SLICE_MS = 8;

/**
 * The job's handler, on the engine that `engineOf` gives for the job (the worker's engine on the
 * job's tile RPC). `now` is the worker's clock of compute time (`performance.now`); `cachedKeys`
 * the tiles the job read first from the worker's cache, asked once the step is computed.
 */
export function overlayStepHandler(
  engineOf: (ctx: JobContext) => Engine,
  now: () => number,
  cachedKeys: () => readonly string[] = () => [],
): JobHandler {
  return async (args, ctx) => {
    const { view, cellPt, sun, covered } = args as OverlayStepArgs;
    const started = now();
    // The tile batches are waits for the network, not the job's work (DEBUG-4). A step loads its
    // tiles side by side, so the time during which at least one batch is awaited counts once:
    // summed, overlapping waits exceeded the job's whole time at night and `Grid` read 0.0 ms.
    let waited = 0;
    let open = 0;
    let since = 0;
    const timed: JobContext = {
      signal: ctx.signal,
      yield: () => ctx.yield(),
      tiles: async (keys) => {
        if (open++ === 0) since = now();
        try {
          return await ctx.tiles(keys);
        } finally {
          if (--open === 0) waited += now() - since;
        }
      },
    };
    let sliceStart = now();
    const pause = (): Promise<void> | undefined => {
      if (now() - sliceStart < SLICE_MS) return undefined;
      return ctx.yield().then(() => {
        sliceStart = now();
      });
    };
    const grid = await engineOf(timed).overlayStep({ view, cellPt, sun, covered }, ctx.signal, pause);
    const packed = packStates(grid.states);
    const value: OverlayStepValue = {
      packed,
      cellCount: grid.states.length,
      nightOnly: grid.nightOnly,
      computeMs: now() - started - waited,
      cachedKeys: cachedKeys(),
    };
    return { value, transfer: [packed.buffer] };
  };
}

/** DEBUG-7's check of chosen cells, on the engine that `engineOf` gives for the job. */
export function overlayCheckHandler(engineOf: (ctx: JobContext) => Engine): JobHandler {
  return async (args, ctx) => {
    const { cells } = args as OverlayCheckArgs;
    const value: OverlayCheckValue = await engineOf(ctx).checkCells(cells, ctx.signal);
    return { value };
  };
}
