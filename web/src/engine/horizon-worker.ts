// The horizon worker (WEB-8, HOR-1 to HOR-8): computes a location's horizon profile from tiles of
// the tile service, through its own TileClient.

import { computeProfile, type HorizonStats } from '../core/horizon';
import { PortProvider, TileClient } from './tile-client';
import type { TileRead } from './tile-service';

export type HorizonWorkerRequest =
  | { type: 'init'; port: MessagePort }
  | { type: 'compute'; id: number; lat: number; lon: number }
  | { type: 'cancel'; id: number };

export interface HorizonWorkerProfile {
  ground: number;
  eye: number;
  heightBound: number;
  angle: Float32Array;
  upper: Float32Array;
  complete: Uint8Array;
  skipped?: number[];
}

export type HorizonWorkerReply =
  | {
      type: 'result';
      id: number;
      profile: HorizonWorkerProfile | null;
      reads: TileRead[];
      stats: HorizonStats;
      totalMs: number;
    }
  | { type: 'error'; id: number; message: string; aborted: boolean };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let client: TileClient | null = null;
const running = new Map<number, AbortController>();
let queue: Promise<void> = Promise.resolve();

scope.onmessage = (e: MessageEvent<HorizonWorkerRequest>) => {
  const m = e.data;
  if (m.type === 'init') {
    // A horizon reads 18–53 tiles (PERF-18); keep about as many between computations.
    client = new TileClient(new PortProvider(m.port), { maxTiles: 56 });
    return;
  }
  if (m.type === 'cancel') {
    running.get(m.id)?.abort();
    return;
  }
  const ctrl = new AbortController();
  running.set(m.id, ctrl);
  // One computation at a time: the client's record belongs to the running one.
  queue = queue.then(() => compute(m.id, m.lat, m.lon, ctrl.signal));
};

async function compute(id: number, lat: number, lon: number, signal: AbortSignal): Promise<void> {
  const c = client!;
  const t0 = performance.now();
  const reads = c.beginComputation();
  const stats: HorizonStats = { samples: 0, loadMs: 0, loads: 0 };
  try {
    if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    const p = await computeProfile(c, lat, lon, { signal }, stats);
    const profile = p && {
      ground: p.ground,
      eye: p.eye,
      heightBound: p.heightBound,
      angle: p.angle,
      upper: p.upper,
      complete: p.complete,
      skipped: p.skipped,
    };
    const reply: HorizonWorkerReply = { type: 'result', id, profile, reads, stats, totalMs: performance.now() - t0 };
    scope.postMessage(reply, profile ? [profile.angle.buffer, profile.upper.buffer, profile.complete.buffer] : []);
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    scope.postMessage({ type: 'error', id, message: String(err), aborted } satisfies HorizonWorkerReply);
  } finally {
    c.endComputation();
    running.delete(id);
  }
}
