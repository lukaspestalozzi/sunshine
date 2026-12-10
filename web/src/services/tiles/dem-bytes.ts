/**
 * Elevation tile files for browsing (DOM-10, NET-4, NET-9, NET-10), behind the `DemTileSource` port
 * that the elevation code and the engine take:
 *
 * - NET-4: one request per tile at a time, whichever computations need it; the request is cancelled
 *   only when every one of them has given it up (a move on abandons the previous location's tiles,
 *   ELEV-8).
 * - DOM-10: the files and the 404s of this page load are held in memory (bounded), so that a tile is
 *   not requested again while it is held. Nothing is persisted (architecture D5).
 * - NET-9, NET-10: any answer but 200 and 404, a timeout and a network error make the tile
 *   unavailable; it is not requested again for the same need (purpose and epoch) until the need
 *   changes or the network returns.
 */
import type { DemTileKey, DemTileResult, DemTileSource } from '../../core/ports/dem-tile-source';
import type { NetworkService } from '../net/network';
import { FailureMemory } from '../net/retry';

/** DATA-4: Mapterhorn's tile address. */
export function demTileUrl(k: DemTileKey): string {
  return `https://tiles.mapterhorn.com/${k.z}/${k.x}/${k.y}.webp`;
}

/** The computations that need elevation tiles (NET-10 keeps a need per purpose). */
export type DemPurpose = 'altitude' | 'horizon' | 'overlay';

export interface DemBytes {
  /** The source for one need; `priority` orders its requests among the server's waiting ones. */
  source(purpose: DemPurpose, epoch: number, priority?: number): DemTileSource;
  /** The file or 404 of a tile held now (DOM-10), without a request. */
  held(tile: DemTileKey): DemTileResult | undefined;
  /** DOM-29: the network returned; every failed tile may be requested again. */
  networkReturned(): void;
}

export interface DemBytesDeps {
  readonly network: Pick<NetworkService, 'request'>;
  /** The most bytes of files held at once; the least recently used leave first. */
  readonly maxHeldBytes?: number;
}

/** About 150 zoom-12 to zoom-14 tiles of the Alps. */
const DEFAULT_MAX_HELD_BYTES = 48 * 1024 * 1024;

type Held = { readonly status: 200; readonly bytes: Uint8Array } | { readonly status: 404 };

interface Flight {
  readonly controller: AbortController;
  readonly result: Promise<DemTileResult | null>;
  /** The needs (`purpose#epoch`) of the consumers that wait for it, with how many of each. */
  readonly needs: Map<string, number>;
  consumers: number;
}

const keyOf = (k: DemTileKey): string => `${k.z}/${k.x}/${k.y}`;

export function createDemBytes(deps: DemBytesDeps): DemBytes {
  const maxHeld = deps.maxHeldBytes ?? DEFAULT_MAX_HELD_BYTES;
  const held = new Map<string, Held>();
  let heldBytes = 0;
  const failures = new FailureMemory();
  const flights = new Map<string, Flight>();

  function hold(key: string, value: Held): void {
    const previous = held.get(key);
    if (previous?.status === 200) heldBytes -= previous.bytes.byteLength;
    held.delete(key);
    held.set(key, value);
    if (value.status === 200) heldBytes += value.bytes.byteLength;
    for (const [k, v] of held) {
      if (heldBytes <= maxHeld || k === key) break;
      held.delete(k);
      if (v.status === 200) heldBytes -= v.bytes.byteLength;
    }
  }

  function heldResult(key: string): DemTileResult | undefined {
    const h = held.get(key);
    if (h === undefined) return undefined;
    // Recently used tiles stay longest.
    held.delete(key);
    held.set(key, h);
    return h;
  }

  function start(tile: DemTileKey, key: string, priority: number): Flight {
    const controller = new AbortController();
    const needs = new Map<string, number>();
    const result = deps.network
      .request({ url: demTileUrl(tile), priority, signal: controller.signal })
      .then((answer): DemTileResult | null => {
        if (answer.outcome === 'cancelled' || answer.outcome === 'dropped') return null;
        if (answer.outcome === 'answered' && answer.status === 200) {
          hold(key, { status: 200, bytes: answer.body });
          return { status: 200, bytes: answer.body };
        }
        if (answer.outcome === 'answered' && answer.status === 404) {
          hold(key, { status: 404 });
          return { status: 404 };
        }
        // NET-10: for every need that asked; another need may ask again.
        for (const need of needs.keys()) {
          const [purpose = '', epoch = '0'] = need.split('#');
          failures.record(key, purpose, Number(epoch));
        }
        const why = answer.outcome === 'failed' ? answer.reason : `HTTP ${answer.status}`;
        return { status: 'error', message: `elevation tile ${key}: ${why}` };
      })
      .finally(() => {
        if (flights.get(key) === flight) flights.delete(key);
      });
    const flight: Flight = { controller, result, needs, consumers: 0 };
    flights.set(key, flight);
    return flight;
  }

  function source(purpose: DemPurpose, epoch: number, priority = 0): DemTileSource {
    const need = `${purpose}#${epoch}`;
    return (tile, signal) => {
      if (signal?.aborted) return Promise.reject(signal.reason as Error);
      const key = keyOf(tile);
      const h = heldResult(key);
      if (h !== undefined) return Promise.resolve(h);
      if (failures.hasFailed(key, purpose, epoch)) {
        return Promise.resolve({ status: 'error', message: `elevation tile ${key}: failed for this need` });
      }
      const current = flights.get(key);
      const flight = current === undefined || current.controller.signal.aborted ? start(tile, key, priority) : current;
      flight.consumers++;
      flight.needs.set(need, (flight.needs.get(need) ?? 0) + 1);
      return new Promise<DemTileResult>((resolve, reject) => {
        let done = false;
        const leave = () => {
          if (done) return;
          done = true;
          flight.consumers--;
          const n = (flight.needs.get(need) ?? 1) - 1;
          if (n === 0) flight.needs.delete(need);
          else flight.needs.set(need, n);
          if (flight.consumers === 0) flight.controller.abort();
          reject(signal?.reason as Error);
        };
        signal?.addEventListener('abort', leave, { once: true });
        void flight.result.then((r) => {
          signal?.removeEventListener('abort', leave);
          if (done) return;
          done = true;
          // A flight that every earlier consumer gave up ends without a result; this one asks anew.
          if (r === null) source(purpose, epoch, priority)(tile, signal).then(resolve, reject);
          else resolve(r);
        });
      });
    };
  }

  return {
    source,
    held: (tile) => heldResult(keyOf(tile)),
    networkReturned: () => failures.clear(),
  };
}
