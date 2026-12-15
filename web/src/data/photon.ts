// The search request (NETW-4, NETW-6, NETW-7, FIND-2; D4.7). The client is no member of the context:
// the search controller builds its own with `createPhotonClient(ctx)`.
//
// - The address is `searchUrl` of core/search.ts, with the text normalised and the bias rounded as
//   NETW-7 says (both are idempotent, so a caller may pass them done already).
// - One request at a time: a new search cancels the one before, sent or waiting (FIND-2); the
//   scheduler holds Photon to 1 in progress and to its windows (NETW-4).
// - Every error is a failure (NETW-6): a status but 2xx (a 404 included), a timeout of 10 s, a network
//   error, an answer that is not UTF-8 JSON or that `placesOfAnswer` cannot read. Nothing is retried
//   (NETW-8): the controller asks again when the text changes or the network returns.

import type { AppContext } from '../app/context.ts';
import { normaliseQuery, type Place, placesOfAnswer, searchBias, searchUrl } from '../core/search.ts';
import type { LatLon } from '../core/types.ts';
import type { Outcome } from './scheduler.ts';

export type SearchResult =
  { ok: true; places: Place[] } | { ok: false /** the search was cancelled */; cancelled?: true };

export interface PhotonClient {
  /** One request at a time (NETW-4): a new call cancels the one before (FIND-2). Never retried.
   *  A cancelled search resolves `{ ok: false, cancelled: true }`. */
  search(query: string, bias: LatLon): { result: Promise<SearchResult>; cancel(): void };
}

/** The pure parts that the client uses; core/search.ts by default. */
export interface PhotonParts {
  url(query: string, bias: LatLon): string;
  places(body: unknown): Place[];
}

const DEFAULT_PARTS: PhotonParts = {
  url: (query, bias) => searchUrl(normaliseQuery(query), searchBias(bias)),
  places: placesOfAnswer,
};

export function createPhotonClient(ctx: AppContext, parts: Partial<PhotonParts> = {}): PhotonClient {
  const scheduler = ctx.scheduler;
  const { url, places } = { ...DEFAULT_PARTS, ...parts };
  let current: (() => void) | null = null;

  const read = (o: Outcome): SearchResult => {
    if (o.kind === 'dropped') return { ok: false, cancelled: true };
    if (o.kind !== 'ok') return { ok: false };
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(o.bytes);
      return { ok: true, places: places(JSON.parse(text)) };
    } catch {
      return { ok: false };
    }
  };

  return {
    search(query, bias) {
      current?.();
      const address = url(query, bias);
      let mine = true;
      const ticket = scheduler.request({ server: 'search', url: address, needed: () => mine });
      const cancel = (): void => {
        if (!mine) return;
        mine = false;
        if (current === cancel) current = null;
        ticket.cancel();
      };
      current = cancel;
      const result = ticket.outcome.then((o) => {
        if (current === cancel) current = null;
        mine = false;
        return read(o);
      });
      return { result, cancel };
    },
  };
}
