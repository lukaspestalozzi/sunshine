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
