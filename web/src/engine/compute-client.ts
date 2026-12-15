// The main thread's side of the compute workers: the pool and its jobs (SITE-3; D4.8). A typed
// stub: package 20 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { AppContext } from '../app/context.ts';
import type { Purpose } from '../data/elevation.ts';
import type { JobName, Jobs } from './compute-api.ts';

export interface ComputeClient {
  run<J extends JobName>(
    job: J,
    input: Jobs[J]['in'],
    opts: { purpose: Purpose; signal?: AbortSignal; priority?: number },
  ): Promise<Jobs[J]['out']>;
  renew(): void;
}

/** Inert: no worker is started; every job fails. */
export function createComputeClient(ctx: AppContext): ComputeClient {
  return {
    run: (job) => Promise.reject(new Error(`not implemented: the job ${job}`)),
    renew(): void {},
  };
}
