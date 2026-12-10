/**
 * The simulated world's servers, browser cache and wire model (STEPS.md 4.1, 4.2, 6.2; NET-2,
 * STORE-6), through the e2e transport as the app's network service uses it.
 */
import { describe, expect, it } from 'vitest';
import type { AnswerRule, Connectivity, TileBody, TileBodyRequest } from '../../../src/e2e/test-api';
import { createNetworkService } from '../../../src/services/net/network';
import { HttpCache, freshnessLifetime } from '../../world/http-cache';
import { RuleBook, targetOf } from '../../world/rules';
import { SimServers, featureCollection, versionedEtag } from '../../world/sim-servers';
import { SimTransport } from '../../world/sim-transport';
import { wireRequest } from '../../world/wire';
import { DEM, MAP, SEARCH, START, simTime } from '../helpers';

const ORIGIN = 'http://localhost:47100';

function world(rules: AnswerRule[] = [], options: { cache?: HttpCache; connectivity?: Connectivity } = {}) {
  const t = simTime();
  const bodies: TileBodyRequest[] = [];
  let connectivity: Connectivity = options.connectivity ?? 'online';
  const book = new RuleBook(rules);
  const servers = new SimServers(book, { plain: 500 });
  const cache = options.cache ?? new HttpCache();
  const transport = new SimTransport({
    clock: t.clock,
    work: t.work,
    servers,
    cache,
    launch: 1,
    connectivity: () => connectivity,
    pageUrl: () => `${ORIGIN}/`,
    referrerPolicy: () => '',
    tileBody: (request): Promise<TileBody> => {
      bodies.push(request);
      return Promise.resolve({ status: 200, contentType: '', bodyBase64: btoa(`tile ${request.key}`) });
    },
  });
  const network = createNetworkService({ clock: t.clock, transport });
  return {
    ...t,
    book,
    servers,
    cache,
    transport,
    network,
    bodies,
    setConnectivity: (c: Connectivity) => (connectivity = c),
    get: async (url: string) => {
      const r = await network.request({ url });
      return r.outcome === 'answered'
        ? { status: r.status, headers: Object.fromEntries(r.headers), text: new TextDecoder().decode(r.body) }
        : r;
    },
  };
}

describe('default answers (STEPS.md 4.1)', () => {
  it('answers tiles with 200 and their bodies, searches with an empty collection cached for an hour', async () => {
    const w = world();
    expect(await w.get(MAP(13, 4274, 2891))).toEqual({
      status: 200,
      headers: { 'content-type': 'image/png' },
      text: 'tile 13/4274/2891',
    });
    expect(w.bodies[0]).toEqual({
      kind: 'map',
      key: '13/4274/2891',
      version: 0,
      terrain: { plain: 500 },
      defect: null,
      fileKiB: null,
    });
    const search = await w.get(SEARCH('eiger'));
    expect(search).toEqual({
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      text: '{"type":"FeatureCollection","features":[]}',
    });
    const entry = w.transport.log[0];
    expect(entry?.end).toEqual({ at: START, outcome: 'answered', status: 200 });
    expect(entry?.init).toEqual({
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'default',
      redirect: 'follow',
    });
  });

  it('reads the request forms of Appendix A', () => {
    expect(targetOf(MAP(13, 4274, 2891), 'tile.opentopomap.org')).toEqual({ kind: 'map', key: '13/4274/2891', z: 13 });
    expect(targetOf(DEM(12, 2137, 1445), 'tiles.mapterhorn.com')).toEqual({ kind: 'dem', key: '12/2137/1445', z: 12 });
    expect(targetOf(SEARCH('blüemlisalp hütte'), 'photon.komoot.io')).toEqual({
      kind: 'search',
      q: 'blüemlisalp hütte',
    });
    expect(targetOf('https://tiles.mapterhorn.com/12/1/1.png', 'tiles.mapterhorn.com')).toEqual({ kind: 'unknown' });
    expect(targetOf('https://tile.opentopomap.org/12/1/1.png?v=2', 'tile.opentopomap.org')).toEqual({
      kind: 'unknown',
    });
  });
});

describe('answer rules (STEPS.md 6.2)', () => {
  it('lets the latest rule decide each aspect, and a reset end the earlier ones', async () => {
    const w = world([
      { match: { mapTiles: true }, status: 500 },
      { match: { mapTiles: true, key: '13/1/1' }, status: 404 },
      { match: { mapTiles: true, zooms: [13, 13] }, addHeader: 'Cache-Control: max-age=60' },
    ]);
    expect(await w.get(MAP(13, 1, 1))).toMatchObject({ status: 404 });
    expect(await w.get(MAP(13, 2, 1))).toMatchObject({ status: 500 });
    w.book.add({ match: { mapTiles: true }, reset: true });
    const after = await w.get(MAP(13, 3, 1));
    expect(after).toMatchObject({ status: 200 });
    expect(after).not.toHaveProperty('headers.cache-control');
  });

  it('applies a `next` rule to the next requests to its server only, and lapses', async () => {
    const w = world([{ match: { next: 'tile.opentopomap.org', count: 2 }, status: 429 }]);
    expect(await w.get(DEM(12, 1, 1))).toMatchObject({ status: 200 });
    expect(await w.get(MAP(13, 1, 1))).toMatchObject({ status: 429 });
    expect(w.book.snapshot()).toEqual([{ match: { next: 'tile.opentopomap.org', count: 1 }, status: 429 }]);
  });

  it('delays, holds, answers held requests by their other rules, and fails with a network error', async () => {
    const w = world([
      { match: { demTiles: true, key: '12/1/1' }, delayMs: 2000 },
      { match: { every: 'photon.komoot.io' }, hold: true },
      { match: { every: 'photon.komoot.io' }, places: [{ osm: 'N1', lat: 46.5, lon: 8, name: 'Eiger' }] },
      { match: { mapTiles: true }, networkError: true },
    ]);
    const dem = w.network.request({ url: DEM(12, 1, 1) });
    const search = w.network.request({ url: SEARCH('eig') });
    await w.idle();
    // `places` came later than `hold`: the outcome is the places.
    expect(w.transport.log.find((e) => e.host === 'photon.komoot.io')?.end?.outcome).toBe('answered');
    await w.advance(1999);
    expect(w.transport.log[0]?.end).toBeNull();
    await w.advance(1);
    expect((await dem).outcome).toBe('answered');
    expect((await search).outcome).toBe('answered');
    expect(await w.get(MAP(13, 1, 1))).toEqual({ outcome: 'failed', reason: 'network', sentAt: START + 2000 });

    w.book.add({ match: { searches: true, q: 'eige' }, hold: true });
    const held = w.network.request({ url: SEARCH('eige') });
    await w.advance(1000);
    expect(w.transport.log.at(-1)?.end).toBeNull();
    w.transport.answerHeld('photon.komoot.io');
    const answered = await held;
    expect(answered.outcome === 'answered' && new TextDecoder().decode(answered.body)).toContain('"Eiger"');
  });

  it('writes places as Photon features (step 18)', () => {
    const json = JSON.parse(
      featureCollection([
        { osm: 'N31664302', lat: 46.5776321, lon: 8.0054694, key: 'natural', value: 'peak', name: 'Eiger', street: '' },
      ]),
    ) as unknown;
    expect(json).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [8.0054694, 46.5776321] },
          properties: {
            osm_type: 'N',
            osm_id: 31664302,
            osm_key: 'natural',
            osm_value: 'peak',
            name: 'Eiger',
            street: '',
          },
        },
      ],
    });
  });

  it('lets the page read only the CORS-safelisted headers and those exposed (NET-11, web)', async () => {
    const w = world([
      { match: { next: 'tile.opentopomap.org', count: 1 }, status: 429, header: 'Retry-After: 30' },
      { match: { demTiles: true }, addHeader: 'ETag: "e1"' },
      { match: { demTiles: true }, addHeader: 'Last-Modified: Mon, 01 Dec 2025 10:00:00 GMT' },
    ]);
    expect(await w.get(MAP(13, 1, 1))).toEqual({ status: 429, headers: {}, text: '' });
    expect(await w.get(DEM(12, 1, 1))).toMatchObject({
      headers: { 'content-type': 'image/webp', 'last-modified': 'Mon, 01 Dec 2025 10:00:00 GMT' },
    });
    // The 429 paused the map server for 5 s only: its Retry-After was not readable.
    expect(w.network.pausedUntil('tile.opentopomap.org')).toBe(START + 5000);
  });
});

describe('offline and without internet (steps 5, 7)', () => {
  it('fails requests at once and logs them as sent', async () => {
    const w = world([], { connectivity: 'offline' });
    expect(await w.get(MAP(13, 1, 1))).toMatchObject({ outcome: 'failed', reason: 'network' });
    w.setConnectivity('no-internet');
    expect(await w.get(MAP(13, 1, 2))).toMatchObject({ outcome: 'failed', reason: 'network' });
    expect(w.transport.log.map((e) => e.end?.outcome)).toEqual(['offline', 'failed']);
  });
});

describe('the browser HTTP cache (step 207, STORE-6)', () => {
  it('answers a fresh tile without a request, revalidates a stale one with its validators', async () => {
    const w = world([
      { match: { demTiles: true }, addHeader: 'Cache-Control: max-age=60' },
      { match: { demTiles: true }, addHeader: 'ETag: "v1"' },
    ]);
    await w.get(DEM(12, 2137, 1445));
    await w.advance(59_000);
    await w.get(DEM(12, 2137, 1445));
    expect(w.transport.log).toHaveLength(1);
    await w.advance(1000);
    const revalidated = await w.get(DEM(12, 2137, 1445));
    expect(revalidated).toMatchObject({ status: 200, text: 'tile 12/2137/1445' });
    expect(w.transport.log).toHaveLength(2);
    expect(w.transport.log[1]?.wire.headers['if-none-match']).toBe('"v1"');
    expect(w.transport.log[1]?.end?.status).toBe(304);
    // The 304 made it fresh again.
    await w.get(DEM(12, 2137, 1445));
    expect(w.transport.log).toHaveLength(2);
  });

  it('gets 200 for a revalidation once the tile changed (step 19)', async () => {
    const w = world([
      { match: { mapTiles: true }, addHeader: 'Cache-Control: no-cache' },
      { match: { mapTiles: true }, addHeader: 'ETag: "m1"' },
    ]);
    await w.get(MAP(13, 4274, 2891));
    w.servers.changeTile('map', '13/4274/2891');
    await w.get(MAP(13, 4274, 2891));
    expect(w.transport.log[1]?.wire.headers['if-none-match']).toBe('"m1"');
    expect(w.transport.log[1]?.end?.status).toBe(200);
    expect(w.cache.get(MAP(13, 4274, 2891))?.headers.etag).toBe('"m1-1"');
    expect(versionedEtag('W/"a"', 2)).toBe('W/"a-2"');
  });

  it('stores nothing marked no-store, and requests tiles without validators again', async () => {
    const w = world([{ match: { mapTiles: true, key: '13/1/1' }, addHeader: 'Cache-Control: no-store' }]);
    await w.get(MAP(13, 1, 1));
    await w.get(MAP(13, 1, 1));
    await w.get(MAP(13, 1, 2));
    await w.get(MAP(13, 1, 2));
    expect(w.transport.log).toHaveLength(4);
    expect(w.transport.log[3]?.wire.headers['if-none-match']).toBeUndefined();
  });

  it('serves a fresh answer also offline, and crosses page loads', async () => {
    const cache = new HttpCache([
      {
        url: MAP(13, 1, 1),
        receivedAt: START - 1000,
        status: 200,
        headers: { 'cache-control': 'max-age=3600', 'content-type': 'image/png' },
        body: {
          tile: { kind: 'map', key: '13/1/1', version: 0, terrain: { plain: 500 }, defect: null, fileKiB: null },
        },
      },
    ]);
    const w = world([], { cache, connectivity: 'offline' });
    expect(await w.get(MAP(13, 1, 1))).toMatchObject({ status: 200, text: 'tile 13/1/1' });
    expect(w.transport.log).toHaveLength(0);
  });

  it('computes freshness from max-age, Expires and Last-Modified', () => {
    const at = Date.UTC(2025, 11, 21, 11);
    expect(freshnessLifetime({ 'cache-control': 'public, max-age=1209600' }, at)).toBe(1_209_600_000);
    expect(freshnessLifetime({ expires: 'Sun, 21 Dec 2025 12:00:00 GMT' }, at)).toBe(3_600_000);
    expect(freshnessLifetime({ 'last-modified': 'Sun, 21 Dec 2025 10:00:00 GMT' }, at)).toBe(360_000);
    expect(freshnessLifetime({ 'cache-control': 'no-cache, max-age=60' }, at)).toBe(0);
    expect(freshnessLifetime({}, at)).toBe(0);
  });
});

describe('the request on the wire (NET-2)', () => {
  it('names the origin in Referer and Origin and needs no preflight', async () => {
    const w = world();
    await w.get(MAP(13, 1, 1));
    expect(w.transport.log[0]?.wire).toEqual({
      headers: { referer: `${ORIGIN}/`, origin: ORIGIN },
      preflight: false,
    });
  });

  it('models referrer policies, custom headers and cache modes', () => {
    const base = {
      url: MAP(13, 1, 1),
      pageUrl: 'https://example.org/sunshine/?x=1',
      method: 'GET',
      mode: 'cors',
      cache: 'default',
      referrerPolicy: '',
      appHeaders: {},
      conditional: {},
    };
    expect(wireRequest(base).headers.referer).toBe('https://example.org/');
    expect(wireRequest({ ...base, referrerPolicy: 'no-referrer' }).headers.referer).toBeUndefined();
    expect(wireRequest({ ...base, referrerPolicy: 'unsafe-url' }).headers.referer).toBe(
      'https://example.org/sunshine/?x=1',
    );
    expect(wireRequest({ ...base, appHeaders: { 'X-Client': 'sunshine' } }).preflight).toBe(true);
    expect(wireRequest({ ...base, appHeaders: { Accept: 'image/png' } }).preflight).toBe(false);
    expect(wireRequest({ ...base, cache: 'no-store' }).headers).toMatchObject({
      pragma: 'no-cache',
      'cache-control': 'no-cache',
    });
    expect(wireRequest({ ...base, url: 'http://tile.opentopomap.org/1/1/1.png' }).headers.referer).toBeUndefined();
  });

  it('logs the requests in progress at sending and how each ended', async () => {
    const w = world([{ match: { demTiles: true }, delayMs: 1000 }]);
    const controller = new AbortController();
    void w.network.request({ url: DEM(14, 1, 1) });
    void w.network.request({ url: DEM(14, 2, 1), signal: controller.signal });
    await w.idle();
    controller.abort();
    await w.advance(1000);
    expect(w.transport.log.map((e) => [e.inProgressAtSend, e.end?.outcome, e.end ? e.end.at - START : null])).toEqual([
      [1, 'answered', 1000],
      [2, 'cancelled', 0],
    ]);
  });
});
