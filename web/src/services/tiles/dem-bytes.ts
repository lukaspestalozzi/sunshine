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
 *   changes or the network returns. A held file that proves undecodable (ELEV-2) is a failed tile
 *   too: it is dropped and requested again at its next need (`undecodable`).
 * - The files and 404s held are bounded in bytes and in number, the 404 records' failure memory in
 *   needs and in number (review B24).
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

/**
 * Told of each answer a need's source gives: `heldMark` is the mark (see `mark()`) of the held file
 * or 404 that answered it, null when a request or the failure memory answered.
 */
export type DemAnswerObserver = (key: string, answer: DemTileResult, heldMark: number | null) => void;

export interface DemBytes {
  /** The source for one need; `priority` orders its requests among the server's waiting ones. */
  source(purpose: DemPurpose, epoch: number, priority?: number, observe?: DemAnswerObserver): DemTileSource;
  /** The file or 404 of a tile held now (DOM-10), without a request. */
  held(tile: DemTileKey): DemTileResult | undefined;
  /** DOM-29: the network returned; every failed tile may be requested again. */
  networkReturned(): void;
  /** Rises with every file or 404 held from now on: what is held with a mark ≤ it was held before. */
  mark(): number;
  /**
   * ELEV-2, NET-9: the file of `tile` that a need got could not be decoded. The file is no longer
   * held, and the tile is not requested again for that need (NET-10); its next need asks anew.
   * Optional for sources that hold no files (the tests' fakes).
   */
  undecodable?(tile: DemTileKey, purpose: DemPurpose, epoch: number): void;
}

export interface DemBytesDeps {
  readonly network: Pick<NetworkService, 'request'>;
  /** The most bytes of files held at once; the least recently used leave first. */
  readonly maxHeldBytes?: number;
  /** The most files and 404s held at once (a 404 takes no bytes); the least recently used leave first. */
  readonly maxHeldEntries?: number;
  /** The bytes of the files held now, after every change (the debug box's `Memory`, DEBUG-5). */
  readonly onHeldBytes?: (bytes: number) => void;
}

/** About 150 zoom-12 to zoom-14 tiles of the Alps. */
const DEFAULT_MAX_HELD_BYTES = 48 * 1024 * 1024;
/** 404 records of a long page load: a few hundred kB of keys at most. */
const DEFAULT_MAX_HELD_ENTRIES = 4096;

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
  const maxEntries = deps.maxHeldEntries ?? DEFAULT_MAX_HELD_ENTRIES;
  const held = new Map<string, Held>();
  const marks = new Map<string, number>();
  let lastMark = 0;
  let heldBytes = 0;
  const failures = new FailureMemory();
  const flights = new Map<string, Flight>();

  function hold(key: string, value: Held): void {
    const previous = held.get(key);
    if (previous?.status === 200) heldBytes -= previous.bytes.byteLength;
    held.delete(key);
    held.set(key, value);
    marks.set(key, ++lastMark);
    if (value.status === 200) heldBytes += value.bytes.byteLength;
    for (const k of held.keys()) {
      if ((heldBytes <= maxHeld && held.size <= maxEntries) || k === key) break;
      unhold(k);
    }
    deps.onHeldBytes?.(heldBytes);
  }

  function unhold(key: string): void {
    const h = held.get(key);
    if (h === undefined) return;
    held.delete(key);
    marks.delete(key);
    if (h.status === 200) heldBytes -= h.bytes.byteLength;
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

  function source(purpose: DemPurpose, epoch: number, priority = 0, observe?: DemAnswerObserver): DemTileSource {
    const need = `${purpose}#${epoch}`;
    return (tile, signal) => {
      if (signal?.aborted) return Promise.reject(signal.reason as Error);
      const key = keyOf(tile);
      const h = heldResult(key);
      if (h !== undefined) {
        observe?.(key, h, marks.get(key) ?? 0);
        return Promise.resolve(h);
      }
      if (failures.hasFailed(key, purpose, epoch)) {
        const failed: DemTileResult = { status: 'error', message: `elevation tile ${key}: failed for this need` };
        observe?.(key, failed, null);
        return Promise.resolve(failed);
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
          if (r === null) source(purpose, epoch, priority, observe)(tile, signal).then(resolve, reject);
          else {
            observe?.(key, r, null);
            resolve(r);
          }
        });
      });
    };
  }

  return {
    source,
    held: (tile) => heldResult(keyOf(tile)),
    networkReturned: () => failures.clear(),
    mark: () => lastMark,
    undecodable(tile, purpose, epoch) {
      const key = keyOf(tile);
      failures.record(key, purpose, epoch);
      if (held.get(key)?.status !== 200) return;
      unhold(key);
      deps.onHeldBytes?.(heldBytes);
    },
  };
}
