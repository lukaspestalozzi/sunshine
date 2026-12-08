// The overlay workers (WEB-8, SHADE-12): a pool of compute workers, each with its own connection to
// the elevation tile service, and one raster worker that draws the images of steps.
//
// API:
//   const pool = new OverlayPool(elevation, cores)
//   pool.size                                           — compute workers (the device's logical processors, at most 8).
//   pool.computeStep(view, cellPt, sun, workers, horizon, signal): Promise<StepResult>
//                                                       — one instant's grid, its lines split over the given workers.
//   pool.agree(points, horizon, worker, signal)          — point states for the agreement check (DEBUG-7).
//   pool.raster(view, layers, repeat?)                    — the RGBA image of a step and the drawing's duration;
//                                                       the compute workers wait while it is drawn.
// A computation rejects with an AbortError when its signal aborts; the workers stop at their next
// chunk of lines.

import { gridGeometry, packedLength, setCode, type Grid, type OverlayView } from '../../core/overlay-grid';
import type { OverlaySun } from '../../core/overlay-sweep';
import type { HorizonProfile } from '../../core/horizon';
import type { SunshineState } from '../../core/sunshine';
import type { Elevation } from '../elevation';
import type { TileRead } from '../tile-service';
import type { RasterLayerMessage, WorkerReply, WorkerRequest } from './protocol';

export interface StepResult {
  grid: Grid;
  reads: TileRead[];
  /** The longest part's duration in its worker, ms (real time). */
  ms: number;
  samples: number;
  /** Tiles held by the workers after the step (the largest of the parts). */
  held: number;
}

/** The longest a drawing waits for the compute workers to pause (a job between two pauses), ms. */
const MAX_PAUSE_WAIT_MS = 20;

function abortError(): Error {
  return Object.assign(new Error('aborted'), { name: 'AbortError' });
}

export class OverlayPool {
  readonly size: number;
  private readonly workers: Worker[] = [];
  private readonly rasterWorker: Worker;
  private next = 1;
  private readonly pending = new Map<number, { resolve: (r: WorkerReply) => void; reject: (e: unknown) => void }>();
  /** Jobs sent and not answered yet, by tag, and whether each only waits for a server. */
  private readonly active = new Map<number, { tag: string; waiting: boolean }>();

  constructor(elevation: Elevation, cores: number) {
    this.size = Math.max(1, Math.min(8, Math.floor(cores) || 1));
    const onmessage = (e: MessageEvent<WorkerReply>) => this.reply(e.data);
    for (let i = 0; i < this.size; i++) {
      const w = new Worker(new URL('./overlay-worker.ts', import.meta.url), { type: 'module', name: `overlay-${i}` });
      w.onmessage = onmessage;
      const port = elevation.connect();
      w.postMessage({ type: 'init', port } satisfies WorkerRequest, [port]);
      this.workers.push(w);
    }
    this.rasterWorker = new Worker(new URL('./overlay-worker.ts', import.meta.url), { type: 'module', name: 'overlay-raster' });
    this.rasterWorker.onmessage = onmessage;
  }

  private reply(m: WorkerReply): void {
    if (m.type === 'paused') {
      this.pausedWaiters.get(m.seq)?.();
      return;
    }
    if (m.type === 'phase') {
      const a = this.active.get(m.id);
      if (a) a.waiting = m.waiting;
      return;
    }
    this.active.delete(m.id);
    const p = this.pending.get(m.id);
    if (!p) return;
    this.pending.delete(m.id);
    if (m.type === 'error') p.reject(m.aborted ? abortError() : new Error(m.message));
    else p.resolve(m);
  }

  /**
   * Whether a job of this tag is computing: sent, not answered, and not only waiting for a server.
   * A job that waits for tiles waits for a server only while a request to it is open (`serverBusy`);
   * otherwise its tiles are being decoded or handed over, and it counts as computing.
   */
  busy(tag: string, serverBusy = true): boolean {
    for (const a of this.active.values()) if (a.tag === tag && (!a.waiting || !serverBusy)) return true;
    return false;
  }

  private call(w: Worker, msg: WorkerRequest, signal?: AbortSignal, transfer: Transferable[] = [], tag = ''): Promise<WorkerReply> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(abortError());
        return;
      }
      const id = (msg as { id: number }).id;
      this.pending.set(id, { resolve, reject });
      this.active.set(id, { tag, waiting: false });
      signal?.addEventListener(
        'abort',
        () => {
          if (!this.pending.has(id)) return;
          w.postMessage({ type: 'cancel', id } satisfies WorkerRequest);
        },
        { once: true },
      );
      w.postMessage(msg, transfer);
    });
  }

  /** The grid of one instant (SHADE-1 to SHADE-5), its lines split over `workers` (indices) by cell count. */
  async computeStep(
    view: OverlayView,
    cellPt: number,
    sun: OverlaySun,
    workers: number[],
    horizon: HorizonProfile | null,
    signal?: AbortSignal,
    tag = 'step',
  ): Promise<StepResult> {
    const g = gridGeometry(view, cellPt, sun.azimuth);
    const parts = Math.max(1, Math.min(workers.length, g.nLines));
    const bounds: number[] = [0];
    for (let p = 1; p < parts; p++) {
      const target = (g.total * p) / parts;
      let li = bounds[p - 1];
      while (li < g.nLines && g.offset[li] < target) li++;
      bounds.push(li);
    }
    bounds.push(g.nLines);
    const calls: Promise<WorkerReply>[] = [];
    for (let p = 0; p < parts; p++) {
      if (bounds[p + 1] <= bounds[p] && parts > 1) continue;
      const id = this.next++;
      calls.push(
        this.call(this.workers[workers[p] % this.size], { type: 'step', id, view, cellPt, sun, l0: bounds[p], l1: bounds[p + 1], horizon }, signal, [], tag),
      );
    }
    const replies = await Promise.all(calls);
    const codes = new Uint8Array(packedLength(g.total));
    const reads: TileRead[] = [];
    let ms = 0;
    let samples = 0;
    let night = true;
    let hasUnknown = false;
    let held = 0;
    for (const r of replies) {
      if (r.type !== 'step') continue;
      const first = r.l0 < g.nLines ? g.offset[r.l0] : g.total;
      for (let i = 0; i < r.codes.length; i++) {
        const c = r.codes[i];
        if (c) setCode(codes, first + i, c);
        if (c >= 2) hasUnknown = true;
      }
      reads.push(...r.reads);
      ms = Math.max(ms, r.ms);
      samples += r.samples;
      night &&= r.night;
      held = Math.max(held, r.held);
    }
    return { grid: { geometry: g, codes, sun, night, hasUnknown }, reads, ms, samples, held };
  }

  /** The point states of the agreement check (DEBUG-7); null where the profile cannot be computed. */
  async agree(
    points: { lat: number; lon: number; sun: OverlaySun }[],
    horizon: HorizonProfile | null,
    worker: number,
    signal?: AbortSignal,
  ): Promise<{ states: (SunshineState | null)[]; reads: TileRead[] }> {
    const r = await this.call(this.workers[worker % this.size], { type: 'agree', id: this.next++, points, horizon }, signal, [], 'agree');
    return r.type === 'agree' ? { states: r.states, reads: r.reads } : { states: [], reads: [] };
  }

  /**
   * The image of a step (core/overlay-raster.ts), drawn in the raster worker. Meanwhile the compute
   * workers wait at their next chunk of lines: the image the user waits for goes first (PERF-8).
   */
  async raster(view: OverlayView, layers: RasterLayerMessage[], repeat = 1): Promise<{ rgba: Uint8ClampedArray; width: number; height: number; ms: number }> {
    const seq = this.drawing(true);
    try {
      // The drawing starts once the compute workers have paused, so that it has the processor.
      await this.allPaused(seq);
      const r = await this.call(this.rasterWorker, { type: 'raster', id: this.next++, view, layers, repeat }, undefined, [], 'raster');
      if (r.type !== 'raster') throw new Error('no image');
      return r;
    } finally {
      this.drawing(false);
    }
  }

  private drawSeq = 0;
  private readonly pausedWaiters = new Map<number, () => void>();

  /** Tells the compute workers that a drawing starts (`on`, returns its seq) or ends. */
  private drawing(on: boolean): number {
    const seq = on ? ++this.drawSeq : 0;
    for (const w of this.workers) w.postMessage((on ? { type: 'drawing', on, seq } : { type: 'drawing', on }) satisfies WorkerRequest);
    return seq;
  }

  /** Resolves once every compute worker has answered drawing start `seq`, or after MAX_PAUSE_WAIT_MS. */
  private allPaused(seq: number): Promise<void> {
    return new Promise((resolve) => {
      let left = this.size;
      const done = () => {
        clearTimeout(timer);
        this.pausedWaiters.delete(seq);
        resolve();
      };
      const timer = setTimeout(done, MAX_PAUSE_WAIT_MS);
      this.pausedWaiters.set(seq, () => {
        if (--left === 0) done();
      });
    });
  }

  /** PERF-11's lookup, timed in the raster worker. */
  async findDayMs(dayStart: number, dayEnd: number, times: number[]): Promise<number> {
    const r = await this.call(this.rasterWorker, { type: 'find-day', id: this.next++, dayStart, dayEnd, times }, undefined, [], 'raster');
    return r.type === 'find-day' ? r.ms : NaN;
  }

  terminate(): void {
    for (const w of this.workers) w.terminate();
    this.rasterWorker.terminate();
  }
}
