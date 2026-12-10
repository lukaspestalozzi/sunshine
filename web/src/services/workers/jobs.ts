/**
 * The job kinds of the engine workers and their arguments, shared by the main thread and
 * `engine.worker.ts` (architecture section 6). Features add their kinds here and their handlers in
 * the worker.
 */

/** `horizon`: the crosshair's horizon profile (HOR-1 to HOR-8); its value is the profile or null. */
export interface HorizonJobArgs {
  readonly lat: number;
  readonly lon: number;
  /** HOR-5's early stop, exact for the app's own sun only (core/horizon/horizon.ts). */
  readonly yearClamp: boolean;
}

/**
 * The value of a `horizon` job: the profile (null without ground, HOR-8) and what the debug box
 * tells of it (DEBUG-4, DEBUG-5): the keys of the tiles it read from the worker's own decoded
 * tiles, its duration and the part spent loading tiles (real time of the worker).
 */
export interface HorizonJobValue<P> {
  readonly profile: P | null;
  readonly cachedKeys: readonly string[];
  readonly totalMs: number;
  readonly tilesMs: number;
}

/**
 * `overlay-step` and `overlay-check`: a step of a `Sun & shade` day and DEBUG-7's check, defined
 * with their handlers in engine/overlay-job.ts.
 */
export type { OverlayCheckArgs, OverlayCheckValue, OverlayStepArgs, OverlayStepValue } from '../../engine/overlay-job';
