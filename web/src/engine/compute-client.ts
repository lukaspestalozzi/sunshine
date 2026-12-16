// The main thread's side of the compute workers: the pool and its jobs (SITE-3; D4.8, D5.1).
//
// - A pool of clamp(floor(cores / 2), 1, 3) module workers (D8 decision 14), started when a job first
//   needs one; each gets the WebP decoder's module with `init` first.
// - Jobs wait in one queue, the highest priority first, then in the order of their calls. A job goes to
//   the free worker that was started first, so that one worker after another keeps the tiles of the
//   same work in memory.
// - A worker's `need` is answered from the elevation store (`ctx.elevation.get`, with the job's
//   purpose), in the order of the needs; the bytes are transferred. A tile that several jobs need at
//   the same time is requested once: the store holds one request per tile (NETW-3).
// - Busy (D5.1): a job is the app's work from the message that starts or feeds it until the worker's
//   next message; while its worker waits for tiles that a server holds, the app is idle (5.2).
// - An abort rejects the job at once with the signal's reason and tells the worker, which stops at its
//   next batch of tiles; the worker takes no other job before it has ended that one.
// - A worker that fails (an uncaught error, a message it cannot read) is ended and replaced when a
//   job next needs one; its job fails.
// - `renew()`: the need changed, failed tiles may be asked for again (NETW-8): the store and every
//   worker forget their failures. The network's return does the same for the workers by itself.
// - Unless the caller takes the job's report (`onReport`), a horizon job of the purpose `horizon` sets
//   the debug lines `Horizon` (its duration, with the part spent on tiles) and `Horizon tiles`, and an
//   overlay step of the purpose `overlay` the line `Overlay tiles` (CFG-4).

import type { AppContext } from '../app/context.ts';
import type { RawTile, RawTileSource } from '../core/terrain.ts';
import { type TileKey, tileId } from '../core/types.ts';
import { createWebpDecoder, type WebpDecoder } from '../core/webp.ts';
import type { ElevationStore, Purpose } from '../data/elevation.ts';
import type { Platform, PlatformWorker } from '../platform/types.ts';
import type { FromWorker, JobName, Jobs, ToWorker } from './compute-api.ts';
import { durationText, type TileCounts } from './stats.ts';

/** What a job did, for the debug box and the works (CFG-4, 6.16). */
export interface JobReport {
  readonly job: JobName;
  readonly purpose: Purpose;
  /** Real milliseconds from the call of `run` to the job's end. */
  readonly totalMs: number;
  /** Real milliseconds of the worker's own work, without its waits for tiles. */
  readonly workMs: number;
  /** The ids (`z/x/y`) of the different tiles that the job read (BUDGET-5). */
  readonly tilesRead: readonly string[];
  /** Per data source (CFG-4 `Tiles`): read from the network, from the store's or the worker's memory, or
   *  unavailable. The browser's HTTP cache (the website's storage, NETW-5) cannot be told from the network
   *  by the page: `storage` is 0. */
  readonly counts: TileCounts;
}

export interface ComputeClient {
  run<J extends JobName>(
    job: J,
    input: Jobs[J]['in'],
    opts: {
      purpose: Purpose;
      signal?: AbortSignal;
      priority?: number;
      /** Added by package 20: takes the job's report when it is done; the client then sets no debug line. */
      onReport?: (report: JobReport) => void;
    },
  ): Promise<Jobs[J]['out']>;
  renew(): void;
  /** Added by package 32: the workers that would take a job at once, started or not, less the jobs that
   *  wait for one. 0 when a new job would wait behind the jobs that hold every worker (OVL-7). */
  freeWorkers?(): number;
}

/** D8 decision 14: half the cores the browser reports, 1 to 3. */
export function poolSize(cores: number): number {
  return Math.min(3, Math.max(1, Math.floor(cores / 2)));
}

// --- the decoder's module ------------------------------------------------------------------------

/** The address of the WebP decoder's module, an asset of the website's own origin (SITE-1). */
export const WEBP_WASM_URL: string = new URL(
  '../../node_modules/@jsquash/webp/codec/dec/webp_dec.wasm',
  import.meta.url,
).href;

const modules = new WeakMap<Platform, Promise<WebAssembly.Module>>();

/** The decoder's module, loaded once per page (busy while it loads: Platform.env.wasm). A load that failed is
 *  tried again at the next call. */
export function webpModule(platform: Platform): Promise<WebAssembly.Module> {
  let loading = modules.get(platform);
  if (loading === undefined) {
    loading = platform.env.wasm(WEBP_WASM_URL);
    modules.set(platform, loading);
    loading.catch(() => {
      if (modules.get(platform) === loading) modules.delete(platform);
    });
  }
  return loading;
}

const decoders = new WeakMap<WebAssembly.Module, Promise<WebpDecoder>>();

/** A decoder on the main thread (the altitude, INFO-1), from the page's module; started once per module, busy
 *  while it starts. */
export function mainThreadDecoder(platform: Platform, module?: Promise<WebAssembly.Module>): Promise<WebpDecoder> {
  return (module ?? webpModule(platform)).then((m) => {
    let decoder = decoders.get(m);
    if (decoder === undefined) {
      decoder = platform.busy.during('start the WebP decoder', createWebpDecoder(m));
      decoders.set(m, decoder);
      decoder.catch(() => {
        if (decoders.get(m) === decoder) decoders.delete(m);
      });
    }
    return decoder;
  });
}

// --- where tiles come from -----------------------------------------------------------------------

/** The bound of the ids that the store has given: about as many tiles as its memory holds. */
const GIVEN_KEPT = 4096;
const given = new WeakMap<ElevationStore, Set<string>>();

/** Asks the store for tiles of a purpose and notes for each whether it was read from the network, from
 *  memory (the store gave it before and keeps raw bytes in memory) or is unavailable. */
export function askStore(
  store: ElevationStore,
  keys: readonly TileKey[],
  purpose: Purpose,
  note?: (id: string, source: 'network' | 'memory' | 'unavailable') => void,
): Promise<RawTile[]> {
  let seen = given.get(store);
  if (seen === undefined) {
    seen = new Set();
    given.set(store, seen);
  }
  const known = seen;
  return store.get(keys, purpose).then(
    (tiles) => {
      keys.forEach((k, i) => {
        const id = tileId(k);
        const t = tiles[i];
        if (t === undefined || t.kind === 'failed') {
          note?.(id, 'unavailable');
          return;
        }
        note?.(id, known.has(id) ? 'memory' : 'network');
        known.delete(id);
        known.add(id);
        if (known.size > GIVEN_KEPT) for (const oldest of known) if (known.delete(oldest)) break;
      });
      return tiles;
    },
    () => {
      for (const k of keys) note?.(tileId(k), 'unavailable');
      return keys.map(() => ({ kind: 'failed' }) as const);
    },
  );
}

/** A tile source over the elevation store for one purpose: for a terrain of the main thread. */
export function storeSource(ctx: AppContext, purpose: Purpose): RawTileSource {
  return { get: (keys) => askStore(ctx.elevation, keys, purpose) };
}

// --- the pool ------------------------------------------------------------------------------------

interface Job {
  readonly id: number;
  readonly seq: number;
  readonly job: JobName;
  readonly input: Jobs[JobName]['in'];
  readonly purpose: Purpose;
  readonly priority: number;
  readonly signal: AbortSignal | undefined;
  readonly onReport: ((report: JobReport) => void) | undefined;
  readonly elapsed: () => number;
  readonly resolve: (output: Jobs[JobName]['out']) => void;
  readonly reject: (reason: unknown) => void;
  /** The caller has had its answer (an abort answers at once). */
  settled: boolean;
  readonly sources: Map<string, 'network' | 'memory' | 'unavailable'>;
  /** The answers of the job's needs, posted in the order of the needs. */
  answers: Promise<void>;
  /** Needs that wait for their tiles. */
  waiting: number;
  unlisten: () => void;
}

interface Slot {
  readonly index: number;
  readonly worker: PlatformWorker;
  job: Job | null;
  /** The busy token while the worker works. */
  busyEnd: (() => void) | null;
  dead: boolean;
}

export function createComputeClient(
  ctx: AppContext,
  opts: {
    /** The decoder's module; by default the website's own (`webpModule`). For tests. */
    wasm?: () => Promise<WebAssembly.Module>;
  } = {},
): ComputeClient {
  const platform = ctx.platform;
  const stats = ctx.stats;
  const size = poolSize(platform.workers.cores);
  const slots: (Slot | null)[] = Array.from({ length: size }, () => null);
  const queue: Job[] = [];
  let nextId = 1;
  let nextSeq = 0;

  const loadModule = (): Promise<WebAssembly.Module> => (opts.wasm ? opts.wasm() : webpModule(platform));

  const setBusy = (slot: Slot, on: boolean): void => {
    if (on && slot.busyEnd === null && !slot.dead && slot.job !== null) {
      slot.busyEnd = platform.busy.begin(`compute ${slot.job.job}`);
    } else if (!on && slot.busyEnd !== null) {
      slot.busyEnd();
      slot.busyEnd = null;
    }
  };

  const post = (slot: Slot, message: ToWorker, transfer?: Transferable[]): void => {
    if (!slot.dead) slot.worker.post(message, transfer);
  };

  const settle = (job: Job, outcome: { output: Jobs[JobName]['out'] } | { error: unknown }): void => {
    job.unlisten();
    if (job.settled) return;
    job.settled = true;
    if ('output' in outcome) job.resolve(outcome.output);
    else job.reject(outcome.error);
  };

  const report = (job: Job, done: Extract<FromWorker, { type: 'done' }>): void => {
    const counts: TileCounts = { network: 0, storage: 0, memory: 0, unavailable: 0 };
    for (const id of new Set(done.tilesRead)) counts[job.sources.get(id) ?? 'memory']++;
    const r: JobReport = {
      job: job.job,
      purpose: job.purpose,
      totalMs: job.elapsed(),
      workMs: done.workMs,
      tilesRead: done.tilesRead,
      counts,
    };
    if (job.onReport) {
      job.onReport(r);
      return;
    }
    if (job.job === 'horizon' && job.purpose === 'horizon') {
      stats.setLine(
        'timings',
        'Horizon',
        `${durationText(r.totalMs)} (tiles ${durationText(Math.max(0, r.totalMs - r.workMs))})`,
      );
      stats.countTiles('horizon', counts);
    } else if (job.job === 'overlayStep' && job.purpose === 'overlay') {
      stats.countTiles('overlay', counts);
    }
  };

  /** The job on the slot has ended; the slot takes the next. */
  const free = (slot: Slot): void => {
    setBusy(slot, false);
    slot.job = null;
    pump();
  };

  const onMessage = (slot: Slot, raw: unknown): void => {
    const message = raw as FromWorker;
    const job = slot.job;
    if (slot.dead || job === null || typeof message !== 'object' || message === null || message.id !== job.id) return;
    switch (message.type) {
      case 'need': {
        job.waiting++;
        setBusy(slot, false);
        const keys = message.keys;
        const tiles = askStore(ctx.elevation, keys, job.purpose, (id, source) => {
          if (!job.sources.has(id) || source === 'unavailable') job.sources.set(id, source);
        });
        job.answers = job.answers
          .then(() => tiles)
          .then((answer) => {
            // a job that has ended, or was cancelled, reads no more tiles
            if (slot.job !== job || slot.dead || job.settled) return;
            job.waiting--;
            if (job.waiting === 0) setBusy(slot, true);
            const buffers = new Set<ArrayBufferLike>();
            for (const t of answer) if (t.kind === 'bytes') buffers.add(t.bytes.buffer);
            post(slot, { type: 'tiles', id: job.id, tiles: answer }, [...buffers] as Transferable[]);
          });
        return;
      }
      case 'done':
        if (!job.settled) report(job, message);
        settle(job, { output: message.output });
        free(slot);
        return;
      case 'failed':
        settle(job, { error: new Error(`the job ${job.job} failed: ${message.message}`) });
        free(slot);
        return;
    }
  };

  const retire = (slot: Slot, why: string): void => {
    if (slot.dead) return;
    setBusy(slot, false);
    slot.dead = true;
    slot.worker.terminate();
    if (slots[slot.index] === slot) slots[slot.index] = null;
    const job = slot.job;
    slot.job = null;
    if (job !== null) settle(job, { error: new Error(`the job ${job.job} failed: ${why}`) });
    pump();
  };

  const spawn = (index: number): Slot => {
    const worker = platform.workers.spawn();
    const slot: Slot = { index, worker, job: null, busyEnd: null, dead: false };
    worker.onMessage((m) => onMessage(slot, m));
    worker.onError?.((why) => retire(slot, why));
    slots[index] = slot;
    loadModule().then(
      (wasm) => post(slot, { type: 'init', wasm }),
      (error: unknown) => {
        const why = `the decoder could not be loaded: ${error instanceof Error ? error.message : String(error)}`;
        // Without a decoder no job can run: those that wait fail too; a later job tries again.
        for (const job of queue.splice(0)) settle(job, { error: new Error(`the job ${job.job} failed: ${why}`) });
        retire(slot, why);
      },
    );
    return slot;
  };

  /** Gives waiting jobs to free workers, starting workers while the pool has room. */
  const pump = (): void => {
    while (queue.length > 0) {
      let slot = slots.find((s) => s !== null && s.job === null && !s.dead) ?? null;
      if (slot === null) {
        const free = slots.indexOf(null);
        if (free < 0) return;
        try {
          slot = spawn(free);
        } catch (error) {
          // No worker can be started: no job can run now; a later job tries again.
          const why = error instanceof Error ? error.message : String(error);
          for (const job of queue.splice(0)) settle(job, { error: new Error(`the job ${job.job} failed: ${why}`) });
          return;
        }
      }
      const job = queue.shift() as Job;
      slot.job = job;
      setBusy(slot, true);
      post(slot, { type: 'run', id: job.id, job: job.job, input: job.input });
    }
  };

  const abort = (job: Job): void => {
    const reason = job.signal?.reason ?? new Error('the job was cancelled');
    const at = queue.indexOf(job);
    if (at >= 0) {
      queue.splice(at, 1);
      settle(job, { error: reason });
      return;
    }
    const slot = slots.find((s) => s !== null && s.job === job);
    settle(job, { error: reason });
    if (slot) {
      // The cancel feeds the worker: it works until it has ended the job (D5.1).
      job.waiting = 0;
      setBusy(slot, true);
      post(slot, { type: 'cancel', id: job.id });
    }
  };

  const renewWorkers = (): void => {
    for (const slot of slots) if (slot !== null) post(slot, { type: 'renew' });
  };

  // NETW-8: on the network's return failed tiles may be asked for again (the store forgets its own).
  let returned = ctx.connectivity.returned.peek();
  ctx.connectivity.returned.subscribe((n) => {
    if (n === returned) return;
    returned = n;
    renewWorkers();
  });

  return {
    run(name, input, o) {
      return new Promise((resolve, reject) => {
        const signal = o.signal;
        if (signal?.aborted) {
          reject(signal.reason);
          return;
        }
        const job: Job = {
          id: nextId++,
          seq: nextSeq++,
          job: name,
          input,
          purpose: o.purpose,
          priority: o.priority ?? 0,
          signal,
          onReport: o.onReport,
          elapsed: platform.clock.stopwatch(),
          resolve: resolve as (output: Jobs[JobName]['out']) => void,
          reject,
          settled: false,
          sources: new Map(),
          answers: Promise.resolve(),
          waiting: 0,
          unlisten: () => {},
        };
        if (signal) {
          const onAbort = (): void => abort(job);
          signal.addEventListener('abort', onAbort, { once: true });
          job.unlisten = () => signal.removeEventListener('abort', onAbort);
        }
        let at = queue.length;
        while (at > 0 && (queue[at - 1] as Job).priority < job.priority) at--;
        queue.splice(at, 0, job);
        pump();
      });
    },
    renew(): void {
      ctx.elevation.renew();
      renewWorkers();
    },
    freeWorkers(): number {
      let n = 0;
      for (const slot of slots) if (slot === null || (slot.job === null && !slot.dead)) n++;
      return Math.max(0, n - queue.length);
    },
  };
}
