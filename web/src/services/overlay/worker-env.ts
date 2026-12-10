/**
 * The day manager's environment on the engine workers (architecture section 6): the selected
 * time's step on worker F, the rest of the day on worker B, each a job `overlay-step`
 * (engine/overlay-job.ts); the sun position on the main thread.
 */
import type { CellToCheck, CheckOutcome } from '../../core/overlay/agreement';
import { sunPosition } from '../../core/sun';
import {
  OVERLAY_CHECK_JOB,
  OVERLAY_STEP_JOB,
  type OverlayCheckArgs,
  type OverlayStepArgs,
  type OverlayStepValue,
} from '../../engine/overlay-job';
import type { WorkerHost } from '../workers/host';
import type { ComputationRecord, DayManagerEnv } from './day-manager';

export interface OverlayWorkers {
  /** F: the crosshair's horizon and the selected time's step. */
  readonly foreground: WorkerHost;
  /** B: the rest of the day. */
  readonly background: WorkerHost;
}

/** NET-10's need of the overlay's tile requests, and of the agreement check's. */
export const OVERLAY_PURPOSE = 'overlay';
export const AGREEMENT_PURPOSE = 'agreement';

export interface EnvOptions {
  readonly computation?: (record: ComputationRecord) => void;
  /** Real time, ms (DEBUG-4). */
  readonly now?: () => number;
}

export function workerOverlayEnv(workers: OverlayWorkers, options: EnvOptions = {}): DayManagerEnv {
  return {
    sun: (at, lat, lon) => sunPosition(at, lat, lon),
    async compute(job, lane, signal) {
      const host = lane === 'selected' ? workers.foreground : workers.background;
      const args: OverlayStepArgs = { view: job.view, cellPt: job.cellPt, sun: job.sun, covered: job.covered };
      const handle = host.run<OverlayStepValue>(OVERLAY_STEP_JOB, args, { purpose: OVERLAY_PURPOSE, signal });
      const outcome = await handle.outcome;
      return outcome.status === 'done' ? outcome.value : undefined;
    },
    ...options,
  };
}

/**
 * DEBUG-7's check on worker B, in the background: before the day's next step (a running job is
 * never preempted), so that its outcome does not wait for the whole day.
 */
export function workerCheck(
  workers: OverlayWorkers,
): (cells: readonly CellToCheck[], signal: AbortSignal) => Promise<CheckOutcome | undefined> {
  return async (cells, signal) => {
    const args: OverlayCheckArgs = { cells };
    const handle = workers.background.run<CheckOutcome>(OVERLAY_CHECK_JOB, args, {
      purpose: AGREEMENT_PURPOSE,
      priority: 1,
      signal,
    });
    const outcome = await handle.outcome;
    return outcome.status === 'done' ? outcome.value : undefined;
  };
}

/**
 * Until the app has engine workers: every step waits until it is stopped, so the day manager
 * shows the computing notice and starts nothing twice.
 */
export function waitingOverlayEnv(options: EnvOptions = {}): DayManagerEnv {
  return {
    sun: (at, lat, lon) => sunPosition(at, lat, lon),
    compute: (_job, _lane, signal) => untilStopped(signal),
    ...options,
  };
}

/** Until the app has engine workers: the check waits until it is stopped. */
export function waitingCheck(_cells: readonly CellToCheck[], signal: AbortSignal): Promise<undefined> {
  return untilStopped(signal);
}

function untilStopped(signal: AbortSignal): Promise<undefined> {
  return new Promise((resolve) => signal.addEventListener('abort', () => resolve(undefined), { once: true }));
}
