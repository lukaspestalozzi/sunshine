import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import type { RawTile } from '../core/terrain.ts';
import type { TileKey } from '../core/types.ts';
import { createFakePlatform, DEFAULT_START, type FakePlatform } from '../platform/testing.ts';
import { createConnectivity } from './connectivity.ts';
import { createElevationStore, type ElevationStore, memoryText } from './elevation.ts';
import { createRequestScheduler } from './scheduler.ts';

const S0 = DEFAULT_START;

function setup(opts: { maxBytes?: number } = {}): { p: FakePlatform; store: ElevationStore } {
  const p = createFakePlatform();
  const ctx = { platform: p } as Record<string, unknown>;
  ctx.connectivity = createConnectivity(ctx as unknown as AppContext);
  ctx.scheduler = createRequestScheduler(ctx as unknown as AppContext);
  const store = createElevationStore(ctx as unknown as AppContext, opts);
  return { p, store };
}

const k = (x: number, y = 1445, z = 12): TileKey => ({ z, x, y });
const url = (t: TileKey): string => `https://tiles.mapterhorn.com/${t.z}/${t.x}/${t.y}.webp`;
const count = (p: FakePlatform, t: TileKey): number => p.net.log.filter((e) => e.url === url(t)).length;
const body = (n: number, size = 4): Uint8Array => new Uint8Array(size).fill(n);

test('a tile is requested at its Mapterhorn address and its raw bytes are given', async () => {
  const { p, store } = setup();
  p.net.on(url(k(2137)), { bytes: body(7) });
  const tiles = await store.get([k(2137)], 'altitude');
  assert.deepEqual(tiles, [{ kind: 'bytes', bytes: body(7) }]);
  assert.equal(p.net.log[0]!.url, 'https://tiles.mapterhorn.com/12/2137/1445.webp');
  assert.equal(p.net.log[0]!.cache, 'default');
});

test('a tile that several needs ask for at the same time is requested once (NETW-3)', async () => {
  const { p, store } = setup();
  p.net.on(() => true, { bytes: body(1), afterMs: 2000 });
  const a = store.get([k(1), k(2)], 'altitude');
  const b = store.get([k(2), k(3)], 'horizon');
  const c = store.get([k(1), k(2), k(3)], 'overlay');
  await p.run(2000);
  const [ta, tb, tc] = await Promise.all([a, b, c]);
  assert.equal(p.net.log.length, 3);
  for (const t of [...ta, ...tb, ...tc]) assert.equal(t.kind, 'bytes');
});

test('a tile in memory is given without a request, in order with the others', async () => {
  const { p, store } = setup();
  p.net.on(() => true, { bytes: body(1) });
  p.net.on(url(k(5)), { status: 404 });
  await store.get([k(1)], 'altitude');
  const tiles = await store.get([k(5), k(1)], 'horizon');
  assert.deepEqual(
    tiles.map((t) => t.kind),
    ['not-published', 'bytes'],
  );
  assert.equal(count(p, k(1)), 1);
});

test('each caller gets its own copy of the bytes: one may transfer or change them', async () => {
  const { p, store } = setup();
  p.net.on(() => true, { bytes: body(9) });
  const [a] = await store.get([k(1)], 'altitude');
  const [b] = await store.get([k(1)], 'horizon');
  assert.ok(a?.kind === 'bytes' && b?.kind === 'bytes');
  a.bytes.fill(0);
  const [c] = await store.get([k(1)], 'overlay');
  assert.deepEqual(c, { kind: 'bytes', bytes: body(9) });
  assert.equal(count(p, k(1)), 1);
});

test('a 404 is not published (TERR-2), at every zoom, and is not asked again', async () => {
  const { p, store } = setup();
  p.net.on(() => true, { status: 404 });
  for (const z of [10, 12, 13, 14]) {
    assert.deepEqual(await store.get([k(1, 1, z)], 'horizon'), [{ kind: 'not-published' }]);
  }
  store.renew();
  await store.get([k(1, 1, 14)], 'horizon');
  assert.equal(count(p, k(1, 1, 14)), 1);
});

for (const [what, answer] of [
  ['HTTP 401', { status: 401 }],
  ['HTTP 429', { status: 429 }],
  ['HTTP 500', { status: 500 }],
  ['a network error', { fail: true }],
] as const) {
  test(`${what} makes the tile unavailable; it is not asked again until renew (NETW-6, NETW-8)`, async () => {
    const { p, store } = setup();
    p.net.on(() => true, answer);
    assert.deepEqual(await store.get([k(1)], 'altitude'), [{ kind: 'failed' }]);
    await p.run(300_000);
    assert.deepEqual(await store.get([k(1)], 'horizon'), [{ kind: 'failed' }]);
    assert.equal(count(p, k(1)), 1);
    store.renew();
    await p.run(5000); // past a pause that a 429 started
    p.net.on(() => true, { bytes: body(3) });
    assert.deepEqual(await store.get([k(1)], 'altitude'), [{ kind: 'bytes', bytes: body(3) }]);
    assert.equal(count(p, k(1)), 2);
  });
}

test('a tile that sends nothing for 20 s is unavailable', async () => {
  const { p, store } = setup();
  let result: RawTile[] | null = null;
  void store.get([k(1)], 'altitude').then((t) => {
    result = t;
  });
  await p.run(19_999);
  assert.equal(result, null);
  await p.run(1);
  assert.deepEqual(result, [{ kind: 'failed' }]);
});

test('failed tiles are asked again when the network returns', async () => {
  const { p, store } = setup();
  p.net.on(() => true, { fail: true });
  p.env.set({ online: false });
  assert.deepEqual(await store.get([k(1)], 'altitude'), [{ kind: 'failed' }]);
  await store.get([k(1)], 'altitude');
  assert.equal(count(p, k(1)), 1);
  p.net.on(() => true, { bytes: body(2) });
  p.env.set({ online: true });
  assert.deepEqual(await store.get([k(1)], 'altitude'), [{ kind: 'bytes', bytes: body(2) }]);
  assert.equal(count(p, k(1)), 2);
});

test('raw bytes are kept within the bound, the least recently used out first', async () => {
  const { p, store } = setup({ maxBytes: 10 });
  p.net.on(() => true, { bytes: body(1, 4) });
  await store.get([k(1)], 'overlay');
  await store.get([k(2)], 'overlay');
  await store.get([k(1)], 'overlay'); // 1 is now the most recent
  await store.get([k(3)], 'overlay'); // 12 bytes: 2 goes
  assert.equal(count(p, k(1)), 1);
  await store.get([k(1), k(3)], 'overlay');
  assert.equal(count(p, k(1)), 1);
  assert.equal(count(p, k(3)), 1);
  await store.get([k(2)], 'overlay');
  assert.equal(count(p, k(2)), 2);
});

test('a cancelled need drops its waiting requests unsent; a request in progress goes on and is kept', async () => {
  const { p, store } = setup();
  // Five in progress, held by the server; the rest wait for a place.
  const held = Array.from({ length: 5 }, (_, i) => k(100 + i));
  p.net.on(() => true, { bytes: body(4) });
  for (const t of held) p.net.on(url(t), { hold: true });
  void store.get(held, 'overlay');
  const waiting = store.get([k(1), k(2)], 'overlay');
  await p.settle();
  assert.equal(p.net.log.length, 5);
  store.cancel('overlay');
  p.net.requests[0]!.answer({ bytes: body(4) });
  await p.settle();
  assert.equal(p.net.log.length, 5, 'nothing more is sent');
  assert.deepEqual(await waiting, [{ kind: 'failed' }, { kind: 'failed' }]);
  // The dropped tiles never failed: a later need asks for them.
  assert.equal((await store.get([k(1)], 'altitude'))[0]?.kind, 'bytes');
  assert.equal(count(p, k(1)), 1);
  // The answered one is in memory.
  assert.equal((await store.get([held[0]!], 'altitude'))[0]?.kind, 'bytes');
  assert.equal(count(p, held[0]!), 1);
});

test('cancelling one purpose keeps the requests that another purpose still needs', async () => {
  const { p, store } = setup();
  p.net.on(() => true, { bytes: body(4) });
  for (let i = 0; i < 5; i++) p.net.on(url(k(100 + i)), { hold: true });
  void store.get(
    [100, 101, 102, 103, 104].map((x) => k(x)),
    'overlay',
  );
  const overlay = store.get([k(1)], 'overlay');
  const horizon = store.get([k(1)], 'horizon');
  store.cancel('overlay');
  p.net.requests[0]!.answer({ bytes: body(4) });
  await p.settle();
  assert.equal(count(p, k(1)), 1);
  assert.equal((await horizon)[0]?.kind, 'bytes');
  assert.equal((await overlay)[0]?.kind, 'bytes');
});

test('the altitude goes before the horizon, the horizon before the overlay', async () => {
  const { p, store } = setup();
  for (let i = 0; i < 5; i++) p.net.on(url(k(100 + i)), { hold: true });
  void store.get(
    [100, 101, 102, 103, 104].map((x) => k(x)),
    'overlay',
  );
  void store.get([k(1)], 'overlay');
  void store.get([k(2)], 'horizon');
  void store.get([k(3)], 'altitude');
  await p.settle();
  for (let i = 0; i < 3; i++) {
    p.net.requests[i]!.answer({ bytes: body(1) });
    await p.settle();
  }
  assert.deepEqual(
    p.net.log.slice(5).map((e) => e.url),
    [url(k(3)), url(k(2)), url(k(1))],
  );
  assert.ok(p.net.log.every((e) => e.sentAt === S0));
});

test('CFG-4: the debug line Memory gives the bytes and the tiles held, from the launch on', async () => {
  const p = createFakePlatform();
  const lines = new Map<string, string>();
  const ctx = {
    platform: p,
    stats: { setLine: (group: string, label: string, value: string) => lines.set(`${group} ${label}`, value) },
  } as Record<string, unknown>;
  ctx.connectivity = createConnectivity(ctx as unknown as AppContext);
  ctx.scheduler = createRequestScheduler(ctx as unknown as AppContext);
  const store = createElevationStore(ctx as unknown as AppContext, { maxBytes: 3 * 1024 * 1024 });
  assert.equal(lines.get('tiles Memory'), '0.0 MiB in 0 elevation tiles');
  p.net.on(() => true, { bytes: new Uint8Array(1024 * 1024) });
  await store.get([k(1)], 'horizon');
  assert.equal(lines.get('tiles Memory'), '1.0 MiB in 1 elevation tile');
  await store.get([k(2), k(3), k(4)], 'horizon');
  // The bound keeps 3 of the 4 tiles.
  assert.equal(lines.get('tiles Memory'), '3.0 MiB in 3 elevation tiles');
  assert.equal(memoryText(1572864, 2), '1.5 MiB in 2 elevation tiles');
});
