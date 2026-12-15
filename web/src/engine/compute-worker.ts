// The worker's side of the compute protocol (SITE-3; D4.8). A typed stub: package 20 writes it.
// A worker computes only: it never fetches, reads no clock and sets no timer (D5).
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters

import type { FromWorker, ToWorker } from './compute-api.ts';

/** How a compute worker reaches the main thread: `post` sends a message, with the buffers to transfer;
 *  `stopwatch` gives the real milliseconds since its call, for the duration of a job's own work. */
export interface ComputeWorkerHost {
  post(message: FromWorker, transfer?: Transferable[]): void;
  stopwatch(): () => number;
}

/** Starts the worker's side. Returns the function that takes each message of the main thread.
 *  The stub fails every job that it is asked to run. */
export function createComputeWorker(host: ComputeWorkerHost): (message: ToWorker) => void {
  return (message) => {
    if (message.type === 'run') {
      host.post({ type: 'failed', id: message.id, message: `not implemented: the job ${message.job}` });
    }
  };
}
