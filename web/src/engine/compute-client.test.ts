import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import encodeWebp, { init as initWebpEncoder } from '@jsquash/webp/encode.js';
import { altitudeTiles } from '../core/terrain.ts';
import { tileId } from '../core/types.ts';
import type { FakeWorker } from '../platform/testing.ts';
import type { ToWorker } from './compute-api.ts';
import { type JobReport, poolSize, WEBP_WASM_URL, webpModule } from './compute-client.ts';
import {
  ELEVATION,
  elevationRequests,
  engineFixture,
  INTERLAKEN,
  plain,
  rows,
  textDecoder,
  tileUrl,
} from './engine-fixture.test.ts';

const ALT_TILE = altitudeTiles(INTERLAKEN)[0]!;
const runs = (w: FakeWorker): ToWorker[] => (w.received as ToWorker[]).filter((m) => m.type === 'run');

test('the fixture decodes its tiles to Terrarium heights', async () => {
  const d = textDecoder();
  const { rgba } = await d.decode(rows(500, 800));
  const h = (i: number): number =>
    (rgba[i] as number) * 256 + (rgba[i + 1] as number) + (rgba[i + 2] as number) / 256 - 32768;
  assert.equal(h(0), 500);
  assert.equal(h(511 * 512 * 4), 800);
  await assert.rejects(d.decode(new Uint8Array([1, 2])), /not a tile/);
});

test('the pool holds half the cores, 1 to 3 (D8 decision 14); workers start only when a job needs one', async () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7, 8, 16].map(poolSize), [1, 1, 1, 2, 3, 3, 3, 3]);
  const { p, ctx } = engineFixture({ cores: 8 });
  await p.settle();
  assert.equal(p.workers.spawned.length, 0);
  p.net.on(ELEVATION, { bytes: plain(500) });
  await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  assert.equal(p.workers.spawned.length, 1);
});

test('the protocol: init with the module, run, need, tiles, done; the altitude of a plain', async () => {
  const { p, ctx } = engineFixture();
  p.net.on(ELEVATION, { bytes: plain(1234.5) });
  const h = await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  assert.equal(h, 1234.5);
  const w = p.workers.spawned[0]!;
  assert.deepEqual(
    (w.received as ToWorker[]).map((m) => m.type),
    ['run', 'init', 'tiles'],
  );
  const tiles = (w.received as ToWorker[])[2] as Extract<ToWorker, { type: 'tiles' }>;
  assert.equal(tiles.tiles.length, 1);
  assert.equal(tiles.tiles[0]!.kind, 'bytes');
  assert.deepEqual(elevationRequests(p), [tileId(ALT_TILE)]);
  assert.equal(p.net.log[0]!.url, tileUrl(ALT_TILE));
});

test('a tile in the worker is not asked for again; a report gives the tiles read, their sources and the work', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  p.net.on(ELEVATION, { bytes: plain(500) });
  const reports: JobReport[] = [];
  const onReport = (r: JobReport): void => {
    reports.push(r);
  };
  await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude', onReport });
  await ctx.compute.run('altitude', { p: { lat: 46.687, lon: 7.864 } }, { purpose: 'altitude', onReport });
  assert.equal(p.net.log.length, 1);
  assert.equal((p.workers.spawned[0]!.received as ToWorker[]).filter((m) => m.type === 'tiles').length, 1);
  assert.deepEqual(reports[0]!.tilesRead, [tileId(ALT_TILE)]);
  assert.deepEqual(reports[0]!.counts, { network: 1, storage: 0, memory: 0, unavailable: 0 });
  assert.deepEqual(reports[1]!.counts, { network: 0, storage: 0, memory: 1, unavailable: 0 });
  for (const r of reports) {
    assert.ok(r.workMs >= 0 && r.workMs <= r.totalMs + 1, `${r.workMs} of ${r.totalMs}`);
    assert.equal(r.job, 'altitude');
  }
});

test('the busy token is released while a job waits for tiles that a server holds, and taken again with them', async () => {
  const { p, ctx } = engineFixture();
  let settled = false;
  const job = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' }).then((h) => {
    settled = true;
    return h;
  });
  await p.settle(); // resolves only when nothing is busy: the worker waits for the held tile
  assert.equal(settled, false);
  assert.equal(p.busy.count(), 0);
  assert.equal(p.net.inProgress().length, 1);
  const labels: string[][] = [];
  const off = p.busy.onChange(() => labels.push(p.busy.labels()));
  p.net.inProgress()[0]!.answer({ bytes: plain(700) });
  assert.equal(await job, 700);
  off();
  assert.ok(
    labels.some((l) => l.includes('compute altitude')),
    JSON.stringify(labels),
  );
  assert.equal(p.busy.count(), 0);
});

test('a tile that two jobs need at the same time is requested once (NETW-3)', async () => {
  const { p, ctx } = engineFixture({ cores: 4 });
  p.net.on(ELEVATION, { bytes: plain(500), afterMs: 1000 });
  const a = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  const b = ctx.compute.run('altitude', { p: { lat: 46.687, lon: 7.864 } }, { purpose: 'horizon' });
  await p.run(1000);
  assert.deepEqual(await Promise.all([a, b]), [500, 500]);
  assert.equal(p.workers.spawned.length, 2);
  assert.deepEqual(elevationRequests(p), [tileId(ALT_TILE)]);
});

test('jobs wait by priority, then in the order of their calls; a job goes to the first free worker', async () => {
  const { p, ctx } = engineFixture({ cores: 2 });
  const order: number[] = [];
  const job = (lat: number, priority?: number): Promise<number> =>
    ctx.compute
      .run(
        'altitude',
        { p: { lat, lon: 7.8632 } },
        priority === undefined ? { purpose: 'altitude' } : { purpose: 'altitude', priority },
      )
      .then((h) => {
        order.push(lat);
        return h;
      });
  const first = job(46.6863); // holds the only worker while its tile is held
  await p.settle();
  const later = [job(46.1), job(46.2, 5), job(46.3), job(46.4, 5)];
  await p.settle();
  p.net.on(ELEVATION, { bytes: plain(500) });
  p.net.inProgress()[0]!.answer({ bytes: plain(500) });
  await Promise.all([first, ...later]);
  assert.deepEqual(order, [46.6863, 46.2, 46.4, 46.1, 46.3]);
  assert.equal(p.workers.spawned.length, 1);
  assert.equal(runs(p.workers.spawned[0]!).length, 5);
});

test('freeWorkers: the workers that would take a job at once, started or not, less the jobs that wait', async () => {
  const { p, ctx } = engineFixture({ cores: 4 });
  assert.equal(ctx.compute.freeWorkers?.(), 2, 'none started yet');
  const first = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  await p.settle(); // waits for its held tile
  assert.equal(ctx.compute.freeWorkers?.(), 1);
  const second = ctx.compute.run('altitude', { p: { lat: 46.1, lon: 7.8632 } }, { purpose: 'altitude' });
  await p.settle();
  assert.equal(ctx.compute.freeWorkers?.(), 0);
  const third = ctx.compute.run('altitude', { p: { lat: 46.2, lon: 7.8632 } }, { purpose: 'altitude' });
  assert.equal(ctx.compute.freeWorkers?.(), 0, 'a job waits for a worker');
  p.net.on(ELEVATION, { bytes: plain(500) });
  for (const r of p.net.inProgress()) r.answer({ bytes: plain(500) });
  assert.deepEqual(await Promise.all([first, second, third]), [500, 500, 500]);
  await p.settle();
  assert.equal(ctx.compute.freeWorkers?.(), 2);
});

test('cancel: the job rejects at once with the reason; its worker ends it and takes the next; the tile is asked for again', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  const controller = new AbortController();
  const cancelled = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude', signal: controller.signal });
  await p.settle();
  assert.equal(p.net.inProgress().length, 1);
  const reason = new Error('the camera moved');
  controller.abort(reason);
  await assert.rejects(cancelled, (e) => e === reason);
  const next = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  await p.settle();
  const w = p.workers.spawned[0]!;
  assert.deepEqual(
    (w.received as ToWorker[]).map((m) => m.type),
    ['run', 'init', 'cancel', 'run'],
  );
  // the held request is still the one in progress: the store asks once; its answer serves the next job
  assert.equal(p.net.inProgress().length, 1);
  p.net.inProgress()[0]!.answer({ bytes: plain(600) });
  assert.equal(await next, 600);
  assert.equal(p.workers.spawned.length, 1);
});

test('a job aborted before it starts never reaches a worker', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  const controller = new AbortController();
  controller.abort(new Error('gone'));
  await assert.rejects(
    ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude', signal: controller.signal }),
    /gone/,
  );
  const holder = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  const c2 = new AbortController();
  const queued = ctx.compute.run('altitude', { p: { lat: 46, lon: 8 } }, { purpose: 'altitude', signal: c2.signal });
  await p.settle();
  c2.abort(new Error('queued and gone'));
  await assert.rejects(queued, /queued and gone/);
  p.net.inProgress()[0]!.answer({ bytes: plain(1) });
  assert.equal(await holder, 1);
  assert.equal(runs(p.workers.spawned[0]!).length, 1);
});

test('a worker that fails is replaced and its job fails', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  const job = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  await p.settle();
  p.workers.spawned[0]!.raise('out of memory');
  await assert.rejects(job, /out of memory/);
  assert.equal(p.workers.spawned[0]!.terminated, true);
  assert.equal(p.busy.count(), 0);
  // the request of the failed job is still in progress: its answer serves the next job
  const next = ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' });
  await p.settle();
  p.net.inProgress()[0]!.answer({ bytes: plain(321) });
  assert.equal(await next, 321);
  assert.equal(p.workers.spawned.length, 2);
  assert.equal(elevationRequests(p).length, 1);
});

test('a job whose computation throws fails with its message, and the worker goes on', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  p.net.on(ELEVATION, { bytes: plain(10) });
  await assert.rejects(
    ctx.compute.run(
      'overlayStep',
      // A grid that is not one: the computation itself throws (the overlay is no stub any more).
      { grid: null as never, t: 0 },
      { purpose: 'overlay' },
    ),
    /the job overlayStep failed: .+/,
  );
  assert.equal(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' }), 10);
  assert.equal(p.workers.spawned.length, 1);
});

test('a failed tile is unknown; it is not requested again until renew, then it is (NETW-8)', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  p.net.on(ELEVATION, { status: 500 });
  assert.ok(Number.isNaN(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' })));
  assert.ok(Number.isNaN(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' })));
  assert.equal(elevationRequests(p).length, 1);
  // the worker holds the failed tile: the second job did not ask for it
  const tilesMessages = (): number =>
    (p.workers.spawned[0]!.received as ToWorker[]).filter((m) => m.type === 'tiles').length;
  assert.equal(tilesMessages(), 1);
  p.net.on(ELEVATION, { bytes: plain(900) });
  ctx.compute.renew();
  assert.equal(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' }), 900);
  assert.equal(elevationRequests(p).length, 2);
  assert.equal(tilesMessages(), 2);
});

test('a renew that comes while a job runs takes effect when the job has ended', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  p.net.on(ELEVATION, { status: 500 });
  assert.ok(Number.isNaN(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' })));
  // a job on another tile waits for its answer; meanwhile the need changes
  const other = ctx.compute.run('altitude', { p: { lat: 46.2, lon: 7.1 } }, { purpose: 'altitude' });
  p.net.on(ELEVATION, { bytes: plain(77), afterMs: 100 });
  await p.settle();
  ctx.compute.renew();
  await p.run(100);
  assert.equal(await other, 77);
  p.net.on(ELEVATION, { bytes: plain(78) });
  assert.equal(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' }), 78);
});

test("the network's return lets failed tiles be asked for again (NETW-8)", async () => {
  const { p, ctx } = engineFixture({ cores: 1, env: { online: false } });
  p.net.on(ELEVATION, { fail: true }); // offline: every request fails at once
  assert.ok(Number.isNaN(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' })));
  p.net.on(ELEVATION, { bytes: plain(42) });
  p.env.set({ online: true });
  await p.settle();
  assert.equal(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' }), 42);
});

test('a horizon job of the purpose horizon sets the Horizon timing and tile lines (CFG-4)', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  p.net.on(ELEVATION, { bytes: plain(500) });
  const h = await ctx.compute.run('horizon', { p: INTERLAKEN }, { purpose: 'horizon' });
  assert.equal(h.angles.length, 1440);
  assert.ok(h.angles[0]! < 0, `${h.angles[0]}`); // a plain: the terrain falls away below the level
  const lines = ctx.stats.lines.value;
  assert.match(lines.get('Horizon') ?? '', /^\d+(\.\d)? ms \(tiles \d+(\.\d)? ms\)$/);
  const first = /network (\d+), storage 0, memory (\d+), unavailable 0/.exec(lines.get('Horizon tiles') ?? '');
  assert.ok(first && Number(first[1]) > 0, lines.get('Horizon tiles'));
  await ctx.compute.run('horizon', { p: INTERLAKEN }, { purpose: 'horizon' });
  const again = /network 0, storage 0, memory (\d+), unavailable 0/.exec(
    ctx.stats.lines.value.get('Horizon tiles') ?? '',
  );
  assert.ok(again && Number(again[1]) > 0, ctx.stats.lines.value.get('Horizon tiles'));
});

test('failed tiles of a horizon are counted as unavailable', async () => {
  const { p, ctx } = engineFixture({ cores: 1 });
  p.net.on(ELEVATION, { status: 500 });
  const h = await ctx.compute.run('horizon', { p: INTERLAKEN }, { purpose: 'horizon' });
  assert.ok(h.angles.every(Number.isNaN)); // TERR-5: no ground height, no horizon
  assert.match(ctx.stats.lines.value.get('Horizon tiles') ?? '', /network 0, storage 0, memory 0, unavailable [1-9]/);
});

test("the decoder's module is the website's own asset, loaded once per page", async () => {
  assert.match(WEBP_WASM_URL, /\/@jsquash\/webp\/codec\/dec\/webp_dec\.wasm$/);
  const { p } = engineFixture();
  const a = webpModule(p);
  const b = webpModule(p);
  assert.equal(a, b);
  assert.equal(await a, p.env.wasmModule);
});

test('with the real decoder: a worker decodes a lossless WebP tile of Terrarium heights (TERR-1)', async () => {
  const wasmFile = (name: string): Uint8Array<ArrayBuffer> =>
    new Uint8Array(readFileSync(fileURLToPath(import.meta.resolve(`@jsquash/webp/codec/${name}`))));
  await (initWebpEncoder as unknown as (m: WebAssembly.Module) => Promise<unknown>)(
    new WebAssembly.Module(wasmFile('enc/webp_enc.wasm')),
  );
  const rgba = new Uint8ClampedArray(512 * 512 * 4);
  const v = Math.round((2042.25 + 32768) * 256);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = v >> 16;
    rgba[i + 1] = (v >> 8) & 0xff;
    rgba[i + 2] = v & 0xff;
    rgba[i + 3] = 255;
  }
  const tile = new Uint8Array(
    await encodeWebp({ data: rgba, width: 512, height: 512, colorSpace: 'srgb' }, { lossless: 1, exact: 1 }),
  );
  const { p, ctx } = engineFixture({ realDecoder: true });
  p.env.wasmModule = new WebAssembly.Module(wasmFile('dec/webp_dec.wasm'));
  p.net.on(ELEVATION, { bytes: tile });
  assert.equal(await ctx.compute.run('altitude', { p: INTERLAKEN }, { purpose: 'altitude' }), 2042.25);
});
