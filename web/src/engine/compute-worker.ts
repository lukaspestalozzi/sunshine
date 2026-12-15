// The worker's side of the compute protocol (SITE-3; D4.8). A worker computes only: it never
// fetches, reads no clock and sets no timer (D5).
//
// - `init` gives the decoder's WebAssembly module. The worker holds one `TileTerrain` for its life,
//   decoded tiles in memory, the least recently used out first (D4.2).
// - `run` starts a job; the worker runs one at a time, in the order of the messages. A job reads its
//   tiles from the terrain; a tile that the terrain does not hold is asked for with `need`, and the
//   main thread answers each `need` with `tiles`, in the order of the needs. Between two of its
//   messages the worker works; after `need` it waits.
// - A tile that failed stays unavailable in the worker until `renew` (NETW-8: the need changed or the
//   network returned; TileTerrain.forgetFailures), so that a job reads it without asking again.
// - `cancel` aborts the job at its next batch of tiles: a need that waits is answered at once with
//   failed tiles, and the job ends with `failed`. The worker then forgets its failed tiles, so that
//   none that failed only because of the cancel is taken for unavailable: the elevation store on the
//   main thread remembers which tiles really failed and answers those at once. A job computes between
//   its batches without yielding: one with every tile in memory ends before the cancel is read.
// - `done` gives the output, the ids of the different tiles that the job read (BUDGET-5), and the
//   real milliseconds of its work: from the `run` to the `done`, without the time spent waiting for
//   `tiles` (CFG-4 `Timings`, 6.16).

import { computeHorizon } from '../core/horizon.ts';
import { computeOverlayStep } from '../core/overlay.ts';
import {
  altitude,
  altitudeTiles,
  type RawTile,
  type Terrain,
  TileNotEnsuredError,
  TileTerrain,
} from '../core/terrain.ts';
import { type TileKey, tileId } from '../core/types.ts';
import { createWebpDecoder, type WebpDecoder } from '../core/webp.ts';
import type { FromWorker, JobName, Jobs, ToWorker } from './compute-api.ts';

/** How a compute worker reaches the main thread: `post` sends a message, with the buffers to transfer;
 *  `stopwatch` gives the real milliseconds since its call, for the duration of a job's own work. */
export interface ComputeWorkerHost {
  post(message: FromWorker, transfer?: Transferable[]): void;
  stopwatch(): () => number;
  /** Makes the decoder from the module of `init`; by default the decoder of `core/webp.ts`. For tests. */
  decoder?(wasm: WebAssembly.Module): Promise<WebpDecoder>;
  /** The bound of the decoded tiles that the worker keeps; by default the terrain's own. */
  maxDecodedTiles?: number;
}

/** What a job computes, on the worker's terrain. */
type JobFn<J extends JobName> = (
  terrain: Terrain,
  input: Jobs[J]['in'],
  signal: AbortSignal,
) => Promise<Jobs[J]['out']>;

const JOBS: { [J in JobName]: JobFn<J> } = {
  async altitude(terrain, { p }, signal) {
    const keys = altitudeTiles(p);
    for (let attempt = 0; ; attempt++) {
      await terrain.ensure(keys);
      signal.throwIfAborted();
      try {
        return altitude(terrain, p);
      } catch (error) {
        // dropped from memory by a job beside it: ensured again
        if (!(error instanceof TileNotEnsuredError) || attempt >= 3) throw error;
      }
    }
  },
  horizon: (terrain, { p, azimuthIndices }, signal) =>
    computeHorizon(terrain, p, azimuthIndices === undefined ? { signal } : { signal, azimuthIndices }),
  overlayStep: async (terrain, { grid, t, sun }, signal) =>
    computeOverlayStep(terrain, grid, t, sun === undefined ? { signal } : { sun, signal }),
};

const failedTiles = (n: number): RawTile[] => Array.from({ length: n }, () => ({ kind: 'failed' }) as const);

interface Running {
  readonly id: number;
  readonly controller: AbortController;
  /** The needs that wait for their tiles, in the order in which they were posted. */
  readonly waiting: { readonly n: number; readonly resolve: (tiles: RawTile[]) => void }[];
  /** The ids of the tiles that the job asked the main thread for. */
  readonly asked: Set<string>;
  readonly elapsed: () => number;
  /** The real milliseconds spent with at least one need waiting. */
  waitMs: number;
  waitingSince: number;
}

/** A terrain that notes the tiles a job ensures, over the worker's own terrain. */
function noting(terrain: TileTerrain, read: Set<string>): Terrain {
  return {
    ensure(keys: readonly TileKey[]): Promise<void> {
      for (const k of keys) read.add(tileId(k));
      return terrain.ensure(keys);
    },
    heightAt: (z, px, py) => terrain.heightAt(z, px, py),
    unavailable: (z, x, y) => terrain.unavailable(z, x, y),
    get tilesRead() {
      return terrain.tilesRead;
    },
  };
}

/** Starts the worker's side. Returns the function that takes each message of the main thread. */
export function createComputeWorker(host: ComputeWorkerHost): (message: ToWorker) => void {
  let initialised: (wasm: WebAssembly.Module) => void = () => {};
  const module = new Promise<WebAssembly.Module>((resolve) => {
    initialised = resolve;
  });
  let ready: Promise<TileTerrain> | null = null;
  /** The terrain once it exists. */
  let held: TileTerrain | null = null;
  let current: Running | null = null;
  /** A `renew` came while a job ran. */
  let renewAfter = false;
  const queue: Extract<ToWorker, { type: 'run' }>[] = [];

  const source = {
    get(keys: readonly TileKey[]): Promise<RawTile[]> {
      const job = current;
      if (job === null || job.controller.signal.aborted) return Promise.resolve(failedTiles(keys.length));
      for (const k of keys) job.asked.add(tileId(k));
      return new Promise<RawTile[]>((resolve) => {
        if (job.waiting.length === 0) job.waitingSince = job.elapsed();
        job.waiting.push({ n: keys.length, resolve });
        host.post({ type: 'need', id: job.id, keys: keys.map((k) => ({ z: k.z, x: k.x, y: k.y })) });
      });
    },
  };

  const terrain = (): Promise<TileTerrain> => {
    ready ??= module.then(async (wasm) => {
      const decoder = await (host.decoder ?? createWebpDecoder)(wasm);
      held = new TileTerrain(
        source,
        decoder,
        host.maxDecodedTiles === undefined ? undefined : { maxDecodedTiles: host.maxDecodedTiles },
      );
      return held;
    });
    return ready;
  };

  /** Hands the tiles of the oldest need of the job to it. */
  const answer = (job: Running, tiles: readonly RawTile[] | null): void => {
    const need = job.waiting.shift();
    if (need === undefined) return;
    if (job.waiting.length === 0) job.waitMs += job.elapsed() - job.waitingSince;
    const given = tiles !== null && tiles.length === need.n ? [...tiles] : failedTiles(need.n);
    need.resolve(given);
  };

  const run = async (message: Extract<ToWorker, { type: 'run' }>): Promise<void> => {
    const job: Running = {
      id: message.id,
      controller: new AbortController(),
      waiting: [],
      asked: new Set(),
      elapsed: host.stopwatch(),
      waitMs: 0,
      waitingSince: 0,
    };
    current = job;
    const read = new Set<string>();
    try {
      const t = await terrain();
      const before = t.tilesRead.size;
      const fn = JOBS[message.job] as JobFn<JobName>;
      const output = await fn(noting(t, read), message.input, job.controller.signal);
      // the tiles that the terrain read for the job beyond those it was asked to ensure (TERR-2's coarser tiles)
      let i = 0;
      for (const id of t.tilesRead) if (i++ >= before) read.add(id);
      for (const id of job.asked) read.add(id);
      const workMs = Math.max(0, job.elapsed() - job.waitMs);
      current = null;
      host.post({ type: 'done', id: job.id, output, tilesRead: [...read], workMs });
    } catch (error) {
      current = null;
      const why = job.controller.signal.aborted
        ? 'cancelled'
        : error instanceof Error
          ? error.message || error.name
          : String(error);
      host.post({ type: 'failed', id: job.id, message: why });
    } finally {
      // a need still waiting has nobody to read it any more
      for (const need of job.waiting.splice(0)) need.resolve(failedTiles(need.n));
      if (job.controller.signal.aborted || renewAfter) held?.forgetFailures();
      renewAfter = false;
      next();
    }
  };

  const next = (): void => {
    if (current !== null) return;
    const message = queue.shift();
    if (message !== undefined) void run(message);
  };

  return (message) => {
    switch (message.type) {
      case 'init':
        initialised(message.wasm);
        return;
      case 'run':
        queue.push(message);
        next();
        return;
      case 'tiles':
        if (current !== null && current.id === message.id) answer(current, message.tiles);
        return;
      case 'cancel': {
        if (current !== null && current.id === message.id) {
          const job = current;
          job.controller.abort();
          while (job.waiting.length > 0) answer(job, null);
          return;
        }
        const at = queue.findIndex((m) => m.id === message.id);
        if (at >= 0) {
          queue.splice(at, 1);
          host.post({ type: 'failed', id: message.id, message: 'cancelled' });
        }
        return;
      }
      case 'renew':
        // Between jobs at once; during a job when it has ended, so that the job reads what it has ensured.
        if (current === null) held?.forgetFailures();
        else renewAfter = true;
        return;
    }
  };
}
