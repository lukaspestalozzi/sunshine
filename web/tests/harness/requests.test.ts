import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type RequestFilter, requestKind } from './params.ts';
import {
  addressForm,
  carried,
  classify,
  coordinatesIn,
  countKind,
  createRequestLog,
  growingGaps,
  headerSpec,
  type LoggedRequest,
  matches,
  maxInProgress,
  maxInWindow,
  preflightReason,
  queryDifferences,
  requestText,
  safelisted,
} from './requests.ts';
import type { World } from './world.ts';

test('an address names its server, its tile or its search', () => {
  assert.deepEqual(classify('https://tile.opentopomap.org/12/2137/1445.png'), {
    server: 'tile.opentopomap.org',
    tile: { tiles: 'map', key: { z: 12, x: 2137, y: 1445 } },
    search: null,
  });
  assert.deepEqual(classify('https://tiles.mapterhorn.com/14/8549/5781.webp')?.tile, {
    tiles: 'elevation',
    key: { z: 14, x: 8549, y: 5781 },
  });
  assert.deepEqual(classify('https://photon.komoot.io/api/?q=Z%C3%BCrich%20HB&limit=5'), {
    server: 'photon.komoot.io',
    tile: null,
    search: 'Zürich HB',
  });
  // An address of a server that names no tile is still a request to that server.
  assert.deepEqual(classify('https://tile.opentopomap.org/12/2137/1445.webp'), {
    server: 'tile.opentopomap.org',
    tile: null,
    search: null,
  });
  assert.equal(classify('https://photon.komoot.io/api/')?.search, null);
});

test('an address of another host, another scheme or another port is none of the three servers', () => {
  for (const url of [
    'https://example.org/12/1/1.png',
    'http://tile.opentopomap.org/1/1/1.png',
    'https://photon.komoot.io:8443/api/?q=a',
    'https://a.tile.opentopomap.org/1/1/1.png',
    'not an address',
  ]) {
    assert.equal(classify(url), null, url);
  }
});

const request = (url: string, order: number): LoggedRequest => {
  const kind = classify(url);
  assert.ok(kind);
  return {
    load: 1,
    order,
    ...kind,
    url,
    method: 'GET',
    sentAt: 1000 + order,
    cacheMode: 'default',
    pageHeaders: {},
    headers: null,
    end: null,
    fromCache: false,
  };
};

test('the forms of 3.6 name their requests', () => {
  const map = request('https://tile.opentopomap.org/12/2137/1445.png', 1);
  const elevation = request('https://tiles.mapterhorn.com/12/2137/1445.webp', 2);
  const search = request('https://photon.komoot.io/api/?q=eig', 3);
  const holds = (filter: RequestFilter): boolean[] => [map, elevation, search].map((r) => matches(r, filter));
  assert.deepEqual(holds({ kind: 'server', server: 'tiles.mapterhorn.com' }), [false, true, false]);
  assert.deepEqual(holds({ kind: 'tiles', tiles: 'map', zooms: null }), [true, false, false]);
  assert.deepEqual(holds({ kind: 'tiles', tiles: 'elevation', zooms: [12, 13] }), [false, true, false]);
  assert.deepEqual(holds({ kind: 'tiles', tiles: 'elevation', zooms: [13] }), [false, false, false]);
  assert.deepEqual(holds({ kind: 'tile', tiles: 'map', key: { z: 12, x: 2137, y: 1445 } }), [true, false, false]);
  assert.deepEqual(holds({ kind: 'tile', tiles: 'map', key: { z: 12, x: 2137, y: 1446 } }), [false, false, false]);
  assert.deepEqual(holds({ kind: 'searches', text: null }), [false, false, true]);
  assert.deepEqual(holds({ kind: 'searches', text: 'eig' }), [false, false, true]);
  assert.deepEqual(holds({ kind: 'searches', text: 'eiger' }), [false, false, false]);
});

test('the log keeps the order sent and leaves out what the cache answered', () => {
  const log = createRequestLog({} as World);
  const first = request('https://photon.komoot.io/api/?q=eig', 1);
  const cached = { ...request('https://photon.komoot.io/api/?q=eig', 2), fromCache: true };
  const last = request('https://photon.komoot.io/api/?q=eig', 3);
  for (const r of [first, cached, last, request('https://tile.opentopomap.org/1/1/1.png', 4)]) log.add(r);
  const searches: RequestFilter = { kind: 'searches', text: 'eig' };
  assert.equal(log.all().length, 3);
  assert.deepEqual(log.matching(searches), [first, last]);
  assert.equal(log.find({ which: 'first', filter: searches }), first);
  assert.equal(log.find({ which: 'last', filter: searches }), last);
  assert.equal(log.find({ which: 'first', filter: { kind: 'searches', text: 'none' } }), null);
});

// --- the queries of 6.13 ---------------------------------------------------------------------------

const at = (
  url: string,
  sentAt: number,
  more: Partial<Pick<LoggedRequest, 'load' | 'index' | 'end' | 'endBefore' | 'headers' | 'pageHeaders'>> = {},
): LoggedRequest => ({ ...request(url, more.index ?? 0), sentAt, ...more });

test('step 163: counts by kind, by range with both ends included, and distinct tiles', () => {
  const log = [
    at('https://tile.opentopomap.org/12/1/1.png', 1000),
    at('https://tile.opentopomap.org/12/1/1.png', 2000),
    at('https://tile.opentopomap.org/13/1/1.png', 3000),
    at('https://photon.komoot.io/api/?q=eig', 3000),
  ];
  const kind = (raw: string) => requestKind(raw);
  assert.equal(countKind(log, kind('map tile requests'), null), 3);
  assert.equal(countKind(log, kind('map tile requests of zoom 12'), null), 2);
  assert.equal(countKind(log, kind('different map tiles'), null), 2);
  assert.equal(countKind(log, kind('different map tiles of zoom 13'), null), 1);
  assert.equal(countKind(log, kind('requests to `tile.opentopomap.org`'), { from: 2000, to: 3000 }), 2);
  assert.equal(countKind(log, kind('requests to `tile.opentopomap.org`'), { from: 2001, to: 2999 }), 0);
  assert.equal(countKind(log, kind('search requests'), { from: 3000, to: 3000 }), 1);
  assert.equal(countKind(log, kind('request for the search `eig`'), null), 1);
  assert.equal(countKind(log, kind('requests for the map tile `12/1/1`'), null), 2);
});

test('step 165: the form of an address', () => {
  const form = addressForm('https://tile.opentopomap.org/<z>/<x>/<y>.png');
  assert.equal(form.test('https://tile.opentopomap.org/12/2137/1445.png'), true);
  assert.equal(form.test('https://tile.opentopomap.org/12/2137/1445.png?v=2'), false);
  assert.equal(form.test('https://tile.opentopomap.org/12/2137/14/45.png'), false);
  assert.equal(form.test('https://tile.opentopomap.org//2137/1445.png'), false);
  assert.equal(form.test('https://tile.opentopomap.orgX12/2137/1445.png'), false, 'a dot is no wildcard');
  const search = addressForm('https://photon.komoot.io/api/?q=<q>&lat=<lat>&lon=<lon>&limit=10');
  assert.equal(search.test('https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10'), true);
  assert.equal(search.test('https://photon.komoot.io/api/?q=eiger&lang=en&lat=46.7&lon=7.9&limit=10'), false);
});

test('step 169: gaps of at least a duration, each longer than the one before', () => {
  const tile = (t: number) => at('https://tile.opentopomap.org/13/4274/2891.png', t);
  assert.equal(growingGaps([tile(0), tile(1000), tile(3000), tile(7000)], 1000), null);
  assert.match(growingGaps([tile(0), tile(999)], 1000) ?? '', /shorter than 1 s/);
  assert.match(growingGaps([tile(0), tile(2000), tile(4000)], 1000) ?? '', /not longer/);
  assert.match(growingGaps([tile(0)], 1000) ?? '', /no gap/);
});

test('steps 170 to 172: a header by name, or by name and value', () => {
  const r = at('https://photon.komoot.io/api/?q=eig', 0, {
    headers: { origin: 'https://sunshine.test', referer: 'https://sunshine.test/' },
  });
  assert.equal(carried(r, headerSpec('Origin: https://sunshine.test')), true);
  assert.equal(carried(r, headerSpec('Origin: https://sunshine.test/')), false);
  assert.equal(carried(r, headerSpec('Referer')), true);
  assert.equal(carried(r, headerSpec('If-None-Match')), false);
  assert.equal(carried(at('https://photon.komoot.io/api/?q=eig', 0), headerSpec('Referer')), null);
  assert.deepEqual(headerSpec('If-None-Match: "v1"'), { name: 'if-none-match', value: '"v1"' });
});

test('step 173: a simple request needs no preflight; a header that the page set does', () => {
  const browser = {
    accept: '*/*',
    'accept-language': 'en-US',
    origin: 'https://sunshine.test',
    referer: 'https://sunshine.test/',
    'user-agent': 'Mozilla/5.0',
    'sec-fetch-mode': 'cors',
    'sec-ch-ua': '"Chromium"',
    'if-none-match': '"v1"',
  };
  const plain = at('https://tile.opentopomap.org/1/1/1.png', 0, { headers: browser });
  assert.equal(preflightReason(plain), null);
  assert.match(
    preflightReason(at('https://tile.opentopomap.org/1/1/1.png', 0, { pageHeaders: { 'X-Requested-With': 'x' } })) ??
      '',
    /page set the header X-Requested-With/,
  );
  assert.match(
    preflightReason(
      at('https://tile.opentopomap.org/1/1/1.png', 0, { headers: { ...browser, 'x-client': 'sunshine' } }),
    ) ?? '',
    /x-client/,
  );
  assert.match(
    preflightReason(
      at('https://tile.opentopomap.org/1/1/1.png', 0, { headers: { 'content-type': 'application/json' } }),
    ) ?? '',
    /content-type/,
  );
  assert.equal(safelisted('Content-Type', 'text/plain; charset=utf-8'), true);
  assert.equal(safelisted('Range', 'bytes=0-'), true);
});

test('step 174: requests in progress at the same time, with ends at their place among the sendings', () => {
  const map = 'https://tile.opentopomap.org/1/1/1.png';
  // Two in progress from 0 s; the first answered at 1 s before the third is sent at 1 s: two at most.
  const answeredFirst = [
    at(map, 0, { index: 0, end: { kind: 'answer', at: 1000, status: 200 }, endBefore: 2 }),
    at(map, 0, { index: 1, end: null }),
    at(map, 1000, { index: 2, end: null }),
  ];
  assert.equal(maxInProgress(answeredFirst).most, 2);
  // The same, but the answer came after the third was sent: three.
  const sentFirst = [
    at(map, 0, { index: 0, end: { kind: 'answer', at: 1000, status: 200 }, endBefore: 3 }),
    at(map, 0, { index: 1, end: null }),
    at(map, 1000, { index: 2, end: null }),
  ];
  assert.deepEqual(maxInProgress(sentFirst), { most: 3, at: 1000 });
  // A cancellation by the page comes before the sendings of its instant.
  const cancelled = [
    at(map, 0, { index: 0, end: { kind: 'cancellation', at: 1000 }, endBefore: null }),
    at(map, 1000, { index: 1, end: null }),
  ];
  assert.equal(maxInProgress(cancelled).most, 1);
  // A request that ends at the instant of its sending was in progress for that moment.
  const atOnce = [at(map, 0, { index: 0, end: { kind: 'failure', at: 0 }, endBefore: null })];
  assert.equal(maxInProgress(atOnce).most, 1);
  // Page loads do not overlap: a new load's requests come after the old load's ends.
  const loads = [
    at(map, 0, { load: 1, index: 0, end: { kind: 'cancellation', at: 5000 } }),
    at(map, 5000, { load: 2, index: 0, end: null }),
  ];
  assert.equal(maxInProgress(loads).most, 1);
  assert.deepEqual(maxInProgress([]), { most: 0, at: null });
});

test('step 175: requests sent in any window, per page load', () => {
  const map = 'https://tile.opentopomap.org/1/1/1.png';
  const log = [0, 200, 999, 1000, 1500].map((t) => at(map, t));
  assert.deepEqual(maxInWindow(log, 1000), { most: 3, from: 0, load: 1 });
  assert.equal(maxInWindow(log, 1001).most, 4);
  const twoLoads = [at(map, 0, { load: 1 }), at(map, 0, { load: 2 })];
  assert.equal(maxInWindow(twoLoads, 1000).most, 1);
});

test('step 176: a latitude or longitude written with 2 or more decimals', () => {
  const interlaken = { lat: 46.6863, lon: 7.8632 };
  assert.equal(coordinatesIn('lat=46.7&lon=7.9', interlaken), null, 'one decimal is allowed');
  assert.equal(coordinatesIn('lat=46.69', interlaken), '46.69', 'rounded');
  assert.equal(coordinatesIn('lat=46.68', interlaken), '46.68', 'cut off');
  assert.equal(coordinatesIn('lon=7.8632', interlaken), '7.8632');
  assert.equal(coordinatesIn('lon=7.86320', interlaken), '7.86320');
  assert.equal(coordinatesIn('lat=46.67', interlaken), null);
  assert.equal(coordinatesIn('lat=46.70', interlaken), null);
  assert.equal(coordinatesIn('x=146.6863', interlaken), null);
  assert.equal(coordinatesIn('-41.32', { lat: -41.3158, lon: -72.2933 }), '-41.32'.slice(1));
  assert.equal(coordinatesIn('/12/2137/1445.png', interlaken), null);
  assert.match(requestText({ url: 'https://photon.komoot.io/api/?q=46.69%2C7.86', headers: null }), /46\.69,7\.86/);
});

test('step 262: the query parameters, each once, in any order, numbers as numbers', () => {
  const url = 'https://photon.komoot.io/api/?lat=46.70&q=kleine+scheidegg&lon=7.9&limit=10';
  const table = [
    { name: 'q', value: 'kleine scheidegg' },
    { name: 'lat', value: '46.7' },
    { name: 'lon', value: '7.9' },
    { name: 'limit', value: '10' },
  ];
  assert.deepEqual(queryDifferences(url, table), []);
  assert.deepEqual(queryDifferences(`${url}&lang=en`, table), ['it has the parameter lang=en']);
  assert.deepEqual(queryDifferences(`${url}&limit=10`, table), ['it has the parameter limit 2 times']);
  assert.deepEqual(queryDifferences(url.replace('lon=7.9', 'lon=7.91'), table), ['its lon is "7.91", not "7.9"']);
  assert.deepEqual(queryDifferences(url.replace('&limit=10', ''), table), ['it has no parameter limit']);
  assert.deepEqual(
    queryDifferences('https://photon.komoot.io/api/?q=a%20b&lat=-41.3', [
      { name: 'q', value: 'a b' },
      { name: 'lat', value: '−41.3' },
    ]),
    [],
  );
});

test('the log gives a request that must have been sent, or says which was not', () => {
  const log = createRequestLog({} as World);
  log.add(request('https://photon.komoot.io/api/?q=eig', 1));
  assert.equal(log.get({ which: 'first', filter: { kind: 'searches', text: 'eig' } }).order, 1);
  assert.throws(
    () => log.get({ which: 'last', filter: { kind: 'tile', tiles: 'map', key: { z: 1, x: 2, y: 3 } } }),
    /the last request for the map tile `1\/2\/3` has not been sent/,
  );
  log.addPreflight({ server: 'photon.komoot.io', url: 'https://photon.komoot.io/api/', at: 0 });
  assert.equal(log.preflights().length, 1);
});
