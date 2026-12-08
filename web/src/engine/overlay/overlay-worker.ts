// An overlay worker (WEB-8): computes parts of `Sun & shade` grids (core/overlay-sweep.ts) with
// tiles from the elevation tile service, held in its own TileClient; the agreement check's point
// states (DEBUG-7, core/horizon.ts); and the images of steps (core/overlay-raster.ts). Jobs run one
// at a time in arrival order; a running job yields between chunks of lines so that a `cancel` can
// stop it (SHADE-11, SHADE-12), also while it waits for tiles, which are then no longer needed. A
// job tells the page whenever it starts and stops waiting only for tiles (`phase`).

import { computeProfile, GRID, GRID_STEP } from '../../core/horizon';
import { gridGeometry } from '../../core/overlay-grid';
import { rasterize } from '../../core/overlay-raster';
import { computeGridPart } from '../../core/overlay-sweep';
import { stateFor, type SunshineState } from '../../core/sunshine';
import { PortProvider, TileClient } from '../tile-client';
import { Day, DayCache } from './days';
import type { WorkerReply, WorkerRequest } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
let terrain: TileClient | null = null;
const cancelled = new Set<number>();
/** The abort controller of the running job: a cancel also ends a load that waits for tiles. */
let runningCtrl: { id: number; ctrl: AbortController } | null = null;
let current = -1;
let waiting = false;

/** The running job waits only for tiles of the tile service (true) or computes (false). */
function setWaiting(w: boolean): void {
  if (w === waiting) return;
  waiting = w;
  if (w) paused();
  if (current >= 0) post({ type: 'phase', id: current, waiting: w });
}
const queue: WorkerRequest[] = [];
let running = false;

class AbortError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

/** Images of steps being drawn in the raster worker (`drawing` messages), and the jobs waiting for them. */
let drawing = 0;
let waitingForDrawing: (() => void)[] = [];
/** Drawing starts not answered yet with `paused`: the running job computes. */
let pausePending: number[] = [];

function paused(): void {
  for (const seq of pausePending) scope.postMessage({ type: 'paused', seq } satisfies WorkerReply);
  pausePending = [];
}

/** A computation yields to the worker's messages after computing this long (ms). */
const YIELD_MS = 2;
/** The longest a job waits for drawings, in case an end of one never arrives (ms). */
const MAX_DRAWING_WAIT_MS = 250;

function drawingsDone(): void {
  const w = waitingForDrawing;
  waitingForDrawing = [];
  for (const f of w) f();
}

/**
 * Yields to the event loop (messages first), without a timer; while an image of a step is being
 * drawn, waits until it is drawn, so that the drawing has the processor (PERF-8). A cancel of the
 * running job ends the wait.
 */
function pause(): Promise<void> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      if (drawing === 0 || cancelled.has(current)) {
        resolve();
        return;
      }
      paused();
      const timer = setTimeout(drawingsDone, MAX_DRAWING_WAIT_MS);
      waitingForDrawing.push(() => {
        clearTimeout(timer);
        resolve();
      });
    };
    ch.port2.postMessage(0);
  });
}

scope.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const m = e.data;
  if (m.type === 'init') {
    // An area at map zoom 12 reads 45–70 tiles; keep them between the steps of a day.
    terrain = new TileClient(new PortProvider(m.port), { maxTiles: 96 });
    terrain.onWait = setWaiting;
    return;
  }
  if (m.type === 'cancel') {
    cancelled.add(m.id);
    if (runningCtrl?.id === m.id) runningCtrl.ctrl.abort();
    if (m.id === current) drawingsDone();
    return;
  }
  if (m.type === 'drawing') {
    drawing = Math.max(0, drawing + (m.on ? 1 : -1));
    if (drawing === 0) {
      paused();
      drawingsDone();
    } else if (m.on && m.seq !== undefined) {
      // A job that computes answers at its next pause; one that waits for tiles or for a
      // drawing, or none, at once.
      pausePending.push(m.seq);
      if (current < 0 || waiting || waitingForDrawing.length > 0) paused();
    }
    return;
  }
  queue.push(m);
  if (!running) void drain();
};

async function drain(): Promise<void> {
  running = true;
  while (queue.length) {
    const job = queue.shift()!;
    if (job.type === 'init' || job.type === 'cancel' || job.type === 'drawing') continue;
    if (cancelled.delete(job.id)) {
      post({ type: 'error', id: job.id, message: 'aborted', aborted: true });
      continue;
    }
    current = job.id;
    waiting = false;
    try {
      // A job does not start while an image is being drawn (PERF-8).
      if (drawing > 0) await pause();
      if (job.type === 'step') await step(job);
      else if (job.type === 'agree') await agree(job);
      else if (job.type === 'find-day') findDay(job);
      else raster(job);
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      post({ type: 'error', id: job.id, message: String(err), aborted });
    }
    cancelled.delete(job.id);
    current = -1;
    paused();
  }
  running = false;
}

function post(m: WorkerReply, transfer: Transferable[] = []): void {
  scope.postMessage(m, transfer);
}

async function step(job: Extract<WorkerRequest, { type: 'step' }>): Promise<void> {
  const t = terrain!;
  const t0 = performance.now();
  const reads = t.beginComputation();
  let lastYield = t0;
  try {
    const g = gridGeometry(job.view, job.cellPt, job.sun.azimuth);
    const ctrl = new AbortController();
    runningCtrl = { id: job.id, ctrl };
    const part = await computeGridPart(t, g, job.sun, {
      signal: ctrl.signal,
      l0: job.l0,
      l1: job.l1,
      horizon: job.horizon,
      // A line at a time, yielding every YIELD_MS: a cancel or a drawing waits at most that long.
      chunk: 1,
      pause: async () => {
        // While an image is drawn, every pause waits for it; else one every YIELD_MS.
        if (drawing === 0 && performance.now() - lastYield < YIELD_MS) return;
        await pause();
        lastYield = performance.now();
        if (cancelled.has(job.id)) throw new AbortError();
      },
    });
    const ms = performance.now() - t0;
    post(
      { type: 'step', id: job.id, l0: part.l0, l1: part.l1, codes: part.codes, night: part.night, reads, ms, samples: part.samples, held: t.heldCount() },
      [part.codes.buffer],
    );
  } finally {
    runningCtrl = null;
    t.endComputation();
  }
}

async function agree(job: Extract<WorkerRequest, { type: 'agree' }>): Promise<void> {
  const t = terrain!;
  const reads = t.beginComputation();
  const states: (SunshineState | null)[] = [];
  const ctrl = new AbortController();
  runningCtrl = { id: job.id, ctrl };
  try {
    for (const p of job.points) {
      if (cancelled.has(job.id)) throw new AbortError();
      if (job.horizon) {
        states.push(stateFor(job.horizon, p.sun.azimuth, p.sun.upperEdge));
        continue;
      }
      const i0 = Math.floor(p.sun.azimuth / GRID_STEP) % GRID;
      const profile = await computeProfile(t, p.lat, p.lon, { indices: [i0, (i0 + 1) % GRID], signal: ctrl.signal });
      states.push(profile ? stateFor(profile, p.sun.azimuth, p.sun.upperEdge) : null);
      await pause();
    }
    post({ type: 'agree', id: job.id, states, reads });
  } finally {
    runningCtrl = null;
    t.endComputation();
  }
}

function raster(job: Extract<WorkerRequest, { type: 'raster' }>): void {
  let best = Infinity;
  let out: ReturnType<typeof rasterize> | null = null;
  for (let i = 0; i < (job.repeat ?? 1); i++) {
    const t0 = performance.now();
    out = rasterize(job.view, job.layers);
    best = Math.min(best, performance.now() - t0);
  }
  post({ type: 'raster', id: job.id, rgba: out!.rgba, width: out!.width, height: out!.height, ms: best }, [out!.rgba.buffer]);
}

/** PERF-11: the lookup of the day to show among 50 kept days, the fastest of many. */
function findDay(job: Extract<WorkerRequest, { type: 'find-day' }>): void {
  const cache = new DayCache(Number.MAX_SAFE_INTEGER);
  const keys: string[] = [];
  const cal = { start: job.dayStart, end: job.dayEnd };
  for (let i = 0; i < 50; i++) {
    const d = new Day({ lat: 46 + i * 0.01, lon: 7.9, zoom: 12, width: 400, height: 850 }, cal, 2, 5, job.times);
    cache.add(d);
    keys.push(d.key);
  }
  let best = Infinity;
  for (let r = 0; r < 20; r++) {
    const t0 = performance.now();
    const d = cache.get(keys[r % 50]);
    if (d) cache.touch(d);
    best = Math.min(best, performance.now() - t0);
  }
  post({ type: 'find-day', id: job.id, ms: best });
}
