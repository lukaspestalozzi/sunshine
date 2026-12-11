/**
 * The engine workers' `Sun & shade` jobs (architecture section 6): one step of a day over its
 * visible area, without the cells that reused layers cover, as packed states (C.3) transferred to
 * the main thread's day manager (SHADE-1 to SHADE-5, SHADE-14); the picture of a step to show
 * (SHADE-8), made here so that the main thread only draws it (PERF-2, D77); and the agreement check
 * of chosen cells of a shown step (DEBUG-7).
 */
import type { GeoRect, MapView } from '../core/geo';
import type { CellToCheck, CheckOutcome } from '../core/overlay/agreement';
import { LayoutCache, renderOverlay, type OverlayImage } from '../core/overlay/image';
import { packStates } from '../core/overlay/packed';
import type { SunDirection } from '../core/sunshine/state';
import type { Engine } from './engine';
import type { JobContext, JobHandler } from './protocol';

export const OVERLAY_STEP_JOB = 'overlay-step';
export const OVERLAY_CHECK_JOB = 'overlay-check';
export const OVERLAY_PICTURE_JOB = 'overlay-picture';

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

/** One layer of a step (core/overlay/day.ts `StepLayer`), as the picture needs it. */
export interface PictureLayer {
  readonly view: MapView;
  readonly cellPt: number;
  readonly sunAzimuthDeg: number;
  readonly packed: Uint8Array;
  readonly clip: GeoRect;
}

export interface OverlayPictureArgs {
  /** The view of the area the step belongs to: the picture covers it (SHADE-8). */
  readonly view: MapView;
  readonly layers: readonly PictureLayer[];
}

export interface OverlayPictureValue {
  readonly width: number;
  readonly height: number;
  /** The picture, where the worker can make a bitmap of it; else its pixels in `rgba`. */
  readonly bitmap?: ImageBitmap;
  readonly rgba?: Uint8ClampedArray<ArrayBuffer>;
  /** DEBUG-4 `image`: the time it took to make, ms. */
  readonly ms: number;
}

/** Architecture section 6: a worker takes its messages after about this much compute, ms. */
const SLICE_MS = 8;

/**
 * The job's handler, on the engine that `engineOf` gives for the job (the worker's engine on the
 * job's tile RPC). `now` is the worker's clock of compute time (`performance.now`); `cachedKeys`
 * the tiles the job read first from the worker's cache, asked once the step is computed; `beside`
 * subscribes to the times of the jobs that the worker ran in this one's pauses (a picture), which
 * are not this job's work either.
 */
export function overlayStepHandler(
  engineOf: (ctx: JobContext) => Engine,
  now: () => number,
  cachedKeys: () => readonly string[] = () => [],
  beside: (listener: (ms: number) => void) => () => void = () => () => undefined,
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
    // A job run in a pause while this one awaits tiles lies within the wait, already left out.
    let others = 0;
    const stopListening = beside((ms) => {
      if (open === 0) others += ms;
    });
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
    let grid: Awaited<ReturnType<Engine['overlayStep']>>;
    try {
      grid = await engineOf(timed).overlayStep({ view, cellPt, sun, covered }, ctx.signal, pause);
    } finally {
      stopListening();
    }
    const packed = packStates(grid.states);
    const value: OverlayStepValue = {
      packed,
      cellCount: grid.states.length,
      nightOnly: grid.nightOnly,
      computeMs: now() - started - waited - others,
      cachedKeys: cachedKeys(),
    };
    return { value, transfer: [packed.buffer] };
  };
}

/**
 * The picture of a step (core/overlay/image.ts). `toBitmap`, where the platform has one, turns it
 * into a bitmap that is transferred, so that the main thread does not even copy the pixels;
 * `made` learns how long each took, so that a step job that this one ran beside can leave it out of
 * its own time (DEBUG-4).
 */
export function overlayPictureHandler(
  now: () => number,
  toBitmap?: (image: OverlayImage) => Promise<ImageBitmap>,
  made: (ms: number) => void = () => undefined,
): JobHandler {
  // The layouts of the steps' layers, made again only for a new area, cell size or sun azimuth.
  const layouts = new LayoutCache();
  return async (args, ctx) => {
    const { view, layers } = args as OverlayPictureArgs;
    // First take the worker's messages: a picture that a newer one replaced is cancelled by now.
    await ctx.yield();
    const started = now();
    const image = renderOverlay(
      view,
      layers.map((layer) => ({
        layout: layouts.of(layer.view, layer.cellPt, layer.sunAzimuthDeg),
        packed: layer.packed,
        clip: layer.clip,
      })),
    );
    const ms = now() - started;
    made(ms);
    const { width, height } = image;
    if (toBitmap === undefined) {
      const value: OverlayPictureValue = { width, height, rgba: image.rgba, ms };
      return { value, transfer: [image.rgba.buffer] };
    }
    const bitmap = await toBitmap(image);
    const value: OverlayPictureValue = { width, height, bitmap, ms };
    return { value, transfer: [bitmap] };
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
