// The HTTP cache below the website's requests (openspec/STEPS.md 4.6 item 14, D5.4): a harness
// cannot fill a browser's own cache, and Playwright switches it off while routes are set, so this
// cache answers in its place. Package 02 wrote the interface and a cache that keeps nothing;
// package 05 writes the cache of RFC 9111.

import type { Instant } from '../../src/core/types.ts';
import type { Answer } from './servers.ts';
import type { World, WorldPart } from './world.ts';

export interface CacheRequest {
  /** The address as sent. */
  readonly url: string;
  /** The cache mode with which the website made the request. */
  readonly mode: RequestCache;
  /** S at the sending. */
  readonly now: Instant;
}

/** What the cache does with a request before any server sees it. */
export type CacheLookup =
  /** The server is asked as the page asked. */
  | { readonly kind: 'miss' }
  /** The cache answers: the request reaches no server and is not in the request log (4.2). */
  | { readonly kind: 'hit'; readonly answer: Answer }
  /** A stale entry with a validator: the server is asked with these headers added (`If-None-Match`,
   *  `If-Modified-Since`), and the request is logged with them. */
  | { readonly kind: 'conditional'; readonly headers: Readonly<Record<string, string>> }
  /** The mode `only-if-cached` without an entry: the request fails. */
  | { readonly kind: 'failure' };

export interface HttpCache extends WorldPart {
  lookup(request: CacheRequest): CacheLookup;
  /** Takes the server's answer to a request that `lookup` sent on, stores what RFC 9111 lets it store, and
   *  gives the answer that the page gets: for a `304` to a conditional request, the stored one. */
  received(request: CacheRequest, answer: Answer): Answer;
  /** Step 207: puts an answer into the cache as if it had been received at that instant. It is kept across
   *  the scenario's page loads. */
  put(url: string, answer: Answer, receivedAt: Instant): void;
  /** Step 42: forgets everything. */
  clear(): void;
}

/** A cache that never answers and keeps nothing. */
export function createHttpCache(_world: World): HttpCache {
  return {
    lookup: () => ({ kind: 'miss' }),
    received: (_request, answer) => answer,
    put: () => {
      throw new Error('the HTTP cache of the harness is not written yet (package 05)');
    },
    clear: () => {},
  };
}
