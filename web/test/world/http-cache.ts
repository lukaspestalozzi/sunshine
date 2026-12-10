/**
 * The browser's HTTP cache below the website's requests (STEPS.md 4.6 item 14, step 207), as
 * Chromium's private cache behaves for `fetch` in the `default` cache mode (RFC 9111):
 *
 * - it stores 200 answers unless they say `Cache-Control: no-store`;
 * - an answer is fresh for `max-age`, else until `Expires`, else, with a `Last-Modified`, for a
 *   tenth of its age at receipt (the heuristic freshness), else not at all; `no-cache` makes it
 *   stale at once;
 * - a fresh answer is given without a request (it reaches no server and is not logged);
 * - a stale answer with an `ETag` or a `Last-Modified` is revalidated: the request carries
 *   `If-None-Match` and `If-Modified-Since`; a 304 refreshes it and the page gets the stored 200;
 * - a stale answer without validators is requested again unconditionally.
 *
 * Its entries cross the scenario's page loads through the world's snapshot.
 */
import type { HttpCacheEntry } from '../../src/e2e/test-api';

export type ResponseHeaders = Readonly<Record<string, string>>;

function directives(headers: ResponseHeaders): Map<string, string | true> {
  const result = new Map<string, string | true>();
  for (const part of (headers['cache-control'] ?? '').split(',')) {
    const [name, value] = part.split('=').map((s) => s.trim());
    if (name) result.set(name.toLowerCase(), value === undefined ? true : value.replace(/^"|"$/g, ''));
  }
  return result;
}

export function isStorable(status: number, headers: ResponseHeaders): boolean {
  return status === 200 && !directives(headers).has('no-store');
}

/** The freshness lifetime in ms of an answer received at `receivedAt`. */
export function freshnessLifetime(headers: ResponseHeaders, receivedAt: number): number {
  const cc = directives(headers);
  if (cc.has('no-cache')) return 0;
  const maxAge = cc.get('max-age');
  if (typeof maxAge === 'string' && /^\d+$/.test(maxAge)) return Number(maxAge) * 1000;
  const expires = headers.expires;
  if (expires !== undefined) {
    const at = Date.parse(expires);
    const date = headers.date === undefined ? receivedAt : Date.parse(headers.date);
    return Number.isFinite(at) && Number.isFinite(date) ? Math.max(0, at - date) : 0;
  }
  const lastModified = headers['last-modified'];
  if (lastModified !== undefined) {
    const at = Date.parse(lastModified);
    if (Number.isFinite(at)) return Math.max(0, (receivedAt - at) / 10);
  }
  return 0;
}

export function isFresh(entry: HttpCacheEntry, now: number): boolean {
  return now - entry.receivedAt < freshnessLifetime(entry.headers, entry.receivedAt);
}

/** The conditional headers that revalidate a stale entry (empty: none). */
export function conditionalHeaders(entry: HttpCacheEntry): Record<string, string> {
  const result: Record<string, string> = {};
  const etag = entry.headers.etag;
  const lastModified = entry.headers['last-modified'];
  if (etag !== undefined) result['if-none-match'] = etag;
  if (lastModified !== undefined) result['if-modified-since'] = lastModified;
  return result;
}

export class HttpCache {
  private readonly entries = new Map<string, HttpCacheEntry>();

  constructor(entries: readonly HttpCacheEntry[] = []) {
    for (const entry of entries) this.entries.set(entry.url, entry);
  }

  get(url: string): HttpCacheEntry | undefined {
    return this.entries.get(url);
  }

  put(entry: HttpCacheEntry): void {
    this.entries.set(entry.url, entry);
  }

  delete(url: string): void {
    this.entries.delete(url);
  }

  /** A 304 refreshes the stored answer: its headers are updated, its age starts again. */
  refresh(url: string, headers: ResponseHeaders, now: number): HttpCacheEntry | undefined {
    const entry = this.entries.get(url);
    if (entry === undefined) return undefined;
    const updated: HttpCacheEntry = { ...entry, receivedAt: now, headers: { ...entry.headers, ...headers } };
    this.entries.set(url, updated);
    return updated;
  }

  snapshot(): HttpCacheEntry[] {
    return [...this.entries.values()];
  }
}
