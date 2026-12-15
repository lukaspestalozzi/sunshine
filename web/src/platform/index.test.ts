import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { HarnessSeed, TestHook } from '../testhook/contract.ts';
import { createPlatform, harnessOf, readSeed } from './index.ts';

const START = Date.UTC(2025, 11, 21, 11, 0, 0);
const SEED: HarnessSeed = {
  version: 1,
  start: START,
  mode: 'app',
  horizons: [],
  sun: null,
  recordOverlayColours: false,
};

interface FakeWindow {
  __sunshineHarness?: unknown;
  __sunshine?: TestHook;
  fetched: { url: string; init: RequestInit | undefined }[];
  timeouts: number[];
  [key: string]: unknown;
}

const globals = globalThis as unknown as { window?: FakeWindow; document?: unknown; history?: unknown };

/** The browser globals that `createPlatform` touches when it is called. */
function browser(seed?: unknown): FakeWindow {
  const win: FakeWindow = {
    fetched: [],
    timeouts: [],
    setTimeout(fn: () => void, ms: number) {
      win.timeouts.push(ms);
      return setTimeout(fn, ms);
    },
    clearTimeout: (id: NodeJS.Timeout) => clearTimeout(id),
    requestAnimationFrame: (fn: () => void) => setImmediate(fn),
    cancelAnimationFrame: (id: NodeJS.Immediate) => clearImmediate(id),
    fetch(url: string, init?: RequestInit) {
      win.fetched.push({ url, init });
      return Promise.resolve(new Response('ok'));
    },
    addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  if (seed !== undefined) win.__sunshineHarness = seed;
  globals.window = win;
  globals.document = { visibilityState: 'visible', addEventListener() {} };
  globals.history = { pushState() {}, back() {} };
  return win;
}

// The platform's task queue does not keep a process alive; a test that waits for it must.
let alive: NodeJS.Timeout;
beforeEach(() => {
  alive = setInterval(() => {}, 1000);
});

afterEach(() => {
  clearInterval(alive);
  delete globals.window;
  delete globals.document;
  delete globals.history;
});

test('without a seed the clock is the system clock, there is no harness and no log', async () => {
  const win = browser();
  const platform = createPlatform();
  assert.equal(platform.seed, null);
  assert.equal(harnessOf(platform), null);
  const before = Date.now();
  const now = platform.clock.now();
  assert.ok(now >= before && now <= Date.now());
  const fired = new Promise<void>((resolve) => platform.clock.setTimeout(resolve, 3));
  assert.deepEqual(win.timeouts, [3]);
  await fired;
  assert.equal(win.__sunshine, undefined);
});

test('with a seed the clock is S, which starts at the seed and does not follow real time', async () => {
  browser(SEED);
  const platform = createPlatform();
  assert.deepEqual(platform.seed, SEED);
  assert.equal(platform.clock.now(), START);
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(platform.clock.now(), START);
  const harness = harnessOf(platform);
  assert.ok(harness);
  assert.equal(harness.sim.now(), START);
});

test('with a seed a timer runs on S: a future one waits, one without delay fires by itself', async () => {
  const win = browser(SEED);
  const platform = createPlatform();
  const harness = harnessOf(platform)!;
  const fired: string[] = [];
  platform.clock.setTimeout(() => fired.push('future'), 1);
  platform.clock.setTimeout(() => fired.push('now'), 0);
  assert.deepEqual(win.timeouts, [], 'no browser timer is set');
  assert.equal(platform.busy.count(), 1);
  await harness.turn();
  await harness.turn();
  assert.deepEqual(fired, ['now']);
  assert.equal(platform.busy.count(), 0);
  harness.sim.moveTo(START + 1, false);
  await harness.turn();
  await harness.turn();
  assert.deepEqual(fired, ['now', 'future']);
});

test('timers and requests share one order, and with a seed requests are logged', async () => {
  const win = browser(SEED);
  const platform = createPlatform();
  const harness = harnessOf(platform)!;
  assert.equal(platform.nextOrder(), 0);
  platform.clock.setTimeout(() => {}, 50);
  const answer = await platform.net.get('https://tiles.example/1.png', { cache: 'no-store' });
  assert.equal(answer.status, 200);
  platform.clock.setTimeout(() => {}, 50);
  assert.deepEqual(
    harness.sim.waiting().map((t) => t.order),
    [1, 3],
  );
  assert.equal(harness.netLog.length, 1);
  assert.deepEqual(harness.netLog[0], {
    order: 2,
    url: 'https://tiles.example/1.png',
    method: 'GET',
    cache: 'no-store',
    headers: {},
    sentAt: START,
    end: { kind: 'answer', at: START, status: 200 },
  });
  assert.deepEqual(win.fetched[0]?.init, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' });
});

test('the harness tells changes, measures real time and exposes the hook on the window', async () => {
  const win = browser(SEED);
  const platform = createPlatform();
  const harness = harnessOf(platform)!;
  let changes = 0;
  const off = harness.onChange(() => changes++);
  platform.busy.begin('work')();
  assert.equal(changes, 2);
  off();
  platform.busy.begin('work')();
  assert.equal(changes, 2);

  const from = harness.realNow();
  await new Promise<void>((resolve) => harness.realTimeout(resolve, 5));
  assert.ok(harness.realNow() - from >= 4);
  let late = false;
  harness.realTimeout(() => {
    late = true;
  }, 5)();
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(late, false, 'a cancelled limit does not fire');

  let drawn = 0;
  platform.frames.request(() => drawn++);
  assert.equal(harness.framesWaiting(), 1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(drawn, 1);
  assert.equal(harness.framesWaiting(), 0);

  const hook = { version: 1 } as TestHook;
  harness.expose(hook);
  assert.equal(win.__sunshine, hook);
});

test('storage that the runtime does not have is refused safely', async () => {
  browser();
  const platform = createPlatform();
  assert.equal(platform.kv.available, false);
  assert.equal(platform.kv.get('a'), null);
  assert.equal(platform.kv.set('a', '1'), false);
  assert.equal(await platform.db.open({ name: 'sunshine', version: 1, stores: [] }), null);
});

test('workers: the cores of the device; a worker needs the entry that the page gives', () => {
  browser();
  assert.ok(createPlatform().workers.cores >= 1);
  assert.throws(() => createPlatform().workers.spawn(), /without a worker entry/);
  let spawned = 0;
  const platform = createPlatform({
    spawnWorker: () => {
      spawned++;
      return { postMessage() {}, addEventListener() {}, terminate() {} } as unknown as Worker;
    },
  });
  platform.workers.spawn().post('x');
  assert.equal(spawned, 1);
});

test('readSeed accepts the seed of the harness and nothing else', () => {
  assert.deepEqual(readSeed(SEED), SEED);
  assert.deepEqual(readSeed({ version: 1, start: START, mode: 'works' }), {
    version: 1,
    start: START,
    mode: 'works',
    horizons: [],
    sun: null,
    recordOverlayColours: false,
  });
  for (const bad of [
    undefined,
    null,
    1,
    'seed',
    {},
    { ...SEED, version: 2 },
    { ...SEED, start: '2025' },
    { ...SEED, start: Number.NaN },
    { ...SEED, mode: 'debug' },
  ]) {
    assert.equal(readSeed(bad), null, JSON.stringify(bad));
  }
});

test('a global that is no seed leaves the page as in use', () => {
  const win = browser({ version: 7 });
  const platform = createPlatform();
  assert.equal(platform.seed, null);
  assert.equal(harnessOf(platform), null);
  assert.equal(win.__sunshine, undefined);
});
