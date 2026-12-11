/**
 * The main thread's side of an engine worker (architecture section 6): a queue of jobs by priority,
 * one job at a time in the worker, cancellation, the tile RPC, and the work tokens of the idle
 * tracker (STEPS.md 5.2).
 *
 * A job holds a token from its start until its outcome, except while it waits for a tile batch: then
 * it waits for the network, which is not work. Queued, it holds none: it waits for the running job. A cancelled job keeps its token until the worker
 * acknowledges that it stopped, so the tests never read a state that the job may still change.
 *
 * A short job may run `alongside`: it is sent at once, beside the running job, and the worker runs
 * it in that job's next pause (a job yields every few milliseconds), so that it never waits for a
 * long one. It holds its own token from its start.
 */
import type { DemTileKey, DemTileResult } from '../../core/ports/dem-tile-source';
import type { FromWorker, WorkerEndpoint } from '../../engine/protocol';
import type { Work } from '../../ports/work';

export type JobOutcome<T> =
  | { readonly status: 'done'; readonly value: T }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string };

export interface JobOptions {
  /** Higher runs first among the queued jobs; a running job is never preempted. Default 0. */
  readonly priority?: number;
  /** What the job's tile requests are for (NET-10's need), passed to the tile source. */
  readonly purpose?: string;
  /** Aborting it cancels the job (dropped while queued, stopped while running). */
  readonly signal?: AbortSignal;
  readonly transfer?: Transferable[];
  /** Sent at once and run in the running job's pauses, not after it (see above). */
  readonly alongside?: boolean;
}

export interface JobHandle<T> {
  readonly outcome: Promise<JobOutcome<T>>;
  cancel(): void;
}

/** Fetches one tile for a job; `signal` aborts when the job is cancelled. Never rejects but on abort. */
export type HostTileSource = (key: DemTileKey, purpose: string, signal: AbortSignal) => Promise<DemTileResult>;

export interface WorkerHost {
  run<T>(kind: string, args: unknown, options?: JobOptions): JobHandle<T>;
  /** Jobs queued or running. */
  pending(): number;
  terminate(): void;
}

interface Job {
  readonly id: number;
  readonly kind: string;
  readonly args: unknown;
  readonly priority: number;
  readonly purpose: string;
  readonly transfer: Transferable[] | undefined;
  readonly controller: AbortController;
  readonly resolve: (outcome: JobOutcome<unknown>) => void;
  state: 'queued' | 'running' | 'cancelling';
  /** Tile batches out; the token is held only while none is. */
  batchesOut: number;
  endToken: (() => void) | null;
}

export interface WorkerHostOptions {
  /** The bytes of the decoded tiles the worker keeps, at each change it reports (DEBUG-5). */
  readonly onMemory?: (bytes: number) => void;
  /** A job found the file of `key` undecodable (ELEV-2); `purpose` is the job's, as for `tiles`. */
  readonly onUndecodable?: (key: DemTileKey, purpose: string) => void;
}

export function createWorkerHost(
  name: string,
  worker: WorkerEndpoint,
  work: Work,
  tiles: HostTileSource,
  options: WorkerHostOptions = {},
): WorkerHost {
  const queue: Job[] = [];
  let current: Job | null = null;
  /** The jobs that run alongside, by id. */
  const beside = new Map<number, Job>();
  let nextId = 1;

  const hold = (job: Job) => {
    job.endToken ??= work.begin(`worker ${name}: ${job.kind}`);
  };
  const release = (job: Job) => {
    job.endToken?.();
    job.endToken = null;
  };

  function finish(job: Job, outcome: JobOutcome<unknown>): void {
    release(job);
    job.resolve(outcome);
    beside.delete(job.id);
    if (current === job) {
      current = null;
      next();
    }
  }

  function send(job: Job): void {
    job.state = 'running';
    // A job is work from its start: queued, it waits for the running job, which holds a token
    // while it computes and none while it waits for the network (then nothing would end the wait).
    hold(job);
    worker.postMessage({ type: 'job', id: job.id, kind: job.kind, args: job.args }, job.transfer);
  }

  function next(): void {
    if (current !== null) return;
    const job = queue.shift();
    if (job === undefined) return;
    current = job;
    send(job);
  }

  function find(id: number): Job | null {
    return current !== null && current.id === id ? current : (beside.get(id) ?? null);
  }

  worker.onmessage = (event: MessageEvent<FromWorker>) => {
    const message = event.data;
    if (message.type === 'memory') {
      options.onMemory?.(message.bytes);
      return;
    }
    const job = find(message.id);
    if (job === null) return;
    switch (message.type) {
      case 'done':
        finish(job, job.state === 'cancelling' ? { status: 'cancelled' } : { status: 'done', value: message.value });
        break;
      case 'failed':
        finish(
          job,
          job.state === 'cancelling' ? { status: 'cancelled' } : { status: 'failed', message: message.message },
        );
        break;
      case 'cancelled':
        finish(job, { status: 'cancelled' });
        break;
      case 'undecodable':
        options.onUndecodable?.(message.key, job.purpose);
        break;
      case 'tiles':
        job.batchesOut++;
        if (job.state !== 'cancelling') release(job);
        void Promise.all(message.keys.map((key) => tiles(key, job.purpose, job.controller.signal))).then(
          (results) => {
            job.batchesOut--;
            if (job.state === 'cancelling' || find(job.id) !== job) return;
            if (job.batchesOut === 0) hold(job);
            worker.postMessage({ type: 'tiles', id: job.id, rid: message.rid, results });
          },
          () => {
            // Aborted with the job: the worker stops on the cancel message.
            job.batchesOut--;
          },
        );
        break;
    }
  };

  worker.onerror = (event: ErrorEvent) => {
    // An uncaught error in the worker names no job: none of the jobs in it can end normally. The
    // running job's end sends the next queued one, which is not among them.
    for (const job of [...beside.values(), ...(current === null ? [] : [current])]) {
      finish(job, { status: 'failed', message: event.message });
    }
  };

  function cancel(job: Job): void {
    if (job.state === 'cancelling') return;
    // A job that has ended (or was dropped) has nothing left to stop.
    if (job.state === 'queued' ? !queue.includes(job) : find(job.id) !== job) return;
    job.controller.abort();
    if (job.state === 'queued') {
      queue.splice(queue.indexOf(job), 1);
      finish(job, { status: 'cancelled' });
      return;
    }
    job.state = 'cancelling';
    // The job runs until the worker acknowledges: it is work again, also if it waited for tiles.
    hold(job);
    worker.postMessage({ type: 'cancel', id: job.id });
  }

  return {
    run<T>(kind: string, args: unknown, options: JobOptions = {}): JobHandle<T> {
      let resolve!: (outcome: JobOutcome<unknown>) => void;
      const outcome = new Promise<JobOutcome<unknown>>((r) => (resolve = r));
      const job: Job = {
        id: nextId++,
        kind,
        args,
        priority: options.priority ?? 0,
        purpose: options.purpose ?? kind,
        transfer: options.transfer,
        controller: new AbortController(),
        resolve,
        state: 'queued',
        batchesOut: 0,
        endToken: null,
      };
      if (options.signal?.aborted === true) {
        resolve({ status: 'cancelled' });
        return { outcome: outcome as Promise<JobOutcome<T>>, cancel: () => undefined };
      }
      options.signal?.addEventListener('abort', () => cancel(job), { once: true });
      if (options.alongside === true) {
        beside.set(job.id, job);
        send(job);
        return { outcome: outcome as Promise<JobOutcome<T>>, cancel: () => cancel(job) };
      }
      let i = queue.length;
      while (i > 0 && (queue[i - 1] as Job).priority < job.priority) i--;
      queue.splice(i, 0, job);
      next();
      return { outcome: outcome as Promise<JobOutcome<T>>, cancel: () => cancel(job) };
    },
    pending: () => queue.length + (current === null ? 0 : 1) + beside.size,
    terminate() {
      worker.terminate();
      for (const job of [...queue, ...(current === null ? [] : [current]), ...beside.values()]) {
        job.controller.abort();
        release(job);
        job.resolve({ status: 'cancelled' });
      }
      queue.length = 0;
      current = null;
      beside.clear();
    },
  };
}
