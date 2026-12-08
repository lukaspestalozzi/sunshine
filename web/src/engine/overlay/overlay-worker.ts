// An overlay worker (WEB-8): computes parts of `Sun & shade` grids (core/overlay-sweep.ts) with
// tiles from the elevation tile service, held in its own OverlayTerrain; the agreement check's
// point states (DEBUG-7, core/horizon.ts); and the images of steps (core/overlay-raster.ts). Jobs
// run one at a time in arrival order; a running job yields between chunks of lines so that a
// `cancel` can stop it (SHADE-11, SHADE-12).

import { computeProfile, GRID, GRID_STEP } from '../../core/horizon';
import { gridGeometry } from '../../core/overlay-grid';
import { rasterize, type RasterLayer } from '../../core/overlay-raster';
import { computeGridPart } from '../../core/overlay-sweep';
import { stateFor, type SunshineState } from '../../core/sunshine';
import { PortProvider } from '../tile-client';
import { OverlayTerrain } from './overlay-terrain';
import { Day, DayCache } from './days';
import type { WorkerReply, WorkerRequest } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
let terrain: OverlayTerrain | null = null;
const cancelled = new Set<number>();
/** The abort controller of the running job: a cancel also ends a load that waits for a server. */
let runningCtrl: { id: number; ctrl: AbortController } | null = null;
/** No tile answered for this long while a load waits: the job only waits for a server. */
const QUIET_MS = 400;
let current = -1;
let waiting = false;
let quietTimer: ReturnType<typeof setTimeout> | null = null;

function setWaiting(w: boolean): void {
  if (w === waiting) return;
  waiting = w;
  if (current >= 0) post({ type: 'phase', id: current, waiting: w });
}

/** Follows the terrain's loads: waiting once no tile has been answered for QUIET_MS. */
function onLoad(event: 'start' | 'tile' | 'end'): void {
  if (quietTimer) clearTimeout(quietTimer);
  quietTimer = null;
  if (event === 'end') {
    setWaiting(false);
    return;
  }
  setWaiting(false);
  quietTimer = setTimeout(() => setWaiting(true), QUIET_MS);
}
const queue: WorkerRequest[] = [];
let running = false;

class AbortError extends Error {
  constructor() {
    super('aborted');
    this.name = 'AbortError';
  }
}

/** Yields to the event loop (messages first), without a timer. */
function pause(): Promise<void> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(0);
  });
}

scope.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const m = e.data;
  if (m.type === 'init') {
    // An area at map zoom 12 reads 45–70 tiles; keep them between the steps of a day.
    terrain = new OverlayTerrain(new PortProvider(m.port), { maxTiles: 96 });
    terrain.onLoad = onLoad;
    return;
  }
  if (m.type === 'cancel') {
    cancelled.add(m.id);
    if (runningCtrl?.id === m.id) runningCtrl.ctrl.abort();
    return;
  }
  queue.push(m);
  if (!running) void drain();
};

async function drain(): Promise<void> {
  running = true;
  while (queue.length) {
    const job = queue.shift()!;
    if (job.type === 'init' || job.type === 'cancel') continue;
    if (cancelled.delete(job.id)) {
      post({ type: 'error', id: job.id, message: 'aborted', aborted: true });
      continue;
    }
    current = job.id;
    waiting = false;
    try {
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
  try {
    const g = gridGeometry(job.view, job.cellPt, job.sun.azimuth);
    const ctrl = new AbortController();
    runningCtrl = { id: job.id, ctrl };
    const part = await computeGridPart(t, g, job.sun, {
      signal: ctrl.signal,
      l0: job.l0,
      l1: job.l1,
      horizon: job.horizon,
      pause: async () => {
        await pause();
        if (cancelled.has(job.id)) throw new AbortError();
      },
    });
    const ms = performance.now() - t0;
    post(
      { type: 'step', id: job.id, l0: part.l0, l1: part.l1, codes: part.codes, night: part.night, reads, ms, samples: part.samples, held: t.held() },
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
  try {
    for (const p of job.points) {
      if (cancelled.has(job.id)) throw new AbortError();
      if (job.horizon) {
        states.push(stateFor(job.horizon, p.sun.azimuth, p.sun.upperEdge));
        continue;
      }
      const i0 = Math.floor(p.sun.azimuth / GRID_STEP) % GRID;
      const profile = await computeProfile(t, p.lat, p.lon, { indices: [i0, (i0 + 1) % GRID] });
      states.push(profile ? stateFor(profile, p.sun.azimuth, p.sun.upperEdge) : null);
      await pause();
    }
    post({ type: 'agree', id: job.id, states, reads });
  } finally {
    t.endComputation();
  }
}

function raster(job: Extract<WorkerRequest, { type: 'raster' }>): void {
  let best = Infinity;
  let out: ReturnType<typeof rasterize> | null = null;
  for (let i = 0; i < (job.repeat ?? 1); i++) {
    const t0 = performance.now();
    const layers: RasterLayer[] = job.layers.map((l) => ({
      geometry: gridGeometry(l.view, l.cellPt, l.azimuth),
      codes: l.codes,
      bounds: l.bounds,
    }));
    out = rasterize(job.view, layers);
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
