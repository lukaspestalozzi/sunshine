// The page's elevation tile service (main thread side): starts the tile worker once and hands out
// connections to it.
//
// API:
//   const elevation = new Elevation();
//   elevation.client: TileClient       — the main thread's own client (altitude, ELEV-7).
//   elevation.connect(): MessagePort   — a new connection, to transfer to another worker.
//   elevation.stats(): Promise<{ held, max }>  — DEBUG-5 `Memory`.
//   elevation.onSlowedChange           — set to follow WEB-22's slowed state (MAP-12's notice).

import { PortProvider, TileClient } from './tile-client';
import type { TileWorkerEvent, TileWorkerMessage } from './tile-worker';

export class Elevation {
  readonly worker: Worker;
  readonly client: TileClient;
  private readonly provider: PortProvider;
  onSlowedChange: ((slowed: boolean) => void) | null = null;

  constructor() {
    this.worker = new Worker(new URL('./tile-worker.ts', import.meta.url), { type: 'module', name: 'elevation-tiles' });
    this.worker.onmessage = (e: MessageEvent<TileWorkerEvent>) => {
      if (e.data.type === 'slowed') this.onSlowedChange?.(e.data.slowed);
    };
    this.provider = new PortProvider(this.connect());
    this.client = new TileClient(this.provider, { maxTiles: 8 });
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
