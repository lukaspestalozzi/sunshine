// Temporary adapter (UI implementer, see docs/generation/web-ui-needs.md): the page's elevation tile
// service like engine/elevation.ts, but its requests to Mapterhorn run on the page's main thread
// (limits of NET-5 and WEB-22, pauses of NET-11, time limits of NET-6 on the page clock, SEAMS.md 2),
// and the page counts the requests in progress (the tests' `activity()`: waiting for a server is
// not computing).

import { PortProvider, TileClient } from '../engine/tile-client';
import { ELEVATION_TIMEOUTS } from '../platform/http';
import { MapterhornSource } from '../platform/mapterhorn';

// NET-6's example: a server that accepts the connection and sends nothing fails after 20 s. A page
// cannot tell the connection from the wait for the response headers, so both count as "no data"
// (20 s). (Reading of the UI implementer; see docs/generation/web-ui-needs.md.)
ELEVATION_TIMEOUTS.connectMs = 20_000;
import type { AdapterFromWorker, AdapterToWorker } from './tile-worker-adapter';

export class ElevationAdapter {
  readonly worker: Worker;
  readonly client: TileClient;
  private readonly provider: PortProvider;
  private readonly source: MapterhornSource;
  onSlowedChange: ((slowed: boolean) => void) | null = null;
  /** Requests to Mapterhorn waiting or in progress. */
  inFlight = 0;

  constructor() {
    // Raw bytes on the main thread; the worker decodes them.
    this.source = new MapterhornSource(
      undefined,
      undefined,
      async (bytes) => ({ rgba: bytes as unknown as Uint8ClampedArray, width: 0, height: 0 }),
      (slowed) => this.onSlowedChange?.(slowed),
    );
    this.worker = new Worker(new URL('./tile-worker-adapter.ts', import.meta.url), { type: 'module', name: 'elevation-tiles' });
    this.worker.onmessage = (e: MessageEvent<AdapterFromWorker>) => {
      if (e.data.type === 'fetch') void this.fetch(e.data.id, e.data.key);
    };
    this.provider = new PortProvider(this.connect());
    this.client = new TileClient(this.provider, { maxTiles: 8 });
  }

  /**
   * Tiles whose last request failed (NET-9). They are not requested again until the map moves or
   * the network returns (NET-10, ELEV-11): every computation until then takes them as unavailable,
   * so the frames of one move, and the altitude and the horizon of one location, ask at most once.
   */
  private readonly failed = new Set<string>();

  /** The map starts a move to another location (NET-10): failed tiles may be requested again. */
  moveStarted(): void {
    this.failed.clear();
  }

  /** The network returned (NET-10, ELEV-11): failed tiles may be requested again. */
  networkReturned(): void {
    this.failed.clear();
  }

  private heartbeat: ReturnType<typeof setTimeout> | null = null;

  /**
   * While WEB-22's windows hold requests back, a timer less than 1 s ahead stays pending, so that
   * the page's clock is seen to have work due until the window frees (it changes nothing itself;
   * the limiter starts the requests at their time). Requests that wait only for one in progress
   * (NET-5) or for a pause (NET-11) keep no timer: they wait for an answer, not for the clock.
   */
  private keepAlive(): void {
    if (this.heartbeat !== null) return;
    const tick = () => {
      this.heartbeat = null;
      if (this.source.limiter.heldByWindow) this.heartbeat = setTimeout(tick, 900);
    };
    this.heartbeat = setTimeout(tick, 900);
  }

  private async fetch(id: number, key: string): Promise<void> {
    if (this.failed.has(key)) {
      this.worker.postMessage({ type: 'fetched', id, status: 'failed', reason: 'failed before (NET-10)' } satisfies AdapterToWorker);
      return;
    }
    this.inFlight++;
    queueMicrotask(() => {
      if (this.source.limiter.heldByWindow) this.keepAlive();
    });
    let reply: AdapterToWorker;
    try {
      const r = await this.source.fetch(key);
      if (r.status === 'ok') {
        const body = r.rgba as unknown as Uint8Array;
        reply = { type: 'fetched', id, status: 'ok', body };
      } else if (r.status === 'not-published') reply = { type: 'fetched', id, status: 'not-published' };
      else {
        this.failed.add(key);
        reply = { type: 'fetched', id, status: 'failed', reason: r.reason };
      }
    } catch (e) {
      this.failed.add(key);
      reply = { type: 'fetched', id, status: 'failed', reason: String(e) };
    } finally {
      this.inFlight--;
    }
    this.worker.postMessage(reply);
  }

  connect(): MessagePort {
    const ch = new MessageChannel();
    this.worker.postMessage({ type: 'port', port: ch.port2 } satisfies AdapterToWorker, [ch.port2]);
    return ch.port1;
  }

  stats(): Promise<{ held: number; max: number }> {
    return this.provider.stats();
  }
}
