/**
 * The day manager's environment on the engine workers (architecture section 6): the selected
 * time's step on worker F, the rest of the day on worker B, each a job `overlay-step`
 * (engine/overlay-job.ts); the sun position on the main thread.
 */
import { sunPosition } from '../../core/sun';
import { OVERLAY_STEP_JOB, type OverlayStepArgs, type OverlayStepValue } from '../../engine/overlay-job';
import type { WorkerHost } from '../workers/host';
import type { ComputationRecord, DayManagerEnv } from './day-manager';

export interface OverlayWorkers {
  /** F: the crosshair's horizon and the selected time's step. */
  readonly foreground: WorkerHost;
  /** B: the rest of the day. */
  readonly background: WorkerHost;
}

/** NET-10's need of the overlay's tile requests. */
export const OVERLAY_PURPOSE = 'overlay';

export function workerOverlayEnv(
  workers: OverlayWorkers,
  computation?: (record: ComputationRecord) => void,
): DayManagerEnv {
  return {
    sun: (at, lat, lon) => sunPosition(at, lat, lon),
    async compute(job, lane, signal) {
      const host = lane === 'selected' ? workers.foreground : workers.background;
      const args: OverlayStepArgs = { view: job.view, cellPt: job.cellPt, sun: job.sun, covered: job.covered };
      const handle = host.run<OverlayStepValue>(OVERLAY_STEP_JOB, args, { purpose: OVERLAY_PURPOSE, signal });
      const outcome = await handle.outcome;
      return outcome.status === 'done' ? outcome.value : undefined;
    },
    ...(computation === undefined ? {} : { computation }),
  };
}

/**
 * Until the app has engine workers: every step waits until it is stopped, so the day manager
 * shows the computing notice and starts nothing twice.
 */
export function waitingOverlayEnv(computation?: (record: ComputationRecord) => void): DayManagerEnv {
  return {
    sun: (at, lat, lon) => sunPosition(at, lat, lon),
    compute: (_job, _lane, signal) =>
      new Promise((resolve) => signal.addEventListener('abort', () => resolve(undefined), { once: true })),
    ...(computation === undefined ? {} : { computation }),
  };
}
