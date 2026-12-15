import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demPixel } from '../core/terrain.ts';
import type { LatLon } from '../core/types.ts';
import type { FakeAnswer } from '../platform/testing.ts';
import {
  ELEVATION,
  elevationRequests,
  engineFixture,
  INTERLAKEN,
  plain,
  rows,
  textDecoder,
} from './engine-fixture.test.ts';
import { altitudeTerrain, createAltitudeSignal, wholeMetres } from './point-altitude.ts';

/** The fixture with the altitude read from the start, as the panel reads it; `answer` is the elevation server's
 *  first rule, set before the altitude asks for its tile. */
function setup(answer: FakeAnswer, options: Parameters<typeof engineFixture>[0] = {}) {
  const f = engineFixture(options);
  f.p.net.on(ELEVATION, answer);
  const decoder = textDecoder();
  altitudeTerrain(f.ctx, decoder);
  const altitude = createAltitudeSignal(f.ctx);
  // the panel reads the altitude while it is shown
  const seen: string[] = [];
  const stop = altitude.subscribe((a) => seen.push(a.is === 'ready' ? `${a.value}` : a.is));
  return { ...f, altitude, seen, stop, mainDecoder: decoder };
}

const move = (f: ReturnType<typeof setup>, centre: LatLon, opts: { zoom?: number; rest?: boolean } = {}): void => {
  const zoom = opts.zoom ?? f.camera.camera.peek().zoom;
  f.camera.camera.value = { centre, zoom };
  f.camera.resting.value = opts.rest === false ? null : { centre, zoom };
};

/** A latitude north of Interlaken in the same zoom 12 tile, in its rows 0 to 255. */
function northInTile(): LatLon {
  for (let lat = INTERLAKEN.lat; lat < 47; lat += 0.001) {
    const { y } = demPixel({ lat, lon: INTERLAKEN.lon }, 512 * 4096);
    if (Math.floor(y / 512) !== 1445) break;
    if (Math.floor(y) % 512 < 250) return { lat, lon: INTERLAKEN.lon };
  }
  throw new Error('no such latitude');
}

test('whole metres, rounded half away from zero (INFO-1, SPEC 0.2)', () => {
  assert.deepEqual([1234.4, 1234.5, 1234.6, -0.4, -2.5, 0].map(wholeMetres), [1234, 1235, 1235, 0, -3, 0]);
  assert.ok(Object.is(wholeMetres(-0.4), 0));
});

test('the altitude of the crosshair: … while its tile is on its way, then the metres (INFO-1)', async () => {
  const f = setup({ bytes: plain(1234.4), afterMs: 500 });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'pending' });
  assert.equal(f.p.busy.count(), 0); // waiting for a server is no work
  await f.p.run(500);
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 1234 });
  assert.deepEqual(f.seen, ['pending', '1234']);
  assert.deepEqual(elevationRequests(f.p), ['12/2137/1445']);
  assert.equal(f.mainDecoder.calls, 1);
});

test("decoding the tile is the app's work (busy), waiting for it is not", async () => {
  const f = setup({ bytes: plain(500), afterMs: 100 });
  const labels = new Set<string>();
  f.p.busy.onChange(() => {
    for (const l of f.p.busy.labels()) labels.add(l);
  });
  await f.p.run(100);
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 500 });
  assert.ok(labels.has('decode an elevation tile'), [...labels].join());
});

test('nothing is requested while nothing reads the altitude (NETW-3)', async () => {
  const f = engineFixture();
  altitudeTerrain(f.ctx, textDecoder());
  const altitude = createAltitudeSignal(f.ctx);
  f.p.net.on(ELEVATION, { bytes: plain(500) });
  await f.p.settle();
  assert.equal(f.p.net.log.length, 0);
  assert.deepEqual(altitude.value, { is: 'pending' });
  await f.p.settle();
  assert.deepEqual(altitude.value, { is: 'ready', value: 500 });
});

test('with its tile in memory the altitude follows the crosshair at once, without a request (INFO-1, VIEW-8)', async () => {
  const f = setup({ bytes: rows(800, 500) }, { camera: { centre: INTERLAKEN, zoom: 14 } });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 500 });
  const north = northInTile();
  move(f, north, { rest: false }); // the finger is still down
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 800 }); // the same task: the same frame
  move(f, north);
  move(f, INTERLAKEN);
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 500 });
  await f.p.settle();
  assert.equal(f.p.net.log.length, 1);
});

test('a zoom alone changes nothing and fetches nothing', async () => {
  const f = setup({ bytes: plain(500) });
  await f.p.settle();
  f.p.net.on(ELEVATION, { status: 500 });
  move(f, INTERLAKEN, { zoom: 13 });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 500 });
  assert.equal(f.p.net.log.length, 1);
});

test('at a new location it reads … until its tile arrives, never the altitude of the place before (PRIN-2)', async () => {
  const f = setup({ bytes: plain(500) }, { camera: { centre: INTERLAKEN, zoom: 10 } });
  await f.p.settle();
  f.p.net.on(ELEVATION, { hold: true });
  move(f, { lat: 46.8863, lon: 7.8632 });
  assert.deepEqual(f.altitude.value, { is: 'pending' });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'pending' });
  f.p.net.inProgress()[0]!.answer({ bytes: plain(800) });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 800 });
  assert.deepEqual(f.seen, ['pending', '500', 'pending', '800']);
});

test("a tile that fails makes it unknown; the network's return asks again (INFO-1, NETW-8)", async () => {
  const f = setup({ status: 500 });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'unknown' });
  f.p.env.set({ online: false });
  f.p.net.on(ELEVATION, { bytes: plain(500) });
  await f.p.run(1000);
  assert.equal(f.p.net.log.length, 1);
  f.p.env.set({ online: true });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 500 });
  assert.equal(f.p.net.log.length, 2);
});

test("an unknown altitude stays unknown while its tile still fails after the network's return", async () => {
  const f = setup({ fail: true }, { env: { online: false } });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'unknown' });
  f.p.net.on(ELEVATION, { status: 500 });
  f.p.env.set({ online: true });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'unknown' });
  assert.equal(f.p.net.log.length, 2);
});

test('a failed tile is asked for again when the camera rests at another location, not before', async () => {
  const f = setup({ status: 500 });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'unknown' });
  f.p.net.on(ELEVATION, { bytes: plain(650) });
  const near = { lat: INTERLAKEN.lat + 0.001, lon: INTERLAKEN.lon };
  move(f, near, { rest: false });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'unknown' });
  assert.equal(f.p.net.log.length, 1);
  move(f, near);
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 650 });
  assert.equal(f.p.net.log.length, 2);
});

test('a request of the place before that waits for a pause is dropped when the crosshair moves on (NETW-9)', async () => {
  let first = true;
  const f = setup(() => {
    if (!first) return { bytes: plain(500) };
    first = false;
    return { status: 429 };
  });
  await f.p.settle();
  assert.deepEqual(elevationRequests(f.p), ['12/2137/1445']);
  const grindelwald = { lat: 46.6242, lon: 8.0414 };
  move(f, grindelwald);
  await f.p.settle();
  move(f, INTERLAKEN);
  await f.p.run(8000);
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 500 });
  assert.ok(!elevationRequests(f.p).includes('12/2139/1446'), elevationRequests(f.p).join(' '));
  // the place is asked for again where it is needed: the drop was no failure
  move(f, grindelwald, { rest: false });
  await f.p.run(1000);
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 500 });
  assert.ok(elevationRequests(f.p).includes('12/2139/1446'));
});

test("beyond the map's latitude limit the altitude is unknown and no tile is requested (EARTH-2)", async () => {
  const f = setup({ bytes: plain(500) }, { camera: { centre: { lat: 86, lon: 8 }, zoom: 5 } });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'unknown' });
  assert.equal(f.p.net.log.length, 0);
});

test('at a corner of four tiles the altitude reads the four of zoom 12 (BUDGET-5)', async () => {
  const f = setup({ bytes: plain(1000) }, { camera: { centre: { lat: 46.55886, lon: 7.91016 }, zoom: 12 } });
  await f.p.settle();
  assert.deepEqual(f.altitude.value, { is: 'ready', value: 1000 });
  const asked = elevationRequests(f.p);
  assert.ok(asked.length <= 4 && asked.every((id) => id.startsWith('12/')), asked.join());
  assert.equal(altitudeTerrain(f.ctx).tilesRead.size, asked.length);
});
