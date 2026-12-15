import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_KEPT, DEFAULT_SETTINGS } from '../data/settings-format.ts';
import { createFakePlatform, DEFAULT_START } from '../platform/testing.ts';
import { BUILD_ORDER, composeApp, composeWith, type Factories, type Service } from './compose.ts';
import type { AppContext } from './context.ts';

/** The members of `AppContext` in the order of D4.5. */
const D4_5 = [
  'platform',
  'stats',
  'settings',
  'router',
  'connectivity',
  'scheduler',
  'mapTiles',
  'elevation',
  'compute',
  'places',
  'camera',
  'selection',
  'point',
  'overlay',
  'location',
  'search',
  'wakeLock',
  'works',
];

/** Factories that note the order of their calls and give an empty service each. */
function noting(calls: string[], during: Partial<Record<Service, (ctx: AppContext) => void>> = {}): Factories {
  const factories: Record<string, (ctx: AppContext) => unknown> = {};
  for (const name of [...BUILD_ORDER].reverse()) {
    factories[name] = (ctx) => {
      calls.push(name);
      during[name]?.(ctx);
      return { name };
    };
  }
  return factories as unknown as Factories;
}

test('the context holds the platform and every service, in the order of D4.5', () => {
  const platform = createFakePlatform();
  const ctx = composeApp(platform);
  assert.deepEqual(Object.keys(ctx), D4_5);
  assert.equal(ctx.platform, platform);
  for (const name of D4_5) assert.equal(typeof ctx[name as keyof AppContext], 'object', name);
  assert.ok(Object.isFrozen(ctx));
});

test('the services are built in the order of D4.5, whatever the order of the factories', () => {
  const calls: string[] = [];
  const ctx = composeWith(createFakePlatform(), noting(calls));
  assert.deepEqual(['platform', ...calls], D4_5);
  assert.deepEqual(['platform', ...BUILD_ORDER], D4_5);
  assert.deepEqual(ctx.camera, { name: 'camera' });
});

test('a factory reads what stands above it while it is constructed', () => {
  const seen: unknown[] = [];
  const ctx = composeWith(
    createFakePlatform(),
    noting([], {
      stats: (c) => seen.push(c.platform),
      point: (c) => seen.push(c.camera, c.selection, c.stats),
      works: (c) => seen.push(c.wakeLock),
    }),
  );
  assert.deepEqual(seen, [ctx.platform, ctx.camera, ctx.selection, ctx.stats, ctx.wakeLock]);
});

test("a factory that reads a service below it while it is constructed fails by that service's name", () => {
  assert.throws(
    () => composeWith(createFakePlatform(), noting([], { camera: (c) => c.point })),
    /point is read before it is built/,
  );
  assert.throws(
    () => composeWith(createFakePlatform(), noting([], { stats: (c) => c.settings })),
    /settings is read before it is built/,
  );
  assert.throws(
    () => composeWith(createFakePlatform(), noting([], { works: (c) => c.works })),
    /works is read before it is built/,
  );
});

test('a factory may keep the context and read a service below it later', () => {
  let kept: AppContext | undefined;
  const ctx = composeWith(
    createFakePlatform(),
    noting([], {
      stats: (c) => {
        kept = c;
      },
    }),
  );
  assert.equal(kept, ctx);
  assert.deepEqual(kept?.works, { name: 'works' });
});

test('composing starts nothing by itself', async () => {
  const platform = createFakePlatform();
  composeApp(platform);
  await platform.settle();
  assert.equal(platform.busy.count(), 0);
  assert.deepEqual(platform.clock.waiting(), []);
  assert.deepEqual(platform.net.requests, []);
  assert.equal(platform.frames.count, 0);
  assert.equal(platform.workers.spawned.length, 0);
  assert.equal(platform.storage.kv.size, 0);
  assert.equal(platform.storage.db.size, 0);
  assert.deepEqual(platform.env.geo.watches, []);
  assert.equal(platform.env.wake.requests, 0);
  assert.equal(platform.env.historyDepth, 0);
});

test('the inert services hold the defaults of a launch (STATE-3, VIEW-5)', () => {
  const platform = createFakePlatform({ start: DEFAULT_START + 34_567, env: { zone: 'Europe/Zurich' } });
  const ctx = composeApp(platform);
  assert.equal(ctx.selection.time.value, DEFAULT_START, 'now, truncated to the minute (INFO-4)');
  assert.equal(ctx.selection.zone.value.id, 'Europe/Zurich');
  assert.equal(ctx.overlay.on.value, false);
  assert.equal(ctx.overlay.image.value, null);
  assert.equal(ctx.overlay.notice.value, null);
  assert.equal(ctx.location.button.value, 'idle');
  assert.equal(ctx.location.fix.value, null);
  assert.equal(ctx.location.notice.value, null);
  assert.deepEqual(ctx.search.entries.value, []);
  assert.equal(ctx.search.text.value, '');
  assert.equal(ctx.router.page.value, 'map');
  assert.equal(ctx.router.dialog.value, null);
  assert.deepEqual(ctx.settings.values.value, DEFAULT_SETTINGS);
  assert.deepEqual(ctx.settings.kept.value, DEFAULT_KEPT);
  assert.deepEqual(ctx.camera.camera.value, { centre: { lat: 46.8182, lon: 8.2275 }, zoom: 10 });
  assert.deepEqual(ctx.point.altitude.value, { is: 'pending' });
  assert.equal(ctx.point.state.value, 'not computed');
  // The point service is real since package 26: the strip has the selected day's steps, night or not yet
  // computed while the horizon of the launch is awaited.
  assert.deepEqual(
    ctx.point.strip.value.map((s) => s.start),
    ctx.selection.steps.value,
  );
  assert.ok(ctx.point.strip.value.every((s) => s.state === 'night' || s.state === 'not computed'));
  assert.equal(ctx.connectivity.online.value, true);
  assert.equal(ctx.scheduler.slowed.value, false);
  // Package 26: the only computation of a launch is the crosshair's horizon (INFO-2).
  assert.deepEqual(
    ctx.stats.computations.map((c) => c.kind),
    ['horizon'],
  );
});

test('the inert services do nothing when they are used', async () => {
  const platform = createFakePlatform();
  const ctx = composeApp(platform);
  ctx.overlay.setOn(true);
  ctx.location.tap();
  ctx.search.setText('eiger');
  ctx.settings.set('coordinates', 'lv95');
  ctx.settings.keep('hintDismissed', true);
  ctx.selection.setTime(0);
  // The overlay engine is real since package 27: it is on, and without a map view it computes nothing.
  assert.equal(ctx.overlay.on.value, true);
  assert.equal(ctx.overlay.image.value, null);
  // The location controller is real since package 28: a tap on the idle button makes it wait.
  assert.equal(ctx.location.button.value, 'waiting');
  assert.equal(ctx.search.text.value, '');
  // The settings store is real since package 22: a change takes effect at once and is saved.
  assert.equal(ctx.settings.values.value.coordinates, 'lv95');
  assert.equal(ctx.settings.kept.value.hintDismissed, true);
  assert.equal(platform.storage.kv.get('sunshine.coordinates'), 'lv95');
  // The network services are real since package 17: renewing or cancelling asks for nothing, and a request
  // that is not needed is dropped unsent.
  ctx.elevation.renew();
  ctx.elevation.cancel('altitude');
  ctx.mapTiles.want([]);
  assert.deepEqual(
    await ctx.scheduler.request({ server: 'map', url: 'https://tile.opentopomap.org/1/0/0.png', needed: () => false })
      .outcome,
    {
      kind: 'dropped',
    },
  );
  assert.deepEqual(await ctx.places.matching('eig', 10), []);
  assert.deepEqual(await ctx.places.counts(), { places: 0, answers: 0 });
  // The compute client is real since package 20: this platform has no worker, so a job fails without a request.
  await assert.rejects(
    ctx.compute.run('altitude', { p: { lat: 46, lon: 8 } }, { purpose: 'altitude' }),
    /without a worker/,
  );
  await platform.settle();
  assert.deepEqual(platform.net.requests, []);
  // Only the two values that the settings store was given are stored.
  assert.deepEqual([...platform.storage.kv.keys()].sort(), ['sunshine.coordinates', 'sunshine.hintDismissed']);
});

test('in use there is no hook', () => {
  const platform = createFakePlatform();
  composeApp(platform);
  assert.equal(platform.hook, null);
});

test("with the harness's seed the hook reads the services", async () => {
  const platform = createFakePlatform({ seed: { mode: 'app' } });
  const ctx = composeApp(platform);
  const hook = platform.hook;
  assert.ok(hook);
  assert.deepEqual(hook.camera(), { centre: { lat: 46.8182, lon: 8.2275 }, zoom: 10, bearing: 0, tilt: 0 });
  assert.deepEqual(hook.frames(0), []);
  // The point service is real since package 26: the launch starts the crosshair's horizon (INFO-2).
  assert.deepEqual(
    hook.computations().map((c) => c.kind),
    ['horizon'],
  );
  assert.deepEqual(hook.positions(), { options: null, taken: [] });
  hook.setHorizons([]);
  hook.setSun({ azimuth: 180, elevation: 20 });
  hook.setSun(null);
  assert.equal(ctx.selection.time.value, platform.clock.now());
  const snap = await hook.settle(1000);
  assert.equal(snap.idle, true);
  assert.equal(snap.requestsStarted, 0);
  assert.equal(snap.nextDue, null);
});

test('the hook gets what the services hold, not a copy made when the app was composed', () => {
  const platform = createFakePlatform({ seed: {} });
  const horizons: unknown[] = [];
  const suns: unknown[] = [];
  const records = [{ seq: 1, kind: 'horizon', startedAt: 5, endedAt: null }];
  const factories = noting([]) as Record<Service, (ctx: AppContext) => unknown>;
  let centre = { lat: 1, lon: 2 };
  factories.camera = () => ({
    camera: {
      get value() {
        return { centre, zoom: 12.5 };
      },
    },
  });
  factories.stats = () => ({
    computations: records,
    framesFrom: (seq: number) => [{ seq }],
    positions: { options: { enableHighAccuracy: true }, taken: [] },
  });
  factories.point = () => ({
    setStatedHorizons: (h: unknown) => horizons.push(h),
    setStatedSun: (s: unknown) => suns.push(s),
  });
  factories.works = () => ({ run: (work: string) => Promise.resolve({ ms: 1, tilesRead: [work] }) });
  composeWith(platform, factories as unknown as Factories);
  const hook = platform.hook;
  assert.ok(hook);
  assert.deepEqual(hook.camera(), { centre: { lat: 1, lon: 2 }, zoom: 12.5, bearing: 0, tilt: 0 });
  centre = { lat: 3, lon: 4 };
  assert.deepEqual(hook.camera().centre, { lat: 3, lon: 4 });
  assert.deepEqual(hook.frames(7), [{ seq: 7 }]);
  assert.deepEqual(hook.computations(), records);
  assert.notEqual(hook.computations(), records, "the list is the hook's own");
  assert.deepEqual(hook.positions(), { options: { enableHighAccuracy: true }, taken: [] });
  const stated = [{ at: { lat: 46, lon: 8 }, angles: [1, 2] }];
  hook.setHorizons(stated);
  hook.setSun({ azimuth: 90, elevation: 10 });
  assert.deepEqual(horizons, [stated]);
  assert.deepEqual(suns, [{ azimuth: 90, elevation: 10 }]);
});

test("the works of the hook are the app's, and each is passed on to its module", async () => {
  const platform = createFakePlatform({ seed: { mode: 'works' } });
  composeApp(platform);
  const hook = platform.hook;
  assert.ok(hook);
  const view = {
    view: { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12, widthPt: 400, heightPt: 850 },
    at: DEFAULT_START,
    zone: 'Europe/Zurich',
    resolution: 'normal',
    offline: false,
  } as const;
  // The works sun, altitude and horizon are package 20's: this platform has no worker and its elevation
  // server fails every tile.
  platform.net.on(/^https:\/\/tiles\.mapterhorn\.com\//, { status: 500 });
  const sun = await hook.works.run('sun', view);
  assert.ok(sun.ms > 0);
  assert.deepEqual(sun.tilesRead, []);
  assert.deepEqual((await hook.works.run('altitude', view)).tilesRead, ['12/2137/1445']);
  await assert.rejects(hook.works.run('horizon', view), /the job horizon failed: .*without a worker/);
  // The work periods is package 26's: it computes the horizon first.
  await assert.rejects(hook.works.run('periods', view), /the job horizon failed: .*without a worker/);
  // The overlay's works are package 27's: their steps go to the workers, which this platform does not have.
  for (const work of ['overlay', 'fresh-day', 'day-after-pan', 'fresh-day-after-pan'] as const) {
    await assert.rejects(hook.works.run(work, view), /the job overlayStep failed: .*without a worker/, work);
  }
});

test('the hook is installed before a service is built', () => {
  const platform = createFakePlatform({ seed: {} });
  const factories = noting([], {
    stats: () => {
      throw new Error('the factory failed');
    },
  });
  assert.throws(() => composeWith(platform, factories), /the factory failed/);
  assert.ok(platform.hook);
  assert.deepEqual(platform.hook.frames(0), []);
});
