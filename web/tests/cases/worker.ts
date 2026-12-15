// The worker thread of one case (pool.ts): it runs the case that it is given and posts the result.
// Trust-critical (QA-8).

import { parentPort, workerData } from 'node:worker_threads';
import { refuseNetwork } from './no-network.ts';
import { type CaseRef, failedFor, runCase } from './run.ts';

const network = refuseNetwork();
const result = await runCase(workerData as CaseRef);
const reached = [...new Set(network.reached)];
parentPort!.postMessage(
  reached.length === 0 ? result : failedFor(result, `the case reached for the network: ${reached.join(', ')} (QA-6)`),
);
