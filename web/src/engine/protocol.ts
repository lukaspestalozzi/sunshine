/**
 * The messages between the main thread and an engine worker (architecture section 6). Workers only
 * compute: no timers, no waits, no network. A job that needs elevation tiles asks the main thread
 * for them in batches (tile RPC); the main thread fetches them through the network service on S.
 *
 * A job awaits one tile batch at a time and computes between batches: while a batch is out, the job
 * holds no work token (it waits for S or a server, STEPS.md 5.2); while it computes, it holds one.
 */
import type { DemTileKey, DemTileResult } from '../core/ports/dem-tile-source';

/** Main thread → worker. */
export type ToWorker =
  | { readonly type: 'job'; readonly id: number; readonly kind: string; readonly args: unknown }
  | { readonly type: 'cancel'; readonly id: number }
  | { readonly type: 'tiles'; readonly id: number; readonly rid: number; readonly results: readonly DemTileResult[] };

/** Worker → main thread. */
export type FromWorker =
  | { readonly type: 'done'; readonly id: number; readonly value: unknown }
  | { readonly type: 'failed'; readonly id: number; readonly message: string }
  /** The acknowledgement of a cancel: the job has stopped. */
  | { readonly type: 'cancelled'; readonly id: number }
  | { readonly type: 'tiles'; readonly id: number; readonly rid: number; readonly keys: readonly DemTileKey[] }
  /** The bytes of the decoded tiles the worker keeps now, sent when they change (DEBUG-5's `Memory`). */
  | { readonly type: 'memory'; readonly bytes: number }
  /** A tile file that the job got could not be decoded (ELEV-2): its holder drops it (NET-9). */
  | { readonly type: 'undecodable'; readonly id: number; readonly key: DemTileKey };

/** The shape of a worker as the host uses it: a `Worker`, or a fake in the unit tests. */
export interface WorkerEndpoint {
  postMessage(message: ToWorker, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<FromWorker>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  terminate(): void;
}

/** The worker's side of the endpoint. */
export interface WorkerScope {
  postMessage(message: FromWorker, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
}

/** What a job's code gets from the worker runtime. */
export interface JobContext {
  /** Aborted when the main thread cancels the job. */
  readonly signal: AbortSignal;
  /** Fetches a batch of tiles through the main thread; rejects with the abort reason on cancel. */
  tiles(keys: readonly DemTileKey[]): Promise<DemTileResult[]>;
  /** Lets the worker's event loop run (≈ every 8 ms of compute), and stops the job if cancelled. */
  yield(): Promise<void>;
  /** Tells the main thread that the file of `key` it sent could not be decoded (ELEV-2, NET-9). */
  undecodable?(key: DemTileKey): void;
}

/** A job's value, with the buffers to transfer instead of copying. */
export interface JobValue {
  readonly value: unknown;
  readonly transfer?: Transferable[];
}

export type JobHandler = (args: unknown, ctx: JobContext) => Promise<JobValue>;
