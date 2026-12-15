import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RequestFilter } from './params.ts';
import { classify, createRequestLog, type LoggedRequest, matches } from './requests.ts';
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
