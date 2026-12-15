// The search request (NETW-7, FIND-2; D4.7). A typed stub: package 17 writes it. The client is no
// member of the context: the search controller builds its own with `createPhotonClient(ctx)`.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { AppContext } from '../app/context.ts';
import type { Place } from '../core/search.ts';
import type { LatLon } from '../core/types.ts';

export interface PhotonClient {
  /** One request at a time (NETW-4): a new call cancels the one before (FIND-2). Never retried. */
  search(
    query: string,
    bias: LatLon,
  ): { result: Promise<{ ok: true; places: Place[] } | { ok: false }>; cancel(): void };
}

/** Inert: no request is sent; each search has failed. */
export function createPhotonClient(ctx: AppContext): PhotonClient {
  return {
    search: () => ({ result: Promise.resolve({ ok: false }), cancel(): void {} }),
  };
}
