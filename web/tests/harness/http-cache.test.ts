import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type CacheRequest,
  cacheControl,
  currentAge,
  freshnessLifetime,
  makeHttpCache,
  storable,
} from './http-cache.ts';
import type { Answer } from './servers.ts';

const URL_A = 'https://tiles.mapterhorn.com/12/2137/1445.webp';
const T0 = Date.UTC(2025, 11, 21, 11, 0, 0);

const answer = (headers: Record<string, string>, status = 200, body = 'tile'): Answer => ({ status, headers, body });

/** A cache whose clock the test sets. */
function cacheAt(start: number) {
  let now = start;
  const cache = makeHttpCache(() => now);
  return {
    cache,
    set(t: number) {
      now = t;
    },
    /** A request at S = t: looked up, and when the server is asked, answered with `serverAnswer`. */
    fetch(t: number, mode: RequestCache, serverAnswer: Answer | null) {
      now = t;
      const request: CacheRequest = { url: URL_A, mode, now: t };
      const lookup = cache.lookup(request);
      if (lookup.kind !== 'miss' && lookup.kind !== 'conditional') return { lookup, page: null };
      if (serverAnswer === null) return { lookup, page: null };
      return { lookup, page: cache.received(request, serverAnswer) };
    },
  };
}

test('Cache-Control is read into its directives', () => {
  const cc = cacheControl('max-age=60, No-Cache, private="x"');
  assert.equal(cc.get('max-age'), '60');
  assert.equal(cc.get('no-cache'), '');
  assert.equal(cc.get('private'), 'x');
  assert.equal(cacheControl(null).size, 0);
});

test('what a private cache may store', () => {
  assert.equal(storable(answer({})), true, '200 is cacheable by default');
  assert.equal(storable(answer({}, 404)), true);
  assert.equal(storable(answer({}, 500)), false);
  assert.equal(storable(answer({ 'Cache-Control': 'max-age=60' }, 500)), true);
  assert.equal(storable(answer({ 'Cache-Control': 'no-store' })), false);
  assert.equal(storable(answer({}, 304)), false);
});

test('freshness: max-age before Expires, Expires against Date, the heuristic of Last-Modified', () => {
  const entry = (headers: Record<string, string>, status = 200) => ({
    answer: answer(headers, status),
    requestTime: T0,
    responseTime: T0,
  });
  assert.equal(
    freshnessLifetime(entry({ 'Cache-Control': 'max-age=60', Expires: 'Mon, 22 Dec 2025 11:00:00 GMT' })),
    60_000,
  );
  assert.equal(freshnessLifetime(entry({ Expires: 'Sun, 21 Dec 2025 11:10:00 GMT' })), 600_000);
  assert.equal(
    freshnessLifetime(entry({ Expires: 'Sun, 21 Dec 2025 11:10:00 GMT', Date: 'Sun, 21 Dec 2025 11:05:00 GMT' })),
    300_000,
  );
  assert.equal(freshnessLifetime(entry({ Expires: 'not a date' })), 0);
  assert.equal(freshnessLifetime(entry({ 'Last-Modified': 'Sun, 11 Dec 2025 11:00:00 GMT' })), 86_400_000);
  assert.equal(freshnessLifetime(entry({ 'Last-Modified': 'Sun, 11 Dec 2025 11:00:00 GMT' }, 500)), 0);
  assert.equal(freshnessLifetime(entry({ 'Cache-Control': 'max-age=60, no-cache' })), 0);
  assert.equal(freshnessLifetime(entry({})), 0);
});

test('the age counts Age, the time the answer took and the time stored', () => {
  const entry = { answer: answer({ Age: '30' }), requestTime: T0 - 2000, responseTime: T0 };
  assert.equal(currentAge(entry, T0 + 20_000), 30_000 + 2000 + 20_000);
  const dated = { answer: answer({ Date: 'Sun, 21 Dec 2025 10:59:00 GMT' }), requestTime: T0, responseTime: T0 };
  assert.equal(currentAge(dated, T0), 60_000);
});

test('default: a fresh entry answers, and it is stale once its age reaches its lifetime', () => {
  const c = cacheAt(T0);
  const first = c.fetch(T0, 'default', answer({ 'Cache-Control': 'max-age=60', Age: '30' }));
  assert.equal(first.lookup.kind, 'miss');
  const hit = c.fetch(T0 + 29_999, 'default', null);
  assert.equal(hit.lookup.kind, 'hit');
  assert.equal(hit.lookup.kind === 'hit' && hit.lookup.answer.body, 'tile');
  assert.equal(c.fetch(T0 + 30_000, 'default', null).lookup.kind, 'miss');
});

test('default: a stale entry without a validator is asked for again, and the new answer replaces it', () => {
  const c = cacheAt(T0);
  c.fetch(T0, 'default', answer({}, 200, 'old'));
  const again = c.fetch(T0 + 1, 'default', answer({ 'Cache-Control': 'max-age=60' }, 200, 'new'));
  assert.equal(again.lookup.kind, 'miss');
  const hit = c.fetch(T0 + 2, 'default', null);
  assert.equal(hit.lookup.kind === 'hit' && hit.lookup.answer.body, 'new');
});

test('default: a stale entry with validators is revalidated with both, and a 304 makes it fresh again', () => {
  const c = cacheAt(T0);
  c.fetch(
    T0,
    'default',
    answer({ ETag: '"v1"', 'Last-Modified': 'Sat, 13 Dec 2025 10:00:00 GMT', 'Cache-Control': 'max-age=60' }),
  );
  const stale = c.fetch(T0 + 60_000, 'default', answer({ ETag: '"v1"', 'Cache-Control': 'max-age=120' }, 304, ''));
  assert.deepEqual(stale.lookup, {
    kind: 'conditional',
    headers: { 'If-None-Match': '"v1"', 'If-Modified-Since': 'Sat, 13 Dec 2025 10:00:00 GMT' },
  });
  // The page gets the stored answer with the updated headers.
  assert.equal(stale.page?.status, 200);
  assert.equal(stale.page?.body, 'tile');
  assert.equal(stale.page?.headers['Cache-Control'], 'max-age=120');
  assert.equal(c.fetch(T0 + 60_000 + 119_000, 'default', null).lookup.kind, 'hit');
  assert.equal(c.fetch(T0 + 60_000 + 120_000, 'default', null).lookup.kind, 'conditional');
});

test('a 200 to a conditional request replaces the entry', () => {
  const c = cacheAt(T0);
  c.fetch(T0, 'default', answer({ ETag: '"v1"' }, 200, 'old'));
  const changed = c.fetch(T0 + 1000, 'default', answer({ ETag: '"v2"', 'Cache-Control': 'max-age=60' }, 200, 'new'));
  assert.equal(changed.lookup.kind, 'conditional');
  assert.equal(changed.page?.body, 'new');
  const hit = c.fetch(T0 + 2000, 'default', null);
  assert.equal(hit.lookup.kind === 'hit' && hit.lookup.answer.body, 'new');
});

test('no-store: neither read nor written', () => {
  const c = cacheAt(T0);
  c.fetch(T0, 'default', answer({ 'Cache-Control': 'max-age=60' }, 200, 'kept'));
  assert.equal(c.fetch(T0 + 1, 'no-store', answer({ 'Cache-Control': 'max-age=60' }, 200, 'new')).lookup.kind, 'miss');
  const hit = c.fetch(T0 + 2, 'default', null);
  assert.equal(hit.lookup.kind === 'hit' && hit.lookup.answer.body, 'kept');
});

test('an answer with no-store is not kept and removes what was kept', () => {
  const c = cacheAt(T0);
  c.fetch(T0, 'default', answer({ 'Cache-Control': 'max-age=60' }));
  c.fetch(T0 + 1, 'reload', answer({ 'Cache-Control': 'no-store' }));
  assert.equal(c.fetch(T0 + 2, 'force-cache', null).lookup.kind, 'miss');
});

test('reload: not read, but written', () => {
  const c = cacheAt(T0);
  c.fetch(T0, 'default', answer({ 'Cache-Control': 'max-age=60' }, 200, 'old'));
  assert.equal(c.fetch(T0 + 1, 'reload', answer({ 'Cache-Control': 'max-age=60' }, 200, 'new')).lookup.kind, 'miss');
  const hit = c.fetch(T0 + 2, 'default', null);
  assert.equal(hit.lookup.kind === 'hit' && hit.lookup.answer.body, 'new');
});

test('no-cache: a fresh entry with a validator is revalidated; one without is asked for again', () => {
  const c = cacheAt(T0);
  c.fetch(T0, 'default', answer({ 'Cache-Control': 'max-age=60', ETag: '"v1"' }));
  assert.equal(c.fetch(T0 + 1, 'no-cache', answer({}, 304, '')).lookup.kind, 'conditional');
  const d = cacheAt(T0);
  d.fetch(T0, 'default', answer({ 'Cache-Control': 'max-age=60' }));
  assert.equal(d.fetch(T0 + 1, 'no-cache', answer({})).lookup.kind, 'miss');
});

test('force-cache uses a stale entry; only-if-cached fails without one', () => {
  const c = cacheAt(T0);
  assert.equal(c.fetch(T0, 'only-if-cached', null).lookup.kind, 'failure');
  assert.equal(c.fetch(T0, 'force-cache', answer({})).lookup.kind, 'miss');
  assert.equal(c.fetch(T0 + 86_400_000, 'force-cache', null).lookup.kind, 'hit');
  assert.equal(c.fetch(T0 + 86_400_000, 'only-if-cached', null).lookup.kind, 'hit');
  assert.equal(c.fetch(T0 + 86_400_000, 'default', null).lookup.kind, 'miss');
});

test('an error status is not kept and leaves what was kept', () => {
  const c = cacheAt(T0);
  c.fetch(T0, 'default', answer({ 'Cache-Control': 'max-age=600' }, 200, 'kept'));
  c.fetch(T0 + 1, 'reload', answer({}, 500, ''));
  const hit = c.fetch(T0 + 2, 'default', null);
  assert.equal(hit.lookup.kind === 'hit' && hit.lookup.answer.body, 'kept');
});

test('put: an answer received earlier, fresh by its own headers; clear forgets it', () => {
  const c = cacheAt(T0);
  c.cache.put(URL_A, answer({ 'Cache-Control': 'max-age=3600' }), T0 - 600_000);
  assert.equal(c.fetch(T0, 'default', null).lookup.kind, 'hit');
  assert.equal(c.fetch(T0 + 3_000_000, 'default', null).lookup.kind, 'miss');
  c.cache.put(URL_A, answer({ 'Cache-Control': 'max-age=3600' }), T0);
  c.cache.clear();
  assert.equal(c.fetch(T0, 'only-if-cached', null).lookup.kind, 'failure');
  assert.throws(() => c.cache.put(URL_A, answer({ 'Cache-Control': 'no-store' }), T0), /cannot be stored/);
});

test('the fragment is no part of the key', () => {
  const c = cacheAt(T0);
  c.cache.put(`${URL_A}#x`, answer({ 'Cache-Control': 'max-age=60' }), T0);
  assert.equal(c.fetch(T0, 'default', null).lookup.kind, 'hit');
});
