// The requests to the three servers: limits, windows, timeouts, pauses and the slowed state
// (NETW-4, NETW-6, NETW-8, NETW-9, STATE-2; D4.7). A typed stub: package 17 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Instant } from '../core/types.ts';

export type Server = 'map' | 'elevation' | 'search';

/** SRC-1. */
export const SERVER_HOSTS: Record<Server, string> = {
  map: 'tile.opentopomap.org',
  elevation: 'tiles.mapterhorn.com',
  search: 'photon.komoot.io',
};

export type Outcome =
  | { readonly kind: 'ok'; readonly bytes: Uint8Array; header(name: string): string | null }
  /** 404 of a tile */
  | { readonly kind: 'not-published' }
  | {
      readonly kind: 'failed';
      readonly why: 'status' | 'timeout' | 'network' | 'offline';
      readonly status?: number;
    }
  /** cancelled, or no longer needed while it waited */
  | { readonly kind: 'dropped' };

export interface Ticket {
  readonly outcome: Promise<Outcome>;
  cancel(): void;
}

export interface RequestScheduler {
  /** Starts the request when the server's limits, windows and pause allow (NETW-4, NETW-9); the timeouts of
   *  NETW-6 run from its sending, on Platform.clock. `needed` is asked when the request could start; false drops it. */
  request(r: { server: Server; url: string; needed?: () => boolean; priority?: number }): Ticket;
  /** True while a request has been held by a 10 s or 60 min window for 2 s or longer (STATE-2, D9 gap 6). */
  readonly slowed: ReadonlySignal<boolean>;
  pausedUntil(server: Server): Instant | null;
}

/** Inert: no request is sent; each is dropped at once. */
export function createRequestScheduler(ctx: AppContext): RequestScheduler {
  return {
    request: () => ({ outcome: Promise.resolve<Outcome>({ kind: 'dropped' }), cancel(): void {} }),
    slowed: signal(false),
    pausedUntil: () => null,
  };
}
