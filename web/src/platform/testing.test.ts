import assert from 'node:assert/strict';
import { test } from 'node:test';
import { harnessOf } from './index.ts';
import { createFakePlatform, DEFAULT_START } from './testing.ts';
import { NetError } from './types.ts';

const S0 = DEFAULT_START;

// --- the clock ---

test('S starts at 2025-12-21 12:00 in Zurich unless a start or a seed says otherwise', () => {
  assert.equal(new Date(createFakePlatform().clock.now()).toISOString(), '2025-12-21T11:00:00.000Z');
  assert.equal(createFakePlatform({ start: 5 }).clock.now(), 5);
  const seeded = createFakePlatform({ seed: { start: 9, mode: 'works' } });
  assert.equal(seeded.clock.now(), 9);
  assert.deepEqual(seeded.seed, {
    version: 1,
    start: 9,
    mode: 'works',
    horizons: [],
    sun: null,
    recordOverlayColours: false,
  });
  assert.equal(createFakePlatform().seed, null);
  assert.ok(harnessOf(createFakePlatform()), 'the hook can be installed on it');
});

test('advance moves S in this task and fires what becomes due, in order, each at its instant', () => {
  const p = createFakePlatform();
  const fired: [string, number][] = [];
  const at = (name: string) => (): void => void fired.push([name, p.clock.now() - S0]);
  p.clock.setTimeout(at('b'), 200);
  p.clock.setTimeout(at('a'), 100);
  p.clock.setTimeout(() => {
    at('chain')();
    p.clock.setTimeout(at('chained'), 50);
    p.clock.setTimeout(at('no delay'), 0);
  }, 150);
  p.clock.setTimeout(at('beyond'), 301);
  p.advance(300);
  assert.deepEqual(fired, [
    ['a', 100],
    ['chain', 150],
    ['no delay', 150],
    ['b', 200],
    ['chained', 200],
  ]);
  assert.equal(p.clock.now(), S0 + 300);
  p.advance(1);
  assert.equal(fired.at(-1)?.[0], 'beyond');
});

test('run moves S instant by instant and lets promises go on at each', async () => {
  const p = createFakePlatform();
  const seen: [string, number][] = [];
  const wait = (ms: number): Promise<void> => new Promise((resolve) => p.clock.setTimeout(resolve, ms));
  void (async () => {
    await wait(100);
    seen.push(['first', p.clock.now() - S0]);
    await wait(100);
    seen.push(['second', p.clock.now() - S0]);
    await p.busy.during('decode', new Promise<void>((resolve) => setTimeout(resolve, 5)));
    await wait(100);
    seen.push(['third', p.clock.now() - S0]);
  })();
  await p.run(1000);
  assert.deepEqual(seen, [
    ['first', 100],
    ['second', 200],
    ['third', 300],
  ]);
  assert.equal(p.clock.now(), S0 + 1000);
});

test('settle waits for busy work, due timers and frames without moving S', async () => {
  const p = createFakePlatform();
  const done: string[] = [];
  void p.busy.during('work', new Promise<void>((resolve) => setTimeout(resolve, 10))).then(() => done.push('work'));
  p.clock.setTimeout(() => done.push('timer'), 0);
  p.frames.request(() => done.push('frame'));
  p.frames.request(() => done.push('same frame'));
  p.clock.setTimeout(() => done.push('future'), 1);
  await p.settle();
  assert.deepEqual(done.sort(), ['frame', 'same frame', 'timer', 'work']);
  assert.equal(p.frames.count, 1);
  assert.equal(p.clock.now(), S0);
});

// --- the network ---

test('net: a request without a rule stays in progress until the test answers it', async () => {
  const p = createFakePlatform();
  let progress = 0;
  const pending = p.net.get('https://tiles.example/1', { cache: 'no-cache', onProgress: () => progress++ });
  await p.settle();
  assert.equal(p.net.inProgress().length, 1);
  const request = p.net.requests[0]!;
  assert.deepEqual(
    [request.order, request.url, request.cache, request.sentAt, request.state],
    [0, 'https://tiles.example/1', 'no-cache', S0, 'in progress'],
  );
  request.progress();
  p.advance(500);
  request.answer({ status: 200, bytes: new Uint8Array([7]), headers: { ETag: '"a"' } });
  const answer = await pending;
  assert.deepEqual(
    [answer.status, [...answer.bytes], answer.header('etag'), answer.header('ETag'), answer.header('x')],
    [200, [7], '"a"', '"a"', null],
  );
  assert.equal(progress, 2);
  assert.equal(request.state, 'answered');
  assert.deepEqual(p.net.log[0]?.end, { kind: 'answer', at: S0 + 500, status: 200 });
  request.fail();
  assert.equal(request.state, 'answered', 'a request ends once');
});

test('net: rules script answers, delays on S, failures and held requests per address', async () => {
  const p = createFakePlatform();
  p.net.on(/\.png$/, { status: 200, text: 'tile' });
  p.net.on('https://a.example/slow.png', { status: 200, json: { ok: true }, afterMs: 3000 });
  p.net.on((url) => url.includes('/broken/'), { fail: true });
  p.net.on('https://a.example/held', { hold: true });
  p.net.on('https://a.example/by-request', (request) => ({ status: 500 + request.order }));

  assert.equal(new TextDecoder().decode((await p.net.get('https://a.example/1.png')).bytes), 'tile');
  await assert.rejects(
    p.net.get('https://a.example/broken/1.png'),
    (e: unknown) => e instanceof NetError && e.kind === 'network',
  );
  assert.equal((await p.net.get('https://a.example/by-request')).status, 502);

  let slow: number | null = null;
  void p.net.get('https://a.example/slow.png').then((answer) => {
    slow = answer.status;
  });
  void p.net.get('https://a.example/held').catch(() => {});
  await p.run(2999);
  assert.equal(slow, null);
  await p.run(1);
  assert.equal(slow, 200);
  assert.deepEqual(p.net.log[3]?.end, { kind: 'answer', at: S0 + 3000, status: 200 });
  assert.deepEqual(
    p.net.inProgress().map((r) => r.url),
    ['https://a.example/held'],
  );
  assert.deepEqual(
    p.net.requests.map((r) => r.state),
    ['answered', 'failed', 'answered', 'answered', 'in progress'],
  );
});

test('net: an abort cancels a request, also a delayed one; one aborted before it starts is not sent', async () => {
  const p = createFakePlatform();
  p.net.on('https://a.example/slow', { afterMs: 1000 });
  const controller = new AbortController();
  const pending = p.net.get('https://a.example/slow', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, (e: unknown) => e instanceof NetError && e.kind === 'aborted');
  assert.equal(p.net.requests[0]?.state, 'cancelled');
  assert.equal(p.net.log[0]?.end?.kind, 'cancellation');
  assert.equal(p.clock.next(), null, 'the delayed answer is gone');
  await assert.rejects(
    p.net.get('https://a.example/slow', { signal: controller.signal }),
    (e: unknown) => e instanceof NetError && e.kind === 'aborted',
  );
  assert.equal(p.net.requests.length, 1);
});

// --- storage ---

test('kv keeps values in memory; faults can be switched; a refused storage is not available', () => {
  const p = createFakePlatform();
  assert.equal(p.kv.available, true);
  assert.equal(p.kv.set('sunshine.a', '1'), true);
  assert.equal(p.kv.get('sunshine.a'), '1');
  p.kv.failWrites = true;
  assert.equal(p.kv.set('sunshine.a', '2'), false);
  assert.equal(p.kv.remove('sunshine.a'), false);
  p.kv.failReads = true;
  assert.equal(p.kv.get('sunshine.a'), null);
  p.kv.failReads = false;
  p.kv.failWrites = false;
  assert.equal(p.kv.get('sunshine.a'), '1');
  assert.equal(p.kv.remove('sunshine.a'), true);
  assert.equal(p.kv.get('sunshine.a'), null);

  const refused = createFakePlatform({ storageRefused: true });
  assert.equal(refused.kv.available, false);
  assert.equal(refused.kv.set('a', '1'), false);
  assert.equal(refused.kv.get('a'), null);
});

const SCHEMA = {
  name: 'sunshine',
  version: 1,
  stores: [
    { name: 'places', keyPath: 'id', indexes: [{ name: 'words', keyPath: 'words', multiEntry: true }] },
    { name: 'answers', keyPath: 'key', indexes: [] },
  ],
} as const;

test('db behaves as the wrapper of IndexedDB does, busy until each call has answered', async () => {
  const p = createFakePlatform();
  const opening = p.db.open(SCHEMA);
  assert.equal(p.busy.count(), 1);
  const db = (await opening)!;
  assert.equal(p.busy.count(), 0);
  const record = { id: 'N1', words: ['interlaken', 'ost'] };
  assert.equal(await db.put('places', [record, { id: 'N2', words: ['inter'] }, { id: 'N3', words: ['bern'] }]), true);
  record.words.push('changed after the put');
  assert.deepEqual(await db.get('places', 'N1'), { id: 'N1', words: ['interlaken', 'ost'] }, 'values are copies');
  assert.equal(await db.get('places', 'N9'), undefined);
  assert.deepEqual(
    (await db.byIndex<{ id: string }>('places', 'words', 'inter', 10)).map((r) => r.id),
    ['N2', 'N1'],
  );
  assert.deepEqual(
    (await db.byIndex<{ id: string }>('places', 'words', '', 2)).map((r) => r.id),
    ['N3', 'N2'],
  );
  assert.equal(await db.count('places'), 3);
  assert.equal(await db.clear(['places', 'answers']), true);
  assert.equal(await db.count('places'), 0);
});

test('db faults: refused, failing reads, failing writes, a failing clear that removes nothing', async () => {
  const p = createFakePlatform();
  const db = (await p.db.open(SCHEMA))!;
  await db.put('places', [{ id: 'N1', words: ['bern'] }]);
  p.db.failClear = true;
  assert.equal(await db.clear(['places']), false);
  assert.equal(await db.count('places'), 1);
  p.db.failClear = false;
  p.db.failWrites = true;
  assert.equal(await db.put('places', [{ id: 'N2', words: [] }]), false);
  assert.equal(await db.clear(['places']), false);
  p.db.failWrites = false;
  p.db.failReads = true;
  assert.equal(await db.get('places', 'N1'), undefined);
  assert.deepEqual(await db.byIndex('places', 'words', 'b', 5), []);
  assert.equal(await db.count('places'), 0);
  p.db.failReads = false;
  assert.equal(await db.count('places'), 1);
  p.db.refused = true;
  assert.equal(await p.db.open(SCHEMA), null);
  assert.equal(await createFakePlatform({ storageRefused: true }).db.open(SCHEMA), null);
});

test('the storage of one fake platform given to the next acts as a reload', async () => {
  const first = createFakePlatform();
  first.kv.set('sunshine.coordinates', 'lv95');
  await (await first.db.open(SCHEMA))!.put('answers', [{ key: 'bern' }]);
  const second = createFakePlatform({ storage: first.storage });
  assert.equal(second.kv.get('sunshine.coordinates'), 'lv95');
  assert.deepEqual(await (await second.db.open(SCHEMA))!.get('answers', 'bern'), { key: 'bern' });
  assert.equal(createFakePlatform().kv.get('sunshine.coordinates'), null);
});

// --- workers ---

test('workers run the given script in the same thread; messages travel as copies, in later tasks', async () => {
  const p = createFakePlatform({
    cores: 8,
    worker: (reply) => {
      let jobs = 0;
      return (message) => {
        const m = message as { n: number; bytes: Uint8Array };
        jobs++;
        reply({ double: m.n * 2, jobs, length: m.bytes.byteLength });
      };
    },
  });
  assert.equal(p.workers.cores, 8);
  const a = p.workers.spawn();
  const b = p.workers.spawn();
  const fromA: unknown[] = [];
  const fromB: unknown[] = [];
  a.onMessage((m) => fromA.push(m));
  b.onMessage((m) => fromB.push(m));
  const bytes = new Uint8Array(4);
  a.post({ n: 1, bytes }, [bytes.buffer]);
  assert.equal(bytes.byteLength, 0, 'a transferred buffer is gone on this side');
  a.post({ n: 2, bytes: new Uint8Array(2) });
  b.post({ n: 10, bytes: new Uint8Array(0) });
  assert.deepEqual(fromA, [], 'no answer in the posting task');
  await p.settle();
  await p.settle();
  assert.deepEqual(fromA, [
    { double: 2, jobs: 1, length: 4 },
    { double: 4, jobs: 2, length: 2 },
  ]);
  assert.deepEqual(fromB, [{ double: 20, jobs: 1, length: 0 }], 'each worker has its own state');
  assert.equal(p.workers.spawned.length, 2);
  assert.equal(p.workers.spawned[0]?.received.length, 2);

  a.terminate();
  a.post({ n: 3, bytes: new Uint8Array(0) });
  await p.settle();
  assert.equal(fromA.length, 2);
  assert.equal(p.workers.spawned[0]?.terminated, true);

  const errors: string[] = [];
  b.onError?.((m) => errors.push(m));
  p.workers.spawned[1]?.raise('out of memory');
  await p.settle();
  assert.deepEqual(errors, ['out of memory']);
});

test('workers: without a script nothing can be spawned', () => {
  assert.throws(() => createFakePlatform().workers.spawn(), /without a worker/);
});

// --- the environment ---

test('env: the state can be set, and only the listeners of a changed value are told', () => {
  const p = createFakePlatform({ env: { zone: 'Asia/Kolkata' } });
  assert.deepEqual(
    [p.env.online(), p.env.visible(), p.env.zone(), p.env.reducedMotion()],
    [true, true, 'Asia/Kolkata', false],
  );
  const seen: string[] = [];
  p.env.onOnline((v) => seen.push(`online ${v}`));
  p.env.onVisible((v) => seen.push(`visible ${v}`));
  p.env.onReducedMotion((v) => seen.push(`reduced ${v}`));
  p.env.set({ online: false, zone: 'Europe/Zurich' });
  p.env.set({ online: false, visible: false });
  p.env.set({ reducedMotion: true, online: true });
  assert.deepEqual(seen, ['online false', 'visible false', 'online true', 'reduced true']);
  assert.equal(p.env.zone(), 'Europe/Zurich');
});

test('env: positions and errors reach the running watches; the permission can be set', async () => {
  const p = createFakePlatform();
  const fixes: GeolocationPosition[] = [];
  const errors: number[] = [];
  const watch = p.env.watchPosition(
    { enableHighAccuracy: true },
    (f) => fixes.push(f),
    (e) => errors.push(e.code),
  );
  assert.deepEqual(p.env.geo.watches[0]?.options, { enableHighAccuracy: true });
  p.env.geo.fix({ latitude: 46.6863, longitude: 7.8632, accuracy: 12, heading: 90 }, S0);
  p.env.geo.error(3);
  watch.stop();
  p.env.geo.fix({ latitude: 0, longitude: 0, accuracy: 1 });
  assert.equal(fixes.length, 1);
  assert.deepEqual(
    [fixes[0]?.coords.latitude, fixes[0]?.coords.accuracy, fixes[0]?.coords.heading, fixes[0]?.timestamp],
    [46.6863, 12, 90, S0],
  );
  assert.deepEqual(errors, [3]);
  assert.equal(p.env.geo.watches[0]?.stopped, true);

  assert.equal(await p.env.locationPermission(), 'prompt');
  const states: PermissionState[] = [];
  p.env.onLocationPermission((s) => states.push(s));
  p.env.geo.setPermission('denied');
  assert.deepEqual(states, ['denied']);
  assert.equal(await p.env.locationPermission(), 'denied');
  p.env.geo.permission = 'unsupported';
  assert.equal(await p.env.locationPermission(), 'unsupported');
});

test('env: wake locks are counted, released by the app or by the browser, refused or unsupported', async () => {
  const p = createFakePlatform();
  assert.equal(p.env.wakeLock.supported, true);
  const lock = (await p.env.wakeLock.request())!;
  const second = (await p.env.wakeLock.request())!;
  let released = 0;
  lock.onRelease(() => released++);
  second.onRelease(() => released++);
  assert.deepEqual([p.env.wake.requests, p.env.wake.held], [2, 2]);
  await lock.release();
  await lock.release();
  assert.deepEqual([released, p.env.wake.held], [1, 1]);
  p.env.wake.releaseAll();
  assert.deepEqual([released, p.env.wake.held], [2, 0]);
  p.env.wake.refuse = true;
  assert.equal(await p.env.wakeLock.request(), null);
  p.env.wake.supported = false;
  assert.equal(p.env.wakeLock.supported, false);
  assert.equal(await p.env.wakeLock.request(), null);
});

test('env: history counts its entries; back answers in a later task, busy until then', async () => {
  const p = createFakePlatform();
  let pops = 0;
  p.env.history.onPop(() => pops++);
  p.env.history.push();
  p.env.history.push();
  assert.equal(p.env.historyDepth, 2);
  p.env.history.back();
  assert.equal(pops, 0);
  assert.equal(p.busy.count(), 1);
  await p.settle();
  assert.deepEqual([pops, p.env.historyDepth], [1, 1]);
  p.env.browserBack();
  p.env.browserBack();
  assert.deepEqual([pops, p.env.historyDepth], [3, 0]);
});

test('env: images decode unless they are broken; the module loads unless it is missing', async () => {
  const p = createFakePlatform();
  assert.equal((await p.env.decodeImage(new Uint8Array([1]), 'image/png')).width, 256);
  await assert.rejects(p.env.decodeImage(new Uint8Array(0), 'image/png'));
  p.env.brokenImages = true;
  await assert.rejects(p.env.decodeImage(new Uint8Array([1]), 'image/png'));
  assert.equal(await p.env.wasm('./dec.wasm'), p.env.wasmModule);
  p.env.wasmModule = null;
  await assert.rejects(p.env.wasm('./dec.wasm'), /dec\.wasm/);
  assert.equal(p.busy.count(), 0);
});
