// The worker of the elevation tile service (WEB-8): one TileService for the page, serving every
// MessagePort it is given ({ type: 'port', port }). It decodes the tiles (WEB-7, ELEV-2); their
// requests to Mapterhorn are made by the page (elevation.ts), which it asks with `fetch` and tells
// with `cancel` when no user needs a tile any more (WEB-22).

import type { TileBytes, TileFetch, TileSource } from '../platform/mapterhorn';
import { decodeImage } from '../platform/webp';
import type { TileReplyMessage, TileRequestMessage } from './tile-client';
import { TileService } from './tile-service';

/** Messages from the page. */
export type TileWorkerMessage = { type: 'port'; port: MessagePort } | { type: 'fetched'; id: number; answer: TileBytes };
/** Messages to the page: a tile to request, or a request no longer needed. */
export type TileWorkerEvent = { type: 'fetch'; id: number; key: string } | { type: 'cancel'; id: number };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let next = 1;
const pending = new Map<number, (answer: TileBytes) => void>();

/** The page's requests to Mapterhorn, decoded here. */
class PageSource implements TileSource {
  async fetch(key: string, signal?: AbortSignal): Promise<TileFetch> {
    const id = next++;
    const answer = await new Promise<TileBytes>((resolve) => {
      pending.set(id, resolve);
      scope.postMessage({ type: 'fetch', id, key } satisfies TileWorkerEvent);
      const cancel = () => {
        if (pending.has(id)) scope.postMessage({ type: 'cancel', id } satisfies TileWorkerEvent);
      };
      signal?.addEventListener('abort', cancel, { once: true });
    });
    if (answer.status !== 'ok') return answer;
    const img = await decodeImage(answer.body);
    if (!img) return { status: 'failed', reason: 'undecodable' };
    return { status: 'ok', rgba: img.rgba, width: img.width, height: img.height };
  }
}

// Room for two horizons and an overlay's tiles, so that nearby locations do not fetch again (NET-4, WEB-22).
const service = new TileService(new PageSource(), { maxTiles: 128 });

function serve(port: MessagePort): void {
  const open = new Map<number, AbortController>();
  port.onmessage = async (e: MessageEvent<TileRequestMessage>) => {
    const m = e.data;
    if (m.type === 'stats') {
      const s = service.stats();
      port.postMessage({ type: 'stats', id: m.id, held: s.held, max: s.max } satisfies TileReplyMessage);
      return;
    }
    if (m.type === 'cancel') {
      open.get(m.id)?.abort();
      return;
    }
    const ctrl = new AbortController();
    open.set(m.id, ctrl);
    const answers = await Promise.all(m.keys.map((k) => service.get(k, ctrl.signal)));
    open.delete(m.id);
    // Copies of the heights: the service keeps its own (structured clone, no transfer).
    if (!ctrl.signal.aborted) port.postMessage({ type: 'tiles', id: m.id, answers } satisfies TileReplyMessage);
  };
  port.start();
}

scope.onmessage = (e: MessageEvent<TileWorkerMessage>) => {
  const m = e.data;
  if (m.type === 'port') serve(m.port);
  else {
    const resolve = pending.get(m.id);
    pending.delete(m.id);
    resolve?.(m.answer);
  }
};
