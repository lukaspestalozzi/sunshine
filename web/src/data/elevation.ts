// Raw elevation tiles by need, each requested once (NETW-3, NETW-8, TERR-2; D4.7). A typed stub:
// package 17 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { AppContext } from '../app/context.ts';
import type { RawTile } from '../core/terrain.ts';
import type { TileKey } from '../core/types.ts';

export type Purpose = 'altitude' | 'horizon' | 'overlay';

export interface ElevationStore {
  /** Raw tiles for a need. A tile is requested once however many needs ask (NETW-3). A tile that failed is
   *  not requested again until `renew()` (NETW-8). Raw bytes are kept in memory, least recently used first out. */
  get(keys: readonly TileKey[], purpose: Purpose): Promise<RawTile[]>;
  /** The need changed (the camera rests elsewhere) or the network returned: failed tiles may be asked again. */
  renew(): void;
  /** Requests still waiting for `purpose` that nobody needs any more are dropped (VIEW-8, NETW-9). */
  cancel(purpose: Purpose): void;
}

/** Inert: no tile is requested; each one asked for has failed. */
export function createElevationStore(ctx: AppContext): ElevationStore {
  return {
    get: (keys) => Promise.resolve(keys.map((): RawTile => ({ kind: 'failed' }))),
    renew(): void {},
    cancel(): void {},
  };
}
