import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import type { TileKey } from '../core/types.ts';
import { createFakePlatform, DEFAULT_START, type FakeAnswer, type FakePlatform } from '../platform/testing.ts';
import { createConnectivity } from './connectivity.ts';
import { createMapTileLoader, type MapTileLoader, READY_KEPT } from './maptiles.ts';
import { createRequestScheduler, type RequestScheduler } from './scheduler.ts';

const S0 = DEFAULT_START;
const PNG = new Uint8Array([137, 80, 78, 71]);

function setup(online = true): { p: FakePlatform; tiles: MapTileLoader; scheduler: RequestScheduler } {
  const p = createFakePlatform({ env: { online } });
  const ctx = { platform: p } as Record<string, unknown>;
  ctx.connectivity = createConnectivity(ctx as unknown as AppContext);
  const scheduler = createRequestScheduler(ctx as unknown as AppContext);
  ctx.scheduler = scheduler;
  const tiles = createMapTileLoader(ctx as unknown as AppContext);
  return { p, tiles, scheduler };
}

const k = (x: number, y = 2891, z = 13): TileKey => ({ z, x, y });
const url = (t: TileKey): string => `https://tile.opentopomap.org/${t.z}/${t.x}/${t.y}.png`;
/** The instants, relative to the start, at which a tile was requested. */
const sent = (p: FakePlatform, t: TileKey): number[] =>
  p.net.log.filter((e) => e.url === url(t)).map((e) => e.sentAt - S0);
const gaps = (at: number[]): number[] => at.slice(1).map((t, i) => t - at[i]!);

test('a wanted tile is requested at its OpenTopoMap address, loads, then is ready', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { bytes: PNG, afterMs: 500, headers: { 'Content-Type': 'image/png' } });
  tiles.want([k(4274)]);
  assert.equal(tiles.get(k(4274)).status, 'loading');
  assert.deepEqual(
    p.net.log.map((e) => [e.url, e.cache]),
    [['https://tile.opentopomap.org/13/4274/2891.png', 'default']],
  );
  const before = tiles.version.value;
  await p.run(500);
  const tile = tiles.get(k(4274));
  assert.equal(tile.status, 'ready');
  assert.ok(tile.status === 'ready' && tile.image.width === 256);
  assert.ok(tiles.version.value > before);
});

test('the tiles are requested in the order the view gives them, once each however often it wants them', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { hold: true });
  const keys = Array.from({ length: 25 }, (_, i) => k(i));
  tiles.want(keys);
  tiles.want(keys);
  await p.settle();
  assert.equal(p.net.log.length, 20);
  for (const r of p.net.requests.slice(0, 5)) r.answer({ bytes: PNG });
  await p.settle();
  assert.deepEqual(
    p.net.log.map((e) => e.url),
    keys.map(url),
  );
});

test('a tile that is not published (404) is blank and is not asked again', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { status: 404 });
  tiles.want([k(1)]);
  await p.run(300_000);
  assert.equal(tiles.get(k(1)).status, 'blank');
  tiles.want([]);
  tiles.want([k(1)]);
  await p.run(10_000);
  assert.equal(tiles.get(k(1)).status, 'blank');
  assert.deepEqual(sent(p, k(1)), [0]);
});

const failures: [string, FakeAnswer][] = [
  ['HTTP 403', { status: 403 }],
  ['HTTP 429', { status: 429 }],
  ['HTTP 500', { status: 500 }],
  ['HTTP 503', { status: 503 }],
  ['a network error', { fail: true }],
  ['an unreadable image', { bytes: new Uint8Array(0) }],
];
for (const [what, answer] of failures) {
  test(`${what}: the tile is blank and is asked again after waits of at least 1 s that grow (NETW-8)`, async () => {
    const { p, tiles } = setup();
    p.net.on(() => true, answer);
    tiles.want([k(4274)]);
    await p.settle();
    assert.equal(tiles.get(k(4274)).status, 'blank');
    await p.run(300_000);
    const at = sent(p, k(4274));
    assert.ok(at.length >= 3, `${at.length} requests in 5 min`);
    const g = gaps(at);
    assert.ok(
      g.every((d, i) => d >= 1000 && (i === 0 || d > g[i - 1]!)),
      `gaps ${g.join(', ')}`,
    );
    if (what !== 'HTTP 429') assert.equal(g[0], 1000);
    else assert.equal(g[0], 6000, 'the wait counts from the end of the pause that the 429 started');
    assert.equal(tiles.get(k(4274)).status, 'blank');
  });
}

test('the waits double from 1 s up to 5 min', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { status: 500 });
  tiles.want([k(1)]);
  await p.run(3_600_000);
  const g = gaps(sent(p, k(1)));
  assert.deepEqual(
    g.slice(0, 10),
    [1, 2, 4, 8, 16, 32, 64, 128, 256, 300].map((s) => s * 1000),
  );
  assert.ok(g.slice(9).every((d) => d === 300_000));
});

test('a tile that sends nothing fails after 10 s and is asked for again later, each gap longer', async () => {
  const { p, tiles } = setup();
  tiles.want([k(4274)]);
  await p.run(10_900);
  assert.deepEqual(sent(p, k(4274)), [0]);
  await p.run(120_000);
  const at = sent(p, k(4274));
  assert.ok(at.length >= 2);
  const g = gaps(at);
  assert.ok(
    g.every((d, i) => d >= 11_000 && (i === 0 || d > g[i - 1]!)),
    `gaps ${g.join(', ')}`,
  );
});

test('an answer that takes 9 s is shown without a second request', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { bytes: PNG, afterMs: 9000 });
  tiles.want([k(4274)]);
  await p.run(9500);
  assert.equal(tiles.get(k(4274)).status, 'ready');
  assert.deepEqual(sent(p, k(4274)), [0]);
});

test('an image that is not 256 × 256 px is a failure', async () => {
  const { p, tiles } = setup();
  p.env.decodeImage = () => Promise.resolve({ width: 512, height: 512, close(): void {} } as ImageBitmap);
  p.net.on(() => true, { bytes: PNG });
  tiles.want([k(1)]);
  await p.run(1000);
  assert.equal(tiles.get(k(1)).status, 'blank');
  assert.deepEqual(sent(p, k(1)), [0, 1000]);
});

test('a failed tile becomes ready when a retry succeeds; it stays blank while the retry runs', async () => {
  const { p, tiles } = setup();
  let n = 0;
  p.net.on(
    () => true,
    () => (n++ === 0 ? { status: 500 } : { bytes: PNG, afterMs: 300 }),
  );
  tiles.want([k(1)]);
  await p.run(1000);
  assert.deepEqual(sent(p, k(1)), [0, 1000]);
  assert.equal(tiles.get(k(1)).status, 'blank');
  await p.run(300);
  assert.equal(tiles.get(k(1)).status, 'ready');
});

test('a failed tile that is no longer wanted is not asked again', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { status: 500 });
  tiles.want([k(1), k(2)]);
  await p.run(500);
  tiles.want([k(2)]);
  await p.run(300_000);
  assert.deepEqual(sent(p, k(1)), [0]);
  assert.equal(tiles.get(k(1)).status, 'loading', 'what is not wanted is not known as blank');
});

test('a request for a tile no longer wanted is cancelled, or dropped unsent while it waits', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { hold: true });
  const keys = Array.from({ length: 22 }, (_, i) => k(i));
  tiles.want(keys);
  await p.settle();
  tiles.want([k(0), k(30)]);
  await p.settle();
  assert.equal(p.net.requests[0]!.state, 'in progress');
  assert.ok(p.net.requests.slice(1, 20).every((r) => r.state === 'cancelled'));
  assert.equal(sent(p, k(20)).length, 0);
  assert.equal(sent(p, k(21)).length, 0);
  assert.deepEqual(sent(p, k(30)), [0]);
});

test('a ready tile is kept when the view leaves it, and is ready again without a request', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { bytes: PNG });
  tiles.want([k(1)]);
  await p.settle();
  tiles.want([k(2)]);
  await p.settle();
  assert.equal(tiles.get(k(1)).status, 'ready');
  const v = tiles.version.value;
  tiles.want([k(1), k(2)]);
  assert.equal(tiles.get(k(1)).status, 'ready');
  assert.equal(tiles.version.value, v);
  assert.equal(sent(p, k(1)).length, 1);
});

test('the ready tiles kept beyond the wanted ones are bounded, the least recently left out first', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { bytes: PNG });
  for (let i = 0; i <= READY_KEPT; i++) {
    tiles.want([k(i)]);
    await p.run(100); // within the 150 requests in 10 s
  }
  assert.equal(p.net.log.length, READY_KEPT + 1);
  tiles.want([]);
  assert.equal(tiles.get(k(0)).status, 'loading');
  assert.equal(tiles.get(k(1)).status, 'ready');
  assert.equal(tiles.get(k(READY_KEPT)).status, 'ready');
});

test('while offline a failed tile waits for the network; when it returns, it is asked again at once', async () => {
  const { p, tiles } = setup(false);
  p.net.on(() => true, { fail: true });
  tiles.want([k(1), k(2)]);
  await p.run(60_000);
  assert.equal(tiles.get(k(1)).status, 'blank');
  assert.deepEqual(sent(p, k(1)), [0]);
  p.net.on(() => true, { bytes: PNG });
  p.env.set({ online: true });
  await p.settle();
  assert.deepEqual(sent(p, k(1)), [0, 60_000]);
  assert.deepEqual(sent(p, k(2)), [0, 60_000]);
  assert.equal(tiles.get(k(1)).status, 'ready');
  assert.equal(tiles.get(k(2)).status, 'ready');
});

test('when the network returns, failed tiles waiting for a retry are asked at once and their waits start again', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { status: 500 });
  tiles.want([k(1)]);
  await p.run(20_000); // 0, 1, 3, 7, 15: the next at 31
  p.env.set({ online: false });
  p.env.set({ online: true });
  await p.settle();
  await p.run(1000);
  assert.deepEqual(sent(p, k(1)), [0, 1000, 3000, 7000, 15_000, 20_000, 21_000]);
});

test('the version bumps for wanted tiles only', async () => {
  const { p, tiles } = setup();
  p.net.on(() => true, { bytes: PNG, afterMs: 100 });
  tiles.want([k(1)]);
  tiles.want([]);
  const v = tiles.version.value;
  await p.run(1000);
  assert.equal(tiles.version.value, v);
});

test('no request is made while nothing is wanted', async () => {
  const { p, tiles } = setup();
  tiles.want([]);
  await p.run(60_000);
  assert.equal(p.net.log.length, 0);
  assert.equal(tiles.get(k(1)).status, 'loading');
});

test('a tile whose answer is being decoded is not asked again when the network returns', async () => {
  const { p, tiles } = setup();
  let finish: (image: ImageBitmap) => void = () => {};
  p.env.decodeImage = () =>
    new Promise<ImageBitmap>((resolve) => {
      finish = resolve;
    });
  let n = 0;
  p.net.on(
    () => true,
    () => (n++ === 0 ? { status: 500 } : { bytes: PNG }),
  );
  tiles.want([k(1)]);
  await p.run(1000);
  assert.deepEqual(sent(p, k(1)), [0, 1000]);
  p.env.set({ online: false });
  p.env.set({ online: true });
  await p.settle();
  assert.deepEqual(sent(p, k(1)), [0, 1000]);
  finish({ width: 256, height: 256, close(): void {} } as ImageBitmap);
  await p.settle();
  assert.equal(tiles.get(k(1)).status, 'ready');
});
