// Raw elevation tiles by need, each requested once (NETW-3, NETW-6, NETW-8, TERR-2; D4.7).
//
// - A tile that several needs ask for at the same time is requested once (NETW-3); one that is in
//   memory is not requested at all.
// - A 404 is "not published" (TERR-2) and is remembered for the page's life: it is an answer, not a
//   failure. Every other failure (NETW-6) is remembered until `renew()`, which the need's owner calls
//   when the camera rests at another location or area, and which the store calls itself when the
//   network returns (NETW-8): a failed tile is never requested again in a loop.
// - Raw bytes stay in memory, least recently used first out, within a bound (D9 gap 5). Each caller
//   gets its own copy, so that it may transfer the bytes to a worker. The debug line `Memory` (CFG-4)
//   gives what they use.
// - `cancel(purpose)` withdraws the purpose from every request that waits; a request that nobody needs
//   any more is dropped unsent by the scheduler (NETW-4, NETW-9). A request in progress goes on: its
//   answer is kept for the next need.

import type { AppContext } from '../app/context.ts';
import type { RawTile } from '../core/terrain.ts';
import { type TileKey, tileId } from '../core/types.ts';
import type { RequestScheduler } from './scheduler.ts';
import { elevationTileUrl } from './tile-url.ts';

/** `state`: the crosshair's state at the selected time, traced alone in the sun's direction while its
 *  horizon is computed (`engine/point.ts`). */
export type Purpose = 'altitude' | 'state' | 'horizon' | 'overlay';

export interface ElevationStore {
  /** Raw tiles for a need. A tile is requested once however many needs ask (NETW-3). A tile that failed is
   *  not requested again until `renew()` (NETW-8). Raw bytes are kept in memory, least recently used first out. */
  get(keys: readonly TileKey[], purpose: Purpose): Promise<RawTile[]>;
  /** The need changed (the camera rests elsewhere) or the network returned: failed tiles may be asked again. */
  renew(): void;
  /** Requests still waiting for `purpose` that nobody needs any more are dropped (VIEW-8, NETW-9). */
  cancel(purpose: Purpose): void;
}

/** The value of the debug line `Memory` of the `Tiles` group (CFG-4): the bytes of the elevation tiles that
 *  the page holds in memory, in MiB to a tenth, and how many tiles they are. */
export function memoryText(bytes: number, tiles: number): string {
  return `${(Math.max(0, bytes) / (1024 * 1024)).toFixed(1)} MiB in ${tiles} elevation ${tiles === 1 ? 'tile' : 'tiles'}`;
}

/** The bound of the raw bytes kept in memory. */
export const ELEVATION_MEMORY_BYTES = 128 * 1024 * 1024;

/** Of the waiting requests, the crosshair's altitude goes first, then its state in the sun's direction, then
 *  its horizon, then the overlay. A tile keeps the priority of the need that asked for it first. */
export const PURPOSE_PRIORITY: Record<Purpose, number> = { altitude: 4, state: 3, horizon: 2, overlay: 1 };

interface Loading {
  readonly purposes: Set<Purpose>;
  readonly result: Promise<RawTile>;
}

const FAILED: RawTile = { kind: 'failed' };
const NOT_PUBLISHED: RawTile = { kind: 'not-published' };

export function createElevationStore(ctx: AppContext, opts: { maxBytes?: number } = {}): ElevationStore {
  const scheduler: RequestScheduler = ctx.scheduler;
  const maxBytes = opts.maxBytes ?? ELEVATION_MEMORY_BYTES;
  /** In the order of their last use, the least recent first. */
  const memory = new Map<string, Uint8Array>();
  let used = 0;
  const notPublished = new Set<string>();
  const failed = new Set<string>();
  const loading = new Map<string, Loading>();

  /** CFG-4 `Tiles`: the memory used, the latest value since the launch. */
  const showMemory = (): void => ctx.stats?.setLine('tiles', 'Memory', memoryText(used, memory.size));
  showMemory();

  const keep = (id: string, bytes: Uint8Array): void => {
    const old = memory.get(id);
    if (old) {
      used -= old.byteLength;
      memory.delete(id);
    }
    if (bytes.byteLength > maxBytes) return;
    memory.set(id, bytes);
    used += bytes.byteLength;
    for (const [oldest, b] of memory) {
      if (used <= maxBytes) break;
      memory.delete(oldest);
      used -= b.byteLength;
    }
    showMemory();
  };

  const load = (id: string, key: TileKey, purposes: Set<Purpose>): Loading => {
    let priority = 0;
    for (const p of purposes) priority = Math.max(priority, PURPOSE_PRIORITY[p]);
    const ticket = scheduler.request({
      server: 'elevation',
      url: elevationTileUrl(key),
      needed: () => purposes.size > 0,
      priority,
    });
    const entry: Loading = {
      purposes,
      result: ticket.outcome.then((o): RawTile | Promise<RawTile> => {
        loading.delete(id);
        switch (o.kind) {
          case 'ok':
            keep(id, o.bytes);
            return { kind: 'bytes', bytes: o.bytes };
          case 'not-published':
            notPublished.add(id);
            return NOT_PUBLISHED;
          case 'failed':
            failed.add(id);
            return FAILED;
          case 'dropped':
            // A need that joined after the request was dropped asks again; for the others it never failed.
            if (purposes.size > 0) {
              const again = load(id, key, purposes);
              loading.set(id, again);
              return again.result;
            }
            return FAILED;
        }
      }),
    };
    return entry;
  };

  const one = (key: TileKey, purpose: Purpose): RawTile | Promise<RawTile> => {
    const id = tileId(key);
    const bytes = memory.get(id);
    if (bytes) {
      memory.delete(id);
      memory.set(id, bytes);
      return { kind: 'bytes', bytes };
    }
    if (notPublished.has(id)) return NOT_PUBLISHED;
    if (failed.has(id)) return FAILED;
    let entry = loading.get(id);
    if (entry) entry.purposes.add(purpose);
    else {
      entry = load(id, key, new Set([purpose]));
      loading.set(id, entry);
    }
    return entry.result;
  };

  const copy = (t: RawTile): RawTile => (t.kind === 'bytes' ? { kind: 'bytes', bytes: t.bytes.slice() } : t);

  const renew = (): void => {
    failed.clear();
  };

  // NETW-8: the network's return lets failed tiles be asked again.
  let returned = ctx.connectivity.returned.peek();
  ctx.connectivity.returned.subscribe((n) => {
    if (n === returned) return;
    returned = n;
    renew();
  });

  return {
    get(keys, purpose): Promise<RawTile[]> {
      return Promise.all(keys.map((k) => one(k, purpose))).then((tiles) => tiles.map(copy));
    },
    renew,
    cancel(purpose): void {
      for (const entry of loading.values()) entry.purposes.delete(purpose);
    },
  };
}
