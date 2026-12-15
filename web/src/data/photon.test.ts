import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import type { Place } from '../core/search.ts';
import type { LatLon } from '../core/types.ts';
import { createFakePlatform, DEFAULT_START, type FakePlatform } from '../platform/testing.ts';
import { createConnectivity } from './connectivity.ts';
import { createPhotonClient, type PhotonClient, type SearchResult } from './photon.ts';
import { createRequestScheduler } from './scheduler.ts';

const S0 = DEFAULT_START;
const BIAS: LatLon = { lat: 46.7, lon: 7.9 };

/** Stand-ins for the pure parts of core/search.ts, which its own tests cover. */
const url = (q: string, b: LatLon): string =>
  `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${b.lat}&lon=${b.lon}&limit=10`;
const places = (body: unknown): Place[] => {
  const features = (body as { features?: unknown }).features;
  if (!Array.isArray(features)) throw new Error('not GeoJSON');
  return features.map((f: { properties: { name: string; osm_id: number } }) => ({
    id: `N${f.properties.osm_id}`,
    title: f.properties.name,
    line: '',
    position: { lat: 0, lon: 0 },
    extent: null,
  }));
};

function setup(): { p: FakePlatform; photon: PhotonClient } {
  const p = createFakePlatform();
  const ctx = { platform: p } as Record<string, unknown>;
  ctx.connectivity = createConnectivity(ctx as unknown as AppContext);
  ctx.scheduler = createRequestScheduler(ctx as unknown as AppContext);
  return { p, photon: createPhotonClient(ctx as unknown as AppContext, { url, places }) };
}

const eiger = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Eiger', osm_id: 1 } }] };

test('a search sends one request to its address and gives the places of the answer', async () => {
  const { p, photon } = setup();
  p.net.on(() => true, { json: eiger, headers: { 'Cache-Control': 'max-age=3600' } });
  const { result } = photon.search('eiger', BIAS);
  const r = await result;
  assert.equal(r.ok, true);
  assert.deepEqual(r.ok && r.places.map((x) => x.title), ['Eiger']);
  assert.deepEqual(
    p.net.log.map((e) => [e.url, e.cache, e.headers]),
    [['https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10', 'default', {}]],
  );
});

test('an empty answer is an answer with no places', async () => {
  const { p, photon } = setup();
  p.net.on(() => true, { json: { type: 'FeatureCollection', features: [] } });
  assert.deepEqual(await photon.search('eiger', BIAS).result, { ok: true, places: [] });
});

for (const status of [404, 400, 429, 500, 503]) {
  test(`HTTP ${status} from Photon is a failure`, async () => {
    const { p, photon } = setup();
    p.net.on(() => true, { status, json: eiger });
    assert.deepEqual(await photon.search('eiger', BIAS).result, { ok: false });
  });
}

for (const [what, answer] of [
  ['a body that is not JSON', { text: '<html>busy</html>' }],
  ['a body that is not UTF-8', { bytes: new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]) }],
  ['JSON that is no GeoJSON', { json: { hello: 1 } }],
  ['an empty body', {}],
] as const) {
  test(`${what} is a failure`, async () => {
    const { p, photon } = setup();
    p.net.on(() => true, answer);
    assert.deepEqual(await photon.search('eiger', BIAS).result, { ok: false });
  });
}

test('a network error is a failure', async () => {
  const { p, photon } = setup();
  p.net.on(() => true, { fail: true });
  assert.deepEqual(await photon.search('eiger', BIAS).result, { ok: false });
});

test('a search whose answer is not complete within 10 s fails; one that takes 9 s is shown', async () => {
  const { p, photon } = setup();
  let r: SearchResult | null = null;
  void photon.search('eiger', BIAS).result.then((x) => {
    r = x;
  });
  await p.run(9999);
  assert.equal(r, null);
  await p.run(1);
  assert.deepEqual(r, { ok: false });

  p.net.on(() => true, { json: eiger, afterMs: 9000 });
  const late = photon.search('eiger', BIAS).result;
  await p.run(9000);
  assert.equal((await late).ok, true);
});

test('a failed search is not retried', async () => {
  const { p, photon } = setup();
  p.net.on(() => true, { status: 500 });
  await photon.search('eiger', BIAS).result;
  await p.run(300_000);
  assert.equal(p.net.log.length, 1);
});

test('a new search cancels the one in progress: at most one runs', async () => {
  const { p, photon } = setup();
  p.net.on(() => true, { json: eiger, afterMs: 3000 });
  const first = photon.search('eig', BIAS);
  await p.run(500);
  const second = photon.search('eiger', BIAS);
  assert.deepEqual(await first.result, { ok: false, cancelled: true });
  await p.run(5000);
  assert.equal((await second.result).ok, true);
  assert.deepEqual(
    p.net.log.map((e) => [e.sentAt - S0, e.end?.kind, (e.end?.at ?? 0) - S0]),
    [
      [0, 'cancellation', 500],
      [1000, 'answer', 4000],
    ],
  );
});

test('a second search waits until 1 s after the first (NETW-4)', async () => {
  const { p, photon } = setup();
  p.net.on(() => true, { json: eiger });
  await photon.search('eig', BIAS).result;
  await p.run(100);
  const r = photon.search('eige', BIAS).result;
  await p.run(2000);
  assert.equal((await r).ok, true);
  assert.deepEqual(
    p.net.log.map((e) => e.sentAt - S0),
    [0, 1000],
  );
});

test('a search that waits for the limit is dropped unsent when the text changes', async () => {
  const { p, photon } = setup();
  p.net.on(() => true, { json: eiger });
  await photon.search('eig', BIAS).result;
  await p.run(100);
  const waiting = photon.search('eige', BIAS);
  await p.run(500);
  const last = photon.search('eiger', BIAS);
  assert.deepEqual(await waiting.result, { ok: false, cancelled: true });
  await p.run(2000);
  assert.equal((await last.result).ok, true);
  assert.deepEqual(
    p.net.log.map((e) => [new URL(e.url).searchParams.get('q'), e.sentAt - S0]),
    [
      ['eig', 0],
      ['eiger', 1000],
    ],
  );
});

test('cancel ends a search in progress; cancelling twice, or after its end, does nothing', async () => {
  const { p, photon } = setup();
  const s = photon.search('eiger', BIAS);
  await p.settle();
  s.cancel();
  s.cancel();
  assert.deepEqual(await s.result, { ok: false, cancelled: true });
  await p.settle();
  assert.equal(p.net.requests[0]!.state, 'cancelled');
  p.net.on(() => true, { json: eiger });
  await p.run(1000);
  const t = photon.search('eiger', BIAS);
  assert.equal((await t.result).ok, true);
  t.cancel();
  assert.equal(p.net.log.length, 2);
});
