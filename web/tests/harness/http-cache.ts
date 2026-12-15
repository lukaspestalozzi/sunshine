// The HTTP cache below the website's requests (openspec/STEPS.md 4.6 item 14, D5.4): a harness
// cannot fill a browser's own cache, and Playwright switches it off while routes are set, so this
// cache answers in its place, as a browser's private cache does by RFC 9111 and by the cache mode
// of the Fetch standard with which the website made the request.
//
// What it does, and what it leaves out:
// - It stores the answer to a GET when RFC 9111 section 3 lets a private cache store it: the answer
//   has no `no-store`, and it has explicit freshness (`max-age`, `Expires`), or `public` or
//   `private`, or a status that is cacheable by default (RFC 9110 15.1). A request in the mode
//   `no-store` stores nothing. An answer with `no-store` removes what was stored for the address.
// - Freshness (RFC 9111 4.2): `max-age`, else `Expires` minus `Date`, else, for a status that is
//   cacheable by default and has a `Last-Modified`, 10 % of the time from `Last-Modified` to `Date`
//   (the heuristic of 4.2.2, as browsers use it). Where an answer has no `Date`, the instant at which
//   it was received stands for it. The age is that of 4.2.3: `Age` and the time the answer took,
//   plus the time it has been stored. `no-cache` in the answer makes it stale at once.
// - Validators: a stale entry with an `ETag` or a `Last-Modified` is revalidated with
//   `If-None-Match` and `If-Modified-Since`, as a browser sends both where it has both. A `304`
//   updates the stored headers (4.3.4) and the page gets the stored answer.
// - The modes (Fetch standard, "HTTP-network-or-cache fetch"): `default` uses a fresh entry and
//   revalidates a stale one; `no-store` neither reads nor writes; `reload` does not read but
//   writes; `no-cache` always revalidates an entry that has a validator; `force-cache` uses any
//   entry, fresh or stale; `only-if-cached` uses any entry and fails without one.
// - One entry per address (the fragment left out). `Vary` is not kept: none of the three servers'
//   simulated answers sends it, and the website sends no header that it could name.
// - The entries are kept over the scenario's page loads (4.6 item 14), and are forgotten at step 42.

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

/** One stored answer. */
export interface CacheEntry {
  readonly answer: Answer;
  /** S at which the request that got it was sent (RFC 9111 4.2.3 `request_time`). */
  readonly requestTime: Instant;
  /** S at which it was received (`response_time`). */
  readonly responseTime: Instant;
}

/** RFC 9110 15.1: the statuses whose answers are cacheable by default. */
const CACHEABLE_BY_DEFAULT = new Set([200, 203, 204, 206, 300, 301, 308, 404, 405, 410, 414, 501]);

/** RFC 9111 3.2: a 304 does not update these stored headers. */
const NOT_UPDATED = new Set(['content-length', 'content-encoding', 'transfer-encoding', 'content-range']);

/** A header of an answer, by its name in any letter case; null when it is not there. */
export function headerOf(answer: Pick<Answer, 'headers'>, name: string): string | null {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(answer.headers)) if (key.toLowerCase() === wanted) return value;
  return null;
}

/** The directives of a `Cache-Control` header, by lower-case name; a directive without a value maps to ''. */
export function cacheControl(value: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (value === null) return out;
  for (const part of value.split(',')) {
    const at = part.indexOf('=');
    const name = (at < 0 ? part : part.slice(0, at)).trim().toLowerCase();
    if (name === '') continue;
    const raw = at < 0 ? '' : part.slice(at + 1).trim();
    if (!out.has(name)) out.set(name, raw.replace(/^"(.*)"$/, '$1'));
  }
  return out;
}

/** An HTTP date (RFC 9110 5.6.7) in ms; null when it is none. */
export function httpDate(value: string | null): number | null {
  if (value === null) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

/** A delta-seconds value in ms; null when it is none. */
function seconds(value: string | undefined | null): number | null {
  if (value === undefined || value === null || !/^\d+$/.test(value.trim())) return null;
  return Number(value.trim()) * 1000;
}

/** RFC 9111 3: whether a private cache may store the answer to a GET. */
export function storable(answer: Answer): boolean {
  const cc = cacheControl(headerOf(answer, 'Cache-Control'));
  if (cc.has('no-store')) return false;
  if (answer.status === 304 || answer.status < 200) return false;
  return (
    cc.has('max-age') ||
    cc.has('public') ||
    cc.has('private') ||
    headerOf(answer, 'Expires') !== null ||
    CACHEABLE_BY_DEFAULT.has(answer.status)
  );
}

/** RFC 9111 4.2.1 and 4.2.2: how long an entry is fresh, in ms. */
export function freshnessLifetime(entry: CacheEntry): number {
  const { answer } = entry;
  const cc = cacheControl(headerOf(answer, 'Cache-Control'));
  if (cc.has('no-cache')) return 0;
  if (cc.has('max-age')) return seconds(cc.get('max-age')) ?? 0;
  const date = httpDate(headerOf(answer, 'Date')) ?? entry.responseTime;
  const expiresHeader = headerOf(answer, 'Expires');
  if (expiresHeader !== null) {
    const expires = httpDate(expiresHeader);
    return expires === null ? 0 : Math.max(0, expires - date);
  }
  const lastModified = httpDate(headerOf(answer, 'Last-Modified'));
  if (lastModified !== null && CACHEABLE_BY_DEFAULT.has(answer.status)) return Math.max(0, (date - lastModified) / 10);
  return 0;
}

/** RFC 9111 4.2.3: the entry's age at `now`, in ms. */
export function currentAge(entry: CacheEntry, now: Instant): number {
  const { answer } = entry;
  const date = httpDate(headerOf(answer, 'Date'));
  const apparentAge = date === null ? 0 : Math.max(0, entry.responseTime - date);
  const ageValue = seconds(headerOf(answer, 'Age')) ?? 0;
  const responseDelay = Math.max(0, entry.responseTime - entry.requestTime);
  const correctedInitialAge = Math.max(apparentAge, ageValue + responseDelay);
  return correctedInitialAge + Math.max(0, now - entry.responseTime);
}

export function isFresh(entry: CacheEntry, now: Instant): boolean {
  return freshnessLifetime(entry) > currentAge(entry, now);
}

/** The conditional headers that revalidate an entry; null when it has no validator. */
export function validatorsOf(entry: CacheEntry): Record<string, string> | null {
  const etag = headerOf(entry.answer, 'ETag');
  const lastModified = headerOf(entry.answer, 'Last-Modified');
  if (etag === null && lastModified === null) return null;
  const out: Record<string, string> = {};
  if (etag !== null) out['If-None-Match'] = etag;
  if (lastModified !== null) out['If-Modified-Since'] = lastModified;
  return out;
}

function keyOf(url: string): string {
  const at = url.indexOf('#');
  return at < 0 ? url : url.slice(0, at);
}

/** The cache of one scenario. `now` gives S when an answer is received. */
export function makeHttpCache(now: () => Instant): HttpCache {
  const entries = new Map<string, CacheEntry>();
  /** The requests that `lookup` made conditional, by the request object that it was given. */
  const conditional = new WeakSet<CacheRequest>();

  return {
    lookup(request) {
      const mode = request.mode;
      if (mode === 'no-store' || mode === 'reload') return { kind: 'miss' };
      const entry = entries.get(keyOf(request.url));
      if (entry === undefined) return mode === 'only-if-cached' ? { kind: 'failure' } : { kind: 'miss' };
      if (mode === 'force-cache' || mode === 'only-if-cached') return { kind: 'hit', answer: entry.answer };
      if (mode === 'default' && isFresh(entry, request.now)) return { kind: 'hit', answer: entry.answer };
      const headers = validatorsOf(entry);
      if (headers === null) return { kind: 'miss' };
      conditional.add(request);
      return { kind: 'conditional', headers };
    },

    received(request, answer) {
      const key = keyOf(request.url);
      const at = now();
      if (answer.status === 304 && conditional.has(request)) {
        const stored = entries.get(key);
        if (stored === undefined) return answer;
        const headers: Record<string, string> = { ...stored.answer.headers };
        for (const [name, value] of Object.entries(answer.headers)) {
          const lower = name.toLowerCase();
          if (NOT_UPDATED.has(lower)) continue;
          for (const old of Object.keys(headers)) if (old.toLowerCase() === lower) delete headers[old];
          headers[name] = value;
        }
        const updated: CacheEntry = {
          answer: { ...stored.answer, headers },
          requestTime: request.now,
          responseTime: at,
        };
        if (request.mode !== 'no-store') entries.set(key, updated);
        return updated.answer;
      }
      if (cacheControl(headerOf(answer, 'Cache-Control')).has('no-store')) entries.delete(key);
      else if (request.mode !== 'no-store' && storable(answer)) {
        entries.set(key, { answer, requestTime: request.now, responseTime: at });
      }
      return answer;
    },

    put(url, answer, receivedAt) {
      if (!storable(answer)) {
        throw new Error(
          `an answer to ${url} with status ${answer.status} and these headers cannot be stored by a browser's cache (RFC 9111 section 3): ${JSON.stringify(answer.headers)}`,
        );
      }
      entries.set(keyOf(url), { answer, requestTime: receivedAt, responseTime: receivedAt });
    },

    clear() {
      entries.clear();
    },
  };
}

/** The world's cache: it answers by S. */
export function createHttpCache(world: World): HttpCache {
  return makeHttpCache(() => world.clock.now());
}
