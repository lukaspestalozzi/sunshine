// The entry of the compute workers (D2, D4.8). A worker computes only: it never fetches, reads no
// clock and sets no timer (D5); `performance` gives the duration of its own work.

import { createComputeWorker } from './engine/compute-worker.ts';

const receive = createComputeWorker({
  post: (message, transfer) => self.postMessage(message, { transfer: transfer ?? [] }),
  stopwatch: () => {
    const started = performance.now();
    return () => performance.now() - started;
  },
});

self.onmessage = (event: MessageEvent): void => receive(event.data);
