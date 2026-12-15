import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import { createSettingsStore } from '../data/settings.ts';
import { toEntries } from '../data/settings-format.ts';
import { createFakePlatform, type FakePlatform } from '../platform/testing.ts';
import { createRouter } from './router.ts';
import { createWakeLockController, type WakeLockController } from './wake-lock.ts';

function setUp(options: { on?: boolean; supported?: boolean } = {}): {
  platform: FakePlatform;
  ctx: AppContext;
  wake: WakeLockController;
} {
  const storage = { kv: new Map<string, string>(), db: new Map() };
  if (options.on === true)
    for (const [k, v] of Object.entries(toEntries({ keepScreenOn: true }, {}))) storage.kv.set(k, v);
  const platform = createFakePlatform({ storage });
  platform.env.wake.supported = options.supported !== false;
  const ctx = { platform } as { -readonly [K in keyof AppContext]?: AppContext[K] };
  ctx.settings = createSettingsStore(ctx as AppContext);
  ctx.router = createRouter(ctx as AppContext);
  const wake = createWakeLockController(ctx as AppContext);
  return { platform, ctx: ctx as AppContext, wake };
}

test('no lock is held while Keep screen on is off (CFG-2)', async () => {
  const { platform, wake } = setUp();
  await platform.settle();
  assert.equal(wake.supported, true);
  assert.equal(wake.held.value, false);
  assert.equal(platform.env.wake.requests, 0);
});

test('a stored Keep screen on holds the lock from the launch (CFG-2, STATE-4)', async () => {
  const { platform, wake } = setUp({ on: true });
  await platform.settle();
  assert.equal(wake.held.value, true);
  assert.equal(platform.env.wake.held, 1);
});

test('turning the setting on and off asks for the lock and releases it', async () => {
  const { platform, ctx, wake } = setUp();
  ctx.router.open('settings');
  ctx.settings.set('keepScreenOn', true);
  await platform.settle();
  // A page replaces the map: no lock.
  assert.equal(platform.env.wake.held, 0);
  ctx.router.back();
  await platform.settle();
  assert.equal(wake.held.value, true);
  assert.equal(platform.env.wake.held, 1);
  ctx.router.open('settings');
  await platform.settle();
  assert.equal(wake.held.value, false);
  assert.equal(platform.env.wake.held, 0);
  ctx.settings.set('keepScreenOn', false);
  ctx.router.back();
  await platform.settle();
  assert.equal(platform.env.wake.held, 0);
});

test('a dialog over the map keeps the lock', async () => {
  const { platform, ctx } = setUp({ on: true });
  await platform.settle();
  ctx.router.openDialog('date-dialog');
  await platform.settle();
  assert.equal(platform.env.wake.held, 1);
});

test('a hidden page loses the lock and asks again when it is shown (CFG-2, SITE-3)', async () => {
  const { platform, wake } = setUp({ on: true });
  await platform.settle();
  platform.env.wake.releaseAll();
  platform.env.set({ visible: false });
  await platform.settle();
  assert.equal(wake.held.value, false);
  const before = platform.env.wake.requests;
  platform.env.set({ visible: true });
  await platform.settle();
  assert.equal(platform.env.wake.requests, before + 1);
  assert.equal(wake.held.value, true);
  assert.equal(platform.env.wake.held, 1);
});

test('a lock that arrives after it is no longer wanted is released at once', async () => {
  const { platform, ctx, wake } = setUp({ on: true });
  ctx.router.open('search');
  await platform.settle();
  assert.equal(wake.held.value, false);
  assert.equal(platform.env.wake.held, 0);
});

test('a refused request holds nothing, and the next change asks again', async () => {
  const { platform, ctx, wake } = setUp();
  platform.env.wake.refuse = true;
  ctx.settings.set('keepScreenOn', true);
  await platform.settle();
  assert.equal(wake.held.value, false);
  platform.env.wake.refuse = false;
  ctx.router.open('settings');
  ctx.router.back();
  await platform.settle();
  assert.equal(wake.held.value, true);
});

test('where the browser has no screen wake lock nothing is asked for (CFG-2)', async () => {
  const { platform, wake } = setUp({ on: true, supported: false });
  await platform.settle();
  assert.equal(wake.supported, false);
  assert.equal(wake.held.value, false);
  assert.equal(platform.env.wake.requests, 0);
});
