import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFakePlatform, DEFAULT_START, type FakePlatform } from '../platform/testing.ts';
import type { TestHook } from './contract.ts';
import { type HookSources, installHook, MAX_INSTANTS } from './install.ts';

const S0 = DEFAULT_START;
const LIMIT = 5000;

function make(): { platform: FakePlatform; hook: TestHook; provide(sources: Partial<HookSources>): void } {
  const platform = createFakePlatform({ seed: {} });
  const installed = installHook(platform);
  assert.ok(installed);
  assert.ok(platform.hook);
  return { platform, hook: platform.hook, provide: installed.provide };
}

// --- absent in use ---

test('without a seed the hook is absent: nothing is installed and nothing is returned', () => {
  const platform = createFakePlatform();
  assert.equal(platform.seed, null);
  assert.equal(installHook(platform), null);
  assert.equal(platform.hook, null);
});

test('with a seed the hook is installed in version 1', () => {
  const { hook } = make();
  assert.equal(hook.version, 1);
});

// --- settle ---

test('settle resolves when the app is quiet and never moves S', async () => {
  const { platform, hook } = make();
  const done: string[] = [];
  void platform.busy
    .during('decode', new Promise<void>((resolve) => setTimeout(resolve, 20)))
    .then(() => done.push('decode'));
  platform.clock.setTimeout(() => done.push('zero-delay timer'), 0);
  platform.frames.request(() => done.push('frame'));
  platform.clock.setTimeout(() => done.push('future timer'), 1000, 'retry');
  const snap = await hook.settle(LIMIT);
  assert.deepEqual(done.sort(), ['decode', 'frame', 'zero-delay timer']);
  assert.deepEqual(snap, { idle: true, doing: [], now: S0, nextDue: S0 + 1000, nextDueOrder: 1, requestsStarted: 0 });
  assert.equal(platform.clock.now(), S0);
});

test('settle gives up after its limit of real time and reports what is still busy by label', async () => {
  const { platform, hook } = make();
  const endDecode = platform.busy.begin('decode');
  platform.busy.begin('horizon');
  platform.busy.begin('horizon');
  const from = performance.now();
  const snap = await hook.settle(40);
  assert.ok(performance.now() - from >= 35);
  assert.equal(snap.idle, false);
  assert.deepEqual(snap.doing, ['decode', 'horizon (2)']);
  endDecode();
  assert.deepEqual((await hook.settle(0)).doing, ['horizon (2)']);
});

test('settle waits for work that follows other work', async () => {
  const { platform, hook } = make();
  let steps = 0;
  const chain = (): void => {
    steps++;
    if (steps < 5) platform.clock.setTimeout(() => void platform.busy.during('step', Promise.resolve().then(chain)), 0);
  };
  chain();
  const snap = await hook.settle(LIMIT);
  assert.equal(steps, 5);
  assert.equal(snap.idle, true);
});

test('a request in progress does not stand in the way of idle', async () => {
  const { platform, hook } = make();
  void platform.net.get('https://tiles.example/held').catch(() => {});
  const snap = await hook.settle(LIMIT);
  assert.equal(snap.idle, true);
  assert.equal(snap.requestsStarted, 1);
});

// --- advance ---

test('advance moves S to the target when nothing is due before it', async () => {
  const { platform, hook } = make();
  platform.clock.setTimeout(() => assert.fail('not due'), 5000);
  const stop = await hook.advance(S0 + 1000, null);
  assert.equal(stop.why, 'target');
  assert.equal(stop.instants, 0);
  assert.equal(stop.snapshot.now, S0 + 1000);
  assert.equal(stop.snapshot.idle, true);
  assert.equal(stop.snapshot.nextDue, S0 + 5000);
  assert.equal(platform.clock.now(), S0 + 1000);
});

test('advance stops at each due instant: every timer fires with S at its own due instant, in the order (due, order)', async () => {
  const { platform, hook } = make();
  const fired: [string, number][] = [];
  const at = (name: string) => (): void => void fired.push([name, platform.clock.now() - S0]);
  platform.clock.setTimeout(at('c'), 300);
  platform.clock.setTimeout(at('a'), 100);
  platform.clock.setTimeout(at('b2'), 200);
  platform.clock.setTimeout(at('b1'), 200);
  platform.clock.setTimeout(at('beyond'), 1001);
  const stop = await hook.advance(S0 + 1000, null);
  assert.deepEqual(fired, [
    ['a', 100],
    ['b2', 200],
    ['b1', 200],
    ['c', 300],
  ]);
  assert.deepEqual([stop.why, stop.instants, stop.snapshot.now - S0], ['target', 3, 1000]);
});

test('advance fires a timer that is due exactly at the target', async () => {
  const { platform, hook } = make();
  let fired = 0;
  platform.clock.setTimeout(() => fired++, 1000);
  const stop = await hook.advance(S0 + 1000, null);
  assert.equal(fired, 1);
  assert.deepEqual([stop.why, stop.instants], ['target', 1]);
});

test('advance passes no due instant before the app is idle at it: work of one instant ends before the next', async () => {
  const { platform, hook } = make();
  const seen: string[] = [];
  platform.clock.setTimeout(() => {
    void platform.busy
      .during('decode', new Promise<void>((resolve) => setTimeout(resolve, 15)))
      .then(() => seen.push(`decoded at ${platform.clock.now() - S0}`));
  }, 100);
  platform.clock.setTimeout(() => seen.push(`next at ${platform.clock.now() - S0}`), 101);
  await hook.advance(S0 + 500, null);
  assert.deepEqual(seen, ['decoded at 100', 'next at 101']);
});

test('advance reaches timers that due timers set, at their own instants', async () => {
  const { platform, hook } = make();
  const fired: number[] = [];
  let left = 4;
  const again = (): void => {
    fired.push(platform.clock.now() - S0);
    if (--left > 0) platform.clock.setTimeout(again, 250);
  };
  platform.clock.setTimeout(again, 250);
  const stop = await hook.advance(S0 + 2000, null);
  assert.deepEqual(fired, [250, 500, 750, 1000]);
  assert.equal(stop.instants, 4);
});

test('advance stops when the app has started a request, with S at that instant', async () => {
  const { platform, hook } = make();
  const fired: string[] = [];
  platform.clock.setTimeout(
    () => {
      fired.push('retry');
      void platform.net.get('https://tiles.example/1').catch(() => {});
    },
    2000,
    'retry wait',
  );
  platform.clock.setTimeout(() => fired.push('same instant'), 2000);
  platform.clock.setTimeout(() => fired.push('later'), 2001);
  const stop = await hook.advance(S0 + 10_000, null);
  assert.equal(stop.why, 'requests');
  assert.equal(stop.snapshot.now, S0 + 2000);
  assert.equal(stop.snapshot.requestsStarted, 1);
  assert.equal(stop.instants, 1);
  assert.deepEqual(fired, ['retry', 'same instant'], 'the instant is complete, the next one not begun');
  assert.equal(hook.netLog(0)[0]?.sentAt, S0 + 2000);

  // The harness serves the request; the next call goes on from there.
  platform.net.requests[0]?.answer({ status: 200 });
  const next = await hook.advance(S0 + 10_000, null);
  assert.deepEqual([next.why, next.snapshot.now - S0], ['target', 10_000]);
  assert.deepEqual(fired, ['retry', 'same instant', 'later']);
});

test('advance does not stop for a request that was in progress before it', async () => {
  const { platform, hook } = make();
  void platform.net.get('https://tiles.example/held').catch(() => {});
  await hook.settle(LIMIT);
  const stop = await hook.advance(S0 + 1000, null);
  assert.equal(stop.why, 'target');
});

test('advance stops at serverDue with the timers of that instant held, and fireDue lets them go by order', async () => {
  const { platform, hook } = make();
  const fired: string[] = [];
  platform.clock.setTimeout(() => fired.push('before'), 400);
  platform.clock.setTimeout(() => fired.push('timer order 1'), 500);
  const request = platform.nextOrder();
  platform.clock.setTimeout(() => fired.push('timer order 3'), 500);
  assert.equal(request, 2);

  const stop = await hook.advance(S0 + 1000, S0 + 500);
  assert.equal(stop.why, 'server');
  assert.equal(stop.snapshot.now, S0 + 500);
  assert.equal(stop.instants, 2);
  assert.deepEqual(fired, ['before']);
  assert.equal(stop.snapshot.idle, true, 'held timers wait for the harness; they are not work');
  assert.equal(stop.snapshot.nextDue, S0 + 500);
  assert.equal(stop.snapshot.nextDueOrder, 1);

  // The answer of the request with order 2 belongs between the two timers.
  const snap = await hook.fireDue(request, LIMIT);
  assert.deepEqual(fired, ['before', 'timer order 1']);
  assert.equal(snap.nextDueOrder, 3);
  fired.push('answer order 2');
  assert.equal((await hook.settle(LIMIT)).nextDueOrder, 3, 'settle does not let held timers go');
  await hook.fireDue(null, LIMIT);
  assert.deepEqual(fired, ['before', 'timer order 1', 'answer order 2', 'timer order 3']);
});

test('the next advance lets the held timers go before S moves on', async () => {
  const { platform, hook } = make();
  const fired: [string, number][] = [];
  platform.clock.setTimeout(() => fired.push(['held', platform.clock.now() - S0]), 500);
  platform.clock.setTimeout(() => fired.push(['later', platform.clock.now() - S0]), 600);
  assert.equal((await hook.advance(S0 + 1000, S0 + 500)).why, 'server');
  assert.deepEqual(fired, []);
  const stop = await hook.advance(S0 + 1000, null);
  assert.equal(stop.why, 'target');
  assert.deepEqual(fired, [
    ['held', 500],
    ['later', 600],
  ]);
});

test('advance stops at serverDue also when no timer is due there, and at a timer before it first', async () => {
  const { platform, hook } = make();
  let fired = 0;
  platform.clock.setTimeout(() => fired++, 200);
  const stop = await hook.advance(S0 + 1000, S0 + 700);
  assert.deepEqual([stop.why, stop.snapshot.now - S0, stop.instants, fired], ['server', 700, 2, 1]);
  // A serverDue beyond the target does not stop the advance.
  const end = await hook.advance(S0 + 1000, S0 + 5000);
  assert.deepEqual([end.why, end.snapshot.now - S0], ['target', 1000]);
});

test('a timer set with no delay while timers are held fires by itself', async () => {
  const { platform, hook } = make();
  const fired: string[] = [];
  platform.clock.setTimeout(() => fired.push('held'), 500);
  await hook.advance(S0 + 1000, S0 + 500);
  platform.clock.setTimeout(() => fired.push('work that yields'), 0);
  await hook.settle(LIMIT);
  assert.deepEqual(fired, ['work that yields']);
});

test(`advance fails as a runaway after ${MAX_INSTANTS} due instants`, async () => {
  const { platform, hook } = make();
  let fired = 0;
  const again = (): void => {
    fired++;
    platform.clock.setTimeout(again, 1, 'runaway');
  };
  platform.clock.setTimeout(again, 1, 'runaway');
  const stop = await hook.advance(S0 + 10 * MAX_INSTANTS, null);
  assert.equal(stop.why, 'runaway');
  assert.equal(stop.instants, MAX_INSTANTS);
  assert.equal(fired, MAX_INSTANTS);
  assert.equal(stop.snapshot.now, S0 + MAX_INSTANTS, 'S stands at the instant reached');
});

test('advance with a limit rejects, naming what the app is still doing, when the app does not get idle', async () => {
  const { platform, hook } = make();
  platform.clock.setTimeout(() => void platform.busy.begin('overlay day'), 100);
  await assert.rejects(
    hook.advance(S0 + 1000, null, 40),
    /not idle after 40 ms.*2025-12-21T11:00:00\.100Z.*still doing: overlay day/,
  );
  assert.equal(platform.clock.now(), S0 + 100, 'S did not pass the instant');
});

test('advance to an instant that is not later than S changes nothing', async () => {
  const { platform, hook } = make();
  const stop = await hook.advance(S0 - 5, null);
  assert.deepEqual([stop.why, stop.instants, stop.snapshot.now], ['target', 0, S0]);
  assert.equal(platform.clock.now(), S0);
});

test('a motion that advance passes ends by S, with every tick at its instant', async () => {
  const { platform, hook } = make();
  const end = S0 + 300;
  const ticks: number[] = [];
  platform.clock.animate((now) => {
    ticks.push(now - S0);
    platform.frames.request(() => {});
    return now < end;
  }, 'camera move');
  const stop = await hook.advance(S0 + 1000, null);
  assert.equal(stop.why, 'target');
  assert.equal(ticks.length, 19);
  assert.equal(ticks[0], 16);
  assert.equal(ticks.at(-1), 304);
  assert.equal(platform.frames.count, 19, 'each tick drew its frame before S moved on');
  assert.equal(stop.snapshot.nextDue, null);
});

// --- the net log ---

test('netLog gives copies of the entries from an index on', async () => {
  const { platform, hook } = make();
  void platform.net.get('https://a.example/1').catch(() => {});
  void platform.net.get('https://a.example/2', { cache: 'reload' }).catch(() => {});
  const all = hook.netLog(0);
  assert.deepEqual(
    all.map((e) => [e.order, e.url, e.method, e.cache, e.sentAt, e.end]),
    [
      [0, 'https://a.example/1', 'GET', 'default', S0, null],
      [1, 'https://a.example/2', 'GET', 'reload', S0, null],
    ],
  );
  assert.deepEqual(all[0]?.headers, {});
  assert.deepEqual(
    hook.netLog(1).map((e) => e.order),
    [1],
  );
  assert.deepEqual(hook.netLog(2), []);
  platform.net.requests[0]?.answer({ status: 404 });
  assert.equal(all[0]?.end, null, 'a copy does not change');
  assert.deepEqual(hook.netLog(0)[0]?.end, { kind: 'answer', at: S0, status: 404 });
});

test('netSettled resolves when the page has taken the end of the request and is quiet again', async () => {
  const { platform, hook } = make();
  const seen: string[] = [];
  void platform.net.get('https://a.example/tile').then(async (answer) => {
    await platform.busy.during('decode', new Promise<void>((resolve) => setTimeout(resolve, 15)));
    seen.push(`decoded ${answer.status}`);
  });
  setTimeout(() => platform.net.requests[0]?.answer({ status: 200 }), 10);
  const snap = await hook.netSettled(0, LIMIT);
  assert.deepEqual(seen, ['decoded 200']);
  assert.equal(snap.idle, true);
});

test('netSettled gives up after its limit when the request has not ended, and says so', async () => {
  const { platform, hook } = make();
  void platform.net.get('https://a.example/held').catch(() => {});
  const snap = await hook.netSettled(0, 30);
  assert.equal(snap.idle, false);
  assert.deepEqual(snap.doing, ['request 0 has not ended']);
  const unknown = await hook.netSettled(99, 10);
  assert.deepEqual(unknown.doing, ['request 99 has not ended']);
});

test('netSettled also resolves for a failure and for a cancellation', async () => {
  const { platform, hook } = make();
  const controller = new AbortController();
  void platform.net.get('https://a.example/1').catch(() => {});
  void platform.net.get('https://a.example/2', { signal: controller.signal }).catch(() => {});
  platform.net.requests[0]?.fail();
  controller.abort();
  assert.equal((await hook.netSettled(0, LIMIT)).idle, true);
  assert.equal((await hook.netSettled(1, LIMIT)).idle, true);
  assert.deepEqual(
    hook.netLog(0).map((e) => e.end?.kind),
    ['failure', 'cancellation'],
  );
});

// --- the sources ---

test('until the app provides its sources: the Alps overview at zoom 0, empty lists, works that reject', async () => {
  const { hook } = make();
  assert.deepEqual(hook.camera(), { centre: { lat: 46.8182, lon: 8.2275 }, zoom: 0, bearing: 0, tilt: 0 });
  assert.deepEqual(hook.frames(0), []);
  assert.deepEqual(hook.computations(), []);
  assert.deepEqual(hook.positions(), { options: null, taken: [] });
  hook.setHorizons([]);
  hook.setSun(null);
  await assert.rejects(
    hook.works.run('sun', {
      view: { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12, widthPt: 400, heightPt: 850 },
      at: S0,
      zone: 'Europe/Zurich',
      resolution: 'normal',
      offline: false,
    }),
    /not provided/,
  );
});

test('the hook answers from the sources that the app provides, also one at a time', async () => {
  const { hook, provide } = make();
  const camera = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12.5, bearing: 0, tilt: 0 } as const;
  provide({ camera: () => camera });
  assert.deepEqual(hook.camera(), camera);
  assert.deepEqual(hook.frames(0), []);

  const frame = { seq: 7, at: S0, camera: { centre: camera.centre, zoom: 12.5 }, tiles: [], overlayColours: null };
  const asked: number[] = [];
  provide({
    frames: (from) => {
      asked.push(from);
      return [frame];
    },
    computations: () => [{ seq: 1, kind: 'horizon', startedAt: S0, endedAt: null }],
    positions: () => ({ options: { enableHighAccuracy: true }, taken: [{ at: S0, position: camera.centre }] }),
    works: { run: async (work) => ({ ms: work === 'sun' ? 0.5 : 9, tilesRead: ['12/2137/1445'] }) },
  });
  assert.deepEqual(hook.camera(), camera, 'an earlier source stays');
  assert.deepEqual(hook.frames(5), [frame]);
  assert.deepEqual(asked, [5]);
  assert.equal(hook.computations()[0]?.kind, 'horizon');
  assert.deepEqual(hook.positions().options, { enableHighAccuracy: true });
  const result = await hook.works.run('sun', {
    view: { centre: camera.centre, zoom: 12, widthPt: 400, heightPt: 850 },
    at: S0,
    zone: 'Europe/Zurich',
    resolution: 'normal',
    offline: false,
  });
  assert.deepEqual(result, { ms: 0.5, tilesRead: ['12/2137/1445'] });
});

test('the setters keep their value: a source provided later gets what was set before', () => {
  const { hook, provide } = make();
  const horizons = [{ at: { lat: 46.6863, lon: 7.8632 }, angles: [1, 2, 3] }];
  const sun = { azimuth: 180, elevation: 20 };
  hook.setHorizons(horizons);
  hook.setSun(sun);
  const got: unknown[] = [];
  provide({ setHorizons: (h) => got.push(h), setSun: (s) => got.push(s) });
  assert.deepEqual(got, [horizons, sun]);
  hook.setSun(null);
  hook.setHorizons([]);
  assert.deepEqual(got, [horizons, sun, null, []]);
});

test('a setter that was never called tells a later source nothing', () => {
  const { provide } = make();
  provide({ setHorizons: () => assert.fail('nothing was set'), setSun: () => assert.fail('nothing was set') });
});
