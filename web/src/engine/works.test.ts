import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_START } from '../platform/testing.ts';
import { ELEVATION, elevationRequests, engineFixture, INTERLAKEN, plain, textDecoder } from './engine-fixture.test.ts';
import { altitudeTerrain } from './point-altitude.ts';
import { createWorks, MIN_TIMED_MS, type TimedView, timeRepeated } from './works.ts';

const view = (centre = INTERLAKEN, at = DEFAULT_START): TimedView => ({
  view: { centre, zoom: 12, widthPt: 400, heightPt: 850 },
  at,
  zone: 'Europe/Zurich',
  resolution: 'normal',
  offline: false,
});

function setup(options: Parameters<typeof engineFixture>[0] = {}) {
  const f = engineFixture(options);
  altitudeTerrain(f.ctx, textDecoder());
  return { ...f, works: createWorks(f.ctx) };
}

test('a short work is repeated for at least 20 ms of real time, and its mean is given', () => {
  const { p } = setup();
  let calls = 0;
  const ms = timeRepeated(p.clock, () => ++calls);
  assert.ok(calls > 1, `${calls}`);
  assert.ok(ms > 0 && ms * calls >= MIN_TIMED_MS * 0.99, `${ms} × ${calls}`);
});

test('the work sun: position, events and day length, measured in real time, reading no tile', async () => {
  const { p, works } = setup();
  const r = await works.run('sun', view());
  assert.ok(Number.isFinite(r.ms) && r.ms > 0 && r.ms < 50, `${r.ms}`);
  assert.deepEqual(r.tilesRead, []);
  assert.equal(p.net.log.length, 0);
});

test('the work altitude: its tile is brought into memory first; the altitude alone is measured (BUDGET-4, BUDGET-5)', async () => {
  const { p, works, ctx } = setup();
  p.net.on(ELEVATION, { bytes: plain(500), afterMs: 300 });
  const cold = works.run('altitude', view());
  await p.run(300);
  const r = await cold;
  assert.deepEqual(r.tilesRead, ['12/2137/1445']);
  assert.ok(r.ms >= 0 && r.ms < 0.1, `${r.ms} ms`);
  const warm = await works.run('altitude', view());
  assert.deepEqual(warm.tilesRead, ['12/2137/1445']);
  assert.equal(p.net.log.length, 1);
  // the work reads the terrain that the crosshair's altitude reads
  assert.ok(altitudeTerrain(ctx).tilesRead.has('12/2137/1445'));
});

test('the work altitude at a corner of four tiles reads at most 4 tiles of zoom 12', async () => {
  const { p, works } = setup();
  p.net.on(ELEVATION, { bytes: plain(800) });
  const r = await works.run('altitude', view({ lat: 46.55886, lon: 7.91016 }));
  assert.ok(r.tilesRead.length >= 1 && r.tilesRead.length <= 4, r.tilesRead.join());
  assert.ok(r.tilesRead.every((id) => id.startsWith('12/')));
});

test('the work horizon: computed in a worker once for its tiles, then measured; the tiles of the cold run', async () => {
  const { p, works } = setup({ cores: 4 });
  p.net.on(ELEVATION, { bytes: plain(500) });
  const cold = await works.run('horizon', view());
  assert.ok(cold.tilesRead.length > 1, cold.tilesRead.join());
  assert.ok(cold.tilesRead.some((id) => id.startsWith('14/')));
  assert.ok(Number.isFinite(cold.ms) && cold.ms > 0);
  const requests = p.net.log.length;
  assert.equal(new Set(elevationRequests(p)).size, requests); // each tile requested once
  const warm = await works.run('horizon', view());
  assert.equal(p.net.log.length, requests); // its tiles are in memory
  assert.deepEqual(new Set(warm.tilesRead), new Set(cold.tilesRead));
  // one worker kept the tiles: every job went to the first
  assert.equal(p.workers.spawned.length, 1);
});

test('the work horizon with its tiles unavailable ends without a horizon; after the servers recover it reads them', async () => {
  const { p, works } = setup();
  p.net.on(ELEVATION, { status: 500 });
  const failing = await works.run('horizon', view());
  assert.ok(failing.tilesRead.length >= 1);
  const asked = p.net.log.length;
  p.net.on(ELEVATION, { bytes: plain(500) });
  const recovered = await works.run('horizon', view());
  assert.ok(p.net.log.length > asked);
  assert.ok(recovered.tilesRead.length > failing.tilesRead.length);
});

test('the other works are passed on to their modules', async () => {
  const { p, works } = setup();
  // The work periods is package 26's (works-periods.ts): the horizon first, then the periods alone.
  p.net.on(ELEVATION, { bytes: plain(500) });
  const periods = await works.run('periods', view());
  assert.ok(periods.ms >= 0 && periods.tilesRead.length >= 1, `${periods.ms} ms, ${periods.tilesRead.length} tiles`);
  // the overlay's works are works-overlay.ts's (package 27): one step at night reads no tile
  const before = p.net.log.length;
  const night = await works.run('overlay', view(INTERLAKEN, Date.UTC(2025, 11, 21, 1, 0)));
  assert.deepEqual(night.tilesRead, []);
  assert.equal(p.net.log.length, before);
});
