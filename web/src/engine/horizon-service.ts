// The horizon of a location, computed off the main thread (WEB-8, HOR-1 to HOR-10, DEBUG-4,
// DEBUG-5).
//
// API:
//   const horizons = new HorizonService(elevation);
//   horizons.compute(lat, lon, signal?): Promise<HorizonResult>   — rejects with an AbortError when cancelled.
//   horizons.recent(lat, lon): HorizonResult | null                — one of the 4 most recently computed
//                                                                    complete profiles of that location
//                                                                    (HOR-10, PERF-6), rounded to 1e-5°.
// HorizonResult: { profile (null: ground height unknown, HOR-8), reads (tiles read, by source),
// totalMs, tilesMs, samples }. With the profile, core/sunshine.ts gives states, periods and the strip.

import type { HorizonProfile } from '../core/horizon';
import type { Elevation } from './elevation';
import type { HorizonWorkerReply, HorizonWorkerRequest } from './horizon-worker';
import type { TileRead } from './tile-service';

export interface HorizonResult {
  profile: HorizonProfile | null;
  reads: TileRead[];
  totalMs: number;
  tilesMs: number;
  samples: number;
}

const RECENT = 4;
const keyOf = (lat: number, lon: number) => `${Math.round(lat * 1e5)}/${Math.round(lon * 1e5)}`;

export class HorizonService {
  readonly worker: Worker;
  private next = 1;
  private readonly pending = new Map<number, { resolve: (r: HorizonResult) => void; reject: (e: unknown) => void; lat: number; lon: number }>();
  private readonly recentProfiles = new Map<string, HorizonResult>();

  constructor(elevation: Elevation) {
    this.worker = new Worker(new URL('./horizon-worker.ts', import.meta.url), { type: 'module', name: 'horizon' });
    const port = elevation.connect();
    this.worker.postMessage({ type: 'init', port } satisfies HorizonWorkerRequest, [port]);
    this.worker.onmessage = (e: MessageEvent<HorizonWorkerReply>) => this.reply(e.data);
  }

  private reply(m: HorizonWorkerReply): void {
    const p = this.pending.get(m.id);
    if (!p) return;
    this.pending.delete(m.id);
    if (m.type === 'error') {
      p.reject(Object.assign(new Error(m.message), { name: m.aborted ? 'AbortError' : 'Error' }));
      return;
    }
    const profile: HorizonProfile | null = m.profile && { lat: p.lat, lon: p.lon, ...m.profile };
    const r: HorizonResult = { profile, reads: m.reads, totalMs: m.totalMs, tilesMs: m.stats.loadMs, samples: m.stats.samples };
    if (profile && profile.complete.every((c) => c === 1)) {
      const k = keyOf(p.lat, p.lon);
      this.recentProfiles.delete(k);
      this.recentProfiles.set(k, r);
      while (this.recentProfiles.size > RECENT) this.recentProfiles.delete(this.recentProfiles.keys().next().value as string);
    }
    p.resolve(r);
  }

  recent(lat: number, lon: number): HorizonResult | null {
    const k = keyOf(lat, lon);
    const r = this.recentProfiles.get(k);
    if (!r) return null;
    this.recentProfiles.delete(k);
    this.recentProfiles.set(k, r);
    return r;
  }

  compute(lat: number, lon: number, signal?: AbortSignal): Promise<HorizonResult> {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        return;
      }
      this.pending.set(id, { resolve, reject, lat, lon });
      signal?.addEventListener('abort', () => this.worker.postMessage({ type: 'cancel', id } satisfies HorizonWorkerRequest), { once: true });
      this.worker.postMessage({ type: 'compute', id, lat, lon } satisfies HorizonWorkerRequest);
    });
  }
}
