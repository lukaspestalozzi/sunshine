// The pool of worker threads that runs the cases (design D6.1). Trust-critical (QA-8).
//
// Each task runs in a worker thread of its own, which ends with it: a case starts with empty
// caches (QA-4) whatever the code before it kept, and its memory is given back. At most `size`
// workers live at a time; the tasks start in the order given (the runner gives the longest first).
// A task always has a result: a worker that throws, ends or does not end in time is a failure of
// its task, never a task left out (QA-3).

import { Worker } from 'node:worker_threads';

export interface PoolOptions<T, R> {
  /** Workers at a time, at least 1. */
  readonly size: number;
  /** The worker's entry. It reads its task from `workerData` and posts one message: the result. */
  readonly worker: URL;
  /** The longest that one task may take, in milliseconds. */
  readonly timeoutMs: number;
  /** The result of a task whose worker gave none. */
  readonly failed: (task: T, reason: string, durationMs: number) => R;
  /** Called as each task ends, in the order in which they end. */
  readonly onResult?: (task: T, result: R) => void;
}

function runOne<T, R>(task: T, options: PoolOptions<T, R>): Promise<R> {
  return new Promise((resolve) => {
    const started = performance.now();
    // The worker runs a file whatever started this process: `--input-type` belongs to a program given as text.
    const execArgv = process.execArgv.filter((arg) => !arg.startsWith('--input-type'));
    const worker = new Worker(options.worker, { workerData: task, execArgv });
    let result: { value: R } | null = null;
    let done = false;
    const finish = (r: R): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    };
    const fail = (reason: string): void => finish(options.failed(task, reason, performance.now() - started));
    const timer = setTimeout(() => {
      fail(`the case did not end within ${options.timeoutMs / 1000} s and was stopped`);
      void worker.terminate();
    }, options.timeoutMs);
    worker.once('message', (value: R) => {
      result = { value };
      // The result is here: the worker's thread is ended, whatever it still holds.
      void worker.terminate();
    });
    worker.once('error', (error: unknown) => {
      if (result === null)
        fail(`the case's worker ended with an error: ${error instanceof Error ? error.message : String(error)}`);
    });
    worker.once('exit', (code) => {
      if (result !== null) finish(result.value);
      else fail(`the case's worker ended without a result (exit code ${code})`);
    });
  });
}

/** Runs every task; resolves with the results in the order of the tasks. Never rejects for a task's sake. */
export async function runPool<T, R>(tasks: readonly T[], options: PoolOptions<T, R>): Promise<R[]> {
  if (!Number.isInteger(options.size) || options.size < 1)
    throw new Error(`a pool has at least one worker, not ${options.size}`);
  const results = new Array<R>(tasks.length);
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < tasks.length) {
      const i = next++;
      const task = tasks[i]!;
      const result = await runOne(task, options);
      results[i] = result;
      options.onResult?.(task, result);
    }
  };
  await Promise.all(Array.from({ length: Math.min(options.size, tasks.length) }, lane));
  return results;
}

/** Longest first by the measured weights; a task without a weight counts as the longest, and names break ties. */
export function longestFirst<T extends { readonly name: string }>(
  tasks: readonly T[],
  weights: Readonly<Record<string, number>>,
): T[] {
  const weight = (t: T): number => {
    const w = weights[t.name];
    return typeof w === 'number' && Number.isFinite(w) && w >= 0 ? w : Number.POSITIVE_INFINITY;
  };
  return [...tasks].sort((a, b) => {
    const [wa, wb] = [weight(a), weight(b)];
    if (wa !== wb) return wa > wb ? -1 : 1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
}
