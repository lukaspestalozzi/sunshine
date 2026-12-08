// The page's elevation tile service (WEB-8, ELEV-1 to ELEV-4, NET-4 to NET-11, WEB-22): the tile
// worker (tile-worker.ts) decodes and keeps the tiles and serves every user over its own
// connection; its requests to Mapterhorn are made here, on the page's main thread, so that the
// request limits, the pauses and the time limits run on the page's clock and the page knows which
// requests wait or are in progress.
//
// API:
//   const elevation = new Elevation();
//   elevation.client: TileClient        — the main thread's own client (altitude, ELEV-7).
//   elevation.connect(): MessagePort    — a new connection, to transfer to another worker.
//   elevation.stats(): Promise<{ held, max }>  — DEBUG-5 `Memory`.
//   elevation.requests: number          — requests to Mapterhorn waiting or in progress.
//   elevation.held: boolean             — a window of WEB-22 holds a request back now.
//   elevation.moveStarted(), elevation.networkReturned()  — failed tiles may be requested again (NET-10).
//   elevation.onSlowedChange            — set to follow WEB-22's slowed state (MAP-12's notice).

import { MapterhornSource, type TileBytes } from '../platform/mapterhorn';
import { PortProvider, TileClient } from './tile-client';
import type { TileWorkerEvent, TileWorkerMessage } from './tile-worker';

export class Elevation {
  readonly worker: Worker;
  readonly client: TileClient;
  private readonly provider: PortProvider;
  private readonly source: MapterhornSource;
  /** The requests of the worker not answered yet, by id: aborting one drops it while it waits. */
  private readonly open = new Map<number, AbortController>();
  /**
   * Tiles whose last request failed (NET-9). They are not requested again until the map moves or
   * the network returns (NET-10, ELEV-11): every computation until then takes them as unavailable,
   * so the frames of one move, and the altitude and the horizon of one location, ask at most once.
   */
  private readonly failed = new Set<string>();
  onSlowedChange: ((slowed: boolean) => void) | null = null;

  constructor() {
    this.source = new MapterhornSource(undefined, undefined, (slowed) => this.onSlowedChange?.(slowed));
    this.worker = new Worker(new URL('./tile-worker.ts', import.meta.url), { type: 'module', name: 'elevation-tiles' });
    this.worker.onmessage = (e: MessageEvent<TileWorkerEvent>) => {
      const m = e.data;
      if (m.type === 'fetch') void this.fetch(m.id, m.key);
      else this.open.get(m.id)?.abort();
    };
    this.provider = new PortProvider(this.connect());
    this.client = new TileClient(this.provider, { maxTiles: 8 });
  }

  /** Requests to Mapterhorn waiting or in progress. */
  get requests(): number {
    return this.open.size;
  }

  /** Whether a window of WEB-22 holds an elevation request back now: it waits for the clock. */
  get held(): boolean {
    return this.source.limiter.held;
  }

  /** The map starts a move to another location (NET-10): failed tiles may be requested again. */
  moveStarted(): void {
    this.failed.clear();
  }

  /** The network returned (NET-10, ELEV-11): failed tiles may be requested again. */
  networkReturned(): void {
    this.failed.clear();
  }

  private async fetch(id: number, key: string): Promise<void> {
    let answer: TileBytes;
    if (this.failed.has(key)) answer = { status: 'failed', reason: 'failed before (NET-10)' };
    else {
      const ctrl = new AbortController();
      this.open.set(id, ctrl);
      try {
        answer = await this.source.fetch(key, ctrl.signal);
      } finally {
        this.open.delete(id);
      }
      if (answer.status === 'failed') this.failed.add(key);
    }
    this.worker.postMessage({ type: 'fetched', id, answer } satisfies TileWorkerMessage);
  }

  connect(): MessagePort {
    const ch = new MessageChannel();
    this.worker.postMessage({ type: 'port', port: ch.port2 } satisfies TileWorkerMessage, [ch.port2]);
    return ch.port1;
  }

  stats(): Promise<{ held: number; max: number }> {
    return this.provider.stats();
  }
}
