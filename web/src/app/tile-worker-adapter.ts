// Temporary adapter (UI implementer, see docs/generation/web-ui-needs.md): the elevation tile
// service's worker, whose requests are made by the page's main thread, so that the request limits,
// pauses and time limits run on the page's clock (SEAMS.md 2) and the page knows which requests are
// in progress. The worker keeps the decoding and the service of engine/tile-service.ts.

import type { TileReplyMessage, TileRequestMessage } from '../engine/tile-client';
import { TileService } from '../engine/tile-service';
import type { TileFetch, TileSource } from '../platform/mapterhorn';
import { decodeImage } from '../platform/webp';

export type AdapterToWorker =
  | { type: 'port'; port: MessagePort }
  | { type: 'fetched'; id: number; status: 'ok' | 'not-published' | 'failed'; body?: Uint8Array; reason?: string };
export type AdapterFromWorker = { type: 'fetch'; id: number; key: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let next = 1;
const pending = new Map<number, (m: Extract<AdapterToWorker, { type: 'fetched' }>) => void>();

class PageSource implements TileSource {
  fetch(key: string): Promise<TileFetch> {
    const id = next++;
    return new Promise<Extract<AdapterToWorker, { type: 'fetched' }>>((resolve) => {
      pending.set(id, resolve);
      scope.postMessage({ type: 'fetch', id, key } satisfies AdapterFromWorker);
    }).then(async (m) => {
      if (m.status === 'not-published') return { status: 'not-published' };
      if (m.status === 'failed' || !m.body) return { status: 'failed', reason: m.reason ?? 'failed' };
      const img = await decodeImage(m.body);
      if (!img) return { status: 'failed', reason: 'undecodable' };
      return { status: 'ok', rgba: img.rgba, width: img.width, height: img.height };
    });
  }
}

// Room for two horizons and an overlay's tiles, so that nearby locations do not fetch again (NET-4, WEB-22).
const service = new TileService(new PageSource(), { maxTiles: 128 });

function serve(port: MessagePort): void {
  port.onmessage = async (e: MessageEvent<TileRequestMessage>) => {
    const m = e.data;
    if (m.type === 'stats') {
      const s = service.stats();
      port.postMessage({ type: 'stats', id: m.id, held: s.held, max: s.max } satisfies TileReplyMessage);
      return;
    }
    const answers = await Promise.all(m.keys.map((k) => service.get(k)));
    port.postMessage({ type: 'tiles', id: m.id, answers } satisfies TileReplyMessage);
  };
  port.start();
}

scope.onmessage = (e: MessageEvent<AdapterToWorker>) => {
  const m = e.data;
  if (m.type === 'port') serve(m.port);
  else if (m.type === 'fetched') {
    const r = pending.get(m.id);
    pending.delete(m.id);
    r?.(m);
  }
};
