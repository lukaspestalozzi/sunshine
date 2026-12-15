// A worker for the tests of pool.ts: it does what its task says.

import { parentPort, workerData } from 'node:worker_threads';

const task = workerData as { name: string; act: 'answer' | 'throw' | 'exit' | 'hang' | 'linger'; ms?: number };
const started = Date.now();

if (task.act === 'throw') throw new Error(`${task.name} threw`);
if (task.act === 'exit') process.exit(3);
if (task.act === 'hang') setInterval(() => {}, 1000);
if (task.act === 'answer' || task.act === 'linger') {
  setTimeout(() => {
    parentPort!.postMessage({ name: task.name, started, ended: Date.now() });
    // A worker that still holds a timer after its answer is ended by the pool.
    if (task.act === 'linger') setInterval(() => {}, 1000);
  }, task.ms ?? 0);
}
