// The request log of openspec/STEPS.md 4.2: every request that the app sent to the three servers,
// with its instant of S, its address as sent, its headers and how it ended. Package 02 wrote the
// log and the selectors of 3.6; package 05 completes the queries of the request checks (6.13).

import type { Instant, TileKey } from '../../src/core/types.ts';
import {
  ELEVATION_SERVER,
  MAP_SERVER,
  type RequestFilter,
  type RequestRef,
  SEARCH_SERVER,
  SERVERS,
  type Server,
} from './params.ts';
import type { World, WorldPart } from './world.ts';

/** How a request ended for the app, and at which instant of S (4.2). */
export interface RequestEnd {
  readonly kind: 'answer' | 'failure' | 'cancellation' | 'offline';
  readonly at: Instant;
  /** The HTTP status of an answer. */
  readonly status?: number;
}

export interface LoggedRequest {
  /** The page load that sent it, from 1. */
  readonly load: number;
  /** Its place among the timers and requests of that page load (5.4): requests of one instant keep the order
   *  in which the app sent them. */
  readonly order: number;
  readonly server: Server;
  /** The address as sent, percent-encoding included. */
  readonly url: string;
  readonly method: 'GET';
  /** The instant of S at which the app sent it. */
  readonly sentAt: Instant;
  /** The cache mode with which the website made the request (4.6 item 14). */
  readonly cacheMode: RequestCache;
  /** The headers that the page itself set (step 173). */
  readonly pageHeaders: Readonly<Record<string, string>>;
  /** The headers as the browser sent them, with lower-case names, and those that the cache added to a
   *  conditional request; null for a request that ended before it reached the harness. */
  headers: Readonly<Record<string, string>> | null;
  /** The tile that it asks for; null for a search and for an address that names no tile. */
  readonly tile: { readonly tiles: 'map' | 'elevation'; readonly key: TileKey } | null;
  /** The decoded `q` of a search; null for a tile. */
  readonly search: string | null;
  /** Null while it is in progress. */
  end: RequestEnd | null;
  /** True for a request that the HTTP cache answered: it reached no server and is not in the log (4.2). */
  fromCache: boolean;
}

/** What an address says about its request: null for an address of another host, or not over HTTPS. */
export function classify(url: string): Pick<LoggedRequest, 'server' | 'tile' | 'search'> | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.port !== '') return null;
  const server = SERVERS.find((s) => s === parsed.hostname);
  if (server === undefined) return null;
  if (server === SEARCH_SERVER) return { server, tile: null, search: parsed.searchParams.get('q') };
  const m = /^\/(\d+)\/(\d+)\/(\d+)\.(png|webp)$/.exec(parsed.pathname);
  const fits = m !== null && (server === MAP_SERVER ? m[4] === 'png' : m[4] === 'webp');
  if (!fits) return { server, tile: null, search: null };
  return {
    server,
    tile: {
      tiles: server === MAP_SERVER ? 'map' : 'elevation',
      key: { z: Number(m[1]), x: Number(m[2]), y: Number(m[3]) },
    },
    search: null,
  };
}

/** Whether a request is one of those that a form of 3.6 names. */
export function matches(request: Pick<LoggedRequest, 'server' | 'tile' | 'search'>, filter: RequestFilter): boolean {
  switch (filter.kind) {
    case 'server':
      return request.server === filter.server;
    case 'tiles':
      return (
        request.server === (filter.tiles === 'map' ? MAP_SERVER : ELEVATION_SERVER) &&
        (filter.zooms === null || (request.tile !== null && filter.zooms.includes(request.tile.key.z)))
      );
    case 'tile':
      return (
        request.tile !== null &&
        request.tile.tiles === filter.tiles &&
        request.tile.key.z === filter.key.z &&
        request.tile.key.x === filter.key.x &&
        request.tile.key.y === filter.key.y
      );
    case 'searches':
      return request.server === SEARCH_SERVER && (filter.text === null || request.search === filter.text);
  }
}

export interface RequestLog extends WorldPart {
  /** Every request of the scenario, across launches, in the order sent; those that the cache answered are
   *  left out (4.2). */
  all(): readonly LoggedRequest[];
  /** The requests that a form of 3.6 names, in the order sent. */
  matching(filter: RequestFilter): LoggedRequest[];
  /** `{request}`: the first or the last such request sent so far; null when none was. */
  find(ref: RequestRef): LoggedRequest | null;
  /** For the servers: takes a request into the log at its sending. */
  add(request: LoggedRequest): void;
}

export function createRequestLog(_world: World): RequestLog {
  const log: LoggedRequest[] = [];
  const all = (): LoggedRequest[] => log.filter((r) => !r.fromCache);
  const matching = (filter: RequestFilter): LoggedRequest[] => all().filter((r) => matches(r, filter));
  return {
    all,
    matching,
    find(ref) {
      const found = matching(ref.filter);
      return (ref.which === 'first' ? found[0] : found[found.length - 1]) ?? null;
    },
    add(request) {
      log.push(request);
    },
  };
}
