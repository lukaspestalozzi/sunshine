// The worker of the elevation tile service (WEB-8): one TileService over Mapterhorn for the page,
// serving every MessagePort it is given ({ type: 'port', port }).

import { MapterhornSource } from '../platform/mapterhorn';
import type { TileReplyMessage, TileRequestMessage } from './tile-client';
import { TileService } from './tile-service';

export type TileWorkerMessage = { type: 'port'; port: MessagePort };
/** Posted to the page when the request limits start or stop holding requests back (WEB-22). */
export type TileWorkerEvent = { type: 'slowed'; slowed: boolean };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const source = new MapterhornSource(undefined, undefined, undefined, (slowed) =>
  scope.postMessage({ type: 'slowed', slowed } satisfies TileWorkerEvent),
);
const service = new TileService(source);

function serve(port: MessagePort): void {
  port.onmessage = async (e: MessageEvent<TileRequestMessage>) => {
    const m = e.data;
    if (m.type === 'stats') {
      const s = service.stats();
      port.postMessage({ type: 'stats', id: m.id, held: s.held, max: s.max } satisfies TileReplyMessage);
      return;
    }
    const answers = await Promise.all(m.keys.map((k) => service.get(k)));
    // Copies of the heights: the service keeps its own (structured clone, no transfer).
    port.postMessage({ type: 'tiles', id: m.id, answers } satisfies TileReplyMessage);
  };
  port.start();
}

scope.onmessage = (e: MessageEvent<TileWorkerMessage>) => {
  if (e.data.type === 'port') serve(e.data.port);
};
