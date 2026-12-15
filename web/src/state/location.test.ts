import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Signal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { LatLon } from '../core/types.ts';
import { DEFAULT_SETTINGS, type Settings } from '../data/settings-format.ts';
import { createEngineStats } from '../engine/stats.ts';
import { createFakePlatform, type FakePlatform } from '../platform/testing.ts';
import type { Camera } from './camera.ts';
import {
  createLocationController,
  FRESH_MS,
  type LocationController,
  MIN_INTERVAL_MS,
  NOTICE_MS,
  NOTICE_TEXTS,
} from './location.ts';

const INTERLAKEN: LatLon = { lat: 46.6863, lon: 7.8632 };
const GRINDELWALD: LatLon = { lat: 46.6242, lon: 8.0414 };
const LAUTERBRUNNEN: LatLon = { lat: 46.5935, lon: 7.9091 };

interface Made {
  platform: FakePlatform;
  location: LocationController;
  ctx: AppContext;
  page: Signal<'map' | 'settings' | 'search' | 'custom-resolution'>;
  values: Signal<Settings>;
  camera: Signal<Camera>;
  movedByUser: Signal<boolean>;
  jumps: Partial<Camera>[];
}

async function make(
  options: { permission?: PermissionState | 'unsupported'; settings?: Partial<Settings>; reducedMotion?: boolean } = {},
): Promise<Made> {
  const platform = createFakePlatform({ env: { reducedMotion: options.reducedMotion ?? false } });
  platform.env.geo.permission = options.permission ?? 'prompt';
  const values = signal<Settings>({ ...DEFAULT_SETTINGS, ...options.settings });
  const page = signal<'map' | 'settings' | 'search' | 'custom-resolution'>('map');
  const camera = signal<Camera>({ centre: INTERLAKEN, zoom: 12 });
  const movedByUser = signal(false);
  const jumps: Partial<Camera>[] = [];
  const partial = { platform } as unknown as AppContext;
  const stats = createEngineStats(partial);
  const ctx = {
    platform,
    stats,
    settings: {
      values,
      set<K extends keyof Settings>(key: K, value: Settings[K]) {
        values.value = { ...values.value, [key]: value };
      },
    },
    router: { page },
    camera: {
      camera,
      movedByUser,
      jumpTo(to: Partial<Camera>) {
        jumps.push(to);
        camera.value = { centre: to.centre ?? camera.value.centre, zoom: to.zoom ?? camera.value.zoom };
      },
    },
  } as unknown as AppContext;
  const location = createLocationController(ctx);
  await platform.settle();
  return { platform, location, ctx, page, values, camera, movedByUser, jumps };
}

const running = (m: Made): number => m.platform.env.geo.watches.filter((w) => !w.stopped).length;
const report = (m: Made, p: LatLon, accuracy = 10): void =>
  m.platform.env.geo.fix({ latitude: p.lat, longitude: p.lon, accuracy });

// --- launch (STATE-3, SITE-5, POS-2) ---------------------------------------------------------------------

test('at launch the button is idle, with no position and no notice', async () => {
  const m = await make({ permission: 'granted' });
  assert.equal(m.location.button.value, 'idle');
  assert.equal(m.location.fix.value, null);
  assert.equal(m.location.notice.value, null);
  assert.equal(m.location.icon?.value, 'steady');
});

test('access granted in an earlier visit starts positions at launch without a tap, at the highest accuracy', async () => {
  const m = await make({ permission: 'granted' });
  assert.equal(running(m), 1);
  const options = m.platform.env.geo.watches[0]?.options;
  assert.equal(options?.enableHighAccuracy, true);
  assert.equal(options?.maximumAge, 0);
  assert.deepEqual(m.ctx.stats.positions.options, options);
});

test('nothing asks for access at launch while it is not decided or refused', async () => {
  for (const permission of ['prompt', 'denied', 'unsupported'] as const) {
    const m = await make({ permission });
    assert.equal(m.platform.env.geo.watches.length, 0, permission);
  }
});

// --- POS-1: the button --------------------------------------------------------------------------------

test('a tap moves the idle button to waiting, which asks for positions, and a second tap back to idle', async () => {
  const m = await make();
  m.location.tap();
  assert.equal(m.location.button.value, 'waiting');
  assert.equal(m.location.icon?.value, 'pulsing');
  assert.equal(running(m), 1);
  m.location.tap();
  assert.equal(m.location.button.value, 'idle');
  assert.equal(m.location.icon?.value, 'steady');
  assert.equal(running(m), 0, 'without access the request of the tap ends with it');
});

test('a second tap keeps the request where access is granted', async () => {
  const m = await make({ permission: 'granted' });
  m.location.tap();
  assert.equal(m.location.button.value, 'waiting');
  m.location.tap();
  assert.equal(m.location.button.value, 'idle');
  assert.equal(running(m), 1);
});

test('the waiting icon is dimmed under reduced motion, and follows a change of the setting', async () => {
  const m = await make({ reducedMotion: true });
  m.location.tap();
  assert.equal(m.location.icon?.value, 'dimmed');
  m.platform.env.set({ reducedMotion: false });
  assert.equal(m.location.icon?.value, 'pulsing');
});

test('a fresh position makes the idle button ready without a tap, and does not move the map', async () => {
  const m = await make({ permission: 'granted' });
  report(m, GRINDELWALD);
  assert.equal(m.location.button.value, 'ready');
  assert.deepEqual(m.location.fix.value?.position, GRINDELWALD);
  assert.equal(m.location.fix.value?.fresh, true);
  assert.deepEqual(m.jumps, []);
});

test('a fresh position makes the waiting button ready and does not move the map until the next tap', async () => {
  const m = await make({ permission: 'granted' });
  m.location.tap();
  report(m, GRINDELWALD);
  assert.equal(m.location.button.value, 'ready');
  assert.deepEqual(m.jumps, []);
  m.location.tap();
  assert.deepEqual(m.jumps, [{ centre: GRINDELWALD }]);
  assert.equal(m.location.button.value, 'ready');
});

test('a tap on the ready button centres on the latest position, keeping the zoom', async () => {
  const m = await make({ permission: 'granted' });
  report(m, GRINDELWALD);
  m.platform.advance(2000);
  report(m, LAUTERBRUNNEN);
  m.location.tap();
  assert.deepEqual(m.jumps, [{ centre: LAUTERBRUNNEN }]);
  assert.equal(m.camera.value.zoom, 12);
});

test('the position is fresh for F = 30 s; then it is old and the button idle', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  m.platform.advance(FRESH_MS - 1);
  assert.equal(m.location.fix.value?.fresh, true);
  assert.equal(m.location.button.value, 'ready');
  m.platform.advance(1);
  assert.equal(m.location.fix.value?.fresh, false);
  assert.equal(m.location.button.value, 'idle');
  assert.ok(FRESH_MS >= 20_000 && FRESH_MS <= 60_000);
});

test('a later position is fresh for its own F', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  m.platform.advance(45_000);
  report(m, GRINDELWALD);
  m.platform.advance(19_000);
  assert.equal(m.location.button.value, 'ready');
  assert.equal(m.location.fix.value?.fresh, true);
  m.platform.advance(11_000);
  assert.equal(m.location.button.value, 'idle');
});

test('a tap on the idle button with an old position waits and does not move the map', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  m.platform.advance(61_000);
  m.location.tap();
  assert.equal(m.location.button.value, 'waiting');
  assert.deepEqual(m.jumps, []);
  assert.equal(m.location.fix.value?.fresh, false);
});

// --- POS-5: updates --------------------------------------------------------------------------------------

test('at most one position is taken per second; positions at the same instant give one', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  report(m, GRINDELWALD);
  m.platform.advance(500);
  report(m, GRINDELWALD);
  m.platform.advance(MIN_INTERVAL_MS - 500 - 1);
  report(m, GRINDELWALD);
  assert.equal(m.ctx.stats.positions.taken.length, 1);
  assert.deepEqual(m.location.fix.value?.position, INTERLAKEN);
  m.platform.advance(1);
  report(m, LAUTERBRUNNEN);
  assert.equal(m.ctx.stats.positions.taken.length, 2);
  assert.deepEqual(m.ctx.stats.positions.taken[1]?.position, LAUTERBRUNNEN);
  assert.equal(m.ctx.stats.positions.taken[1]?.at, m.platform.clock.now());
});

test('updates stop on every page and go on when the map shows again', async () => {
  const m = await make({ permission: 'granted' });
  assert.equal(running(m), 1);
  m.page.value = 'settings';
  assert.equal(running(m), 0);
  m.page.value = 'map';
  assert.equal(running(m), 1);
  m.page.value = 'search';
  assert.equal(running(m), 0);
  m.page.value = 'custom-resolution';
  assert.equal(running(m), 0);
  m.page.value = 'map';
  assert.equal(running(m), 1);
});

test('a position that reaches a request while a page is open is not taken', async () => {
  const m = await make({ permission: 'granted' });
  const watch = m.platform.env.geo.watches[0];
  m.page.value = 'settings';
  // A browser may still deliver a position that it had queued for the stopped request.
  (watch as unknown as { onFix(p: GeolocationPosition): void }).onFix({
    coords: { latitude: 46, longitude: 8, accuracy: 10 },
    timestamp: 0,
  } as GeolocationPosition);
  assert.equal(m.ctx.stats.positions.taken.length, 0);
  assert.equal(m.location.fix.value, null);
});

test('updates stop in the background; the position is old after the return until a new one arrives', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  m.platform.env.set({ visible: false });
  assert.equal(running(m), 0);
  m.platform.env.set({ visible: true });
  await m.platform.settle();
  assert.equal(running(m), 1);
  assert.equal(m.location.fix.value?.fresh, false);
  assert.equal(m.location.button.value, 'idle');
  m.platform.advance(2000);
  report(m, GRINDELWALD);
  assert.equal(m.location.fix.value?.fresh, true);
  assert.equal(m.location.button.value, 'ready');
});

test('after the return the first position is taken at once, also within a second of the last one', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  m.platform.env.set({ visible: false });
  m.platform.env.set({ visible: true });
  await m.platform.settle();
  assert.equal(m.location.fix.value?.fresh, false);
  report(m, INTERLAKEN);
  assert.equal(m.location.fix.value?.fresh, true);
  assert.equal(m.location.button.value, 'ready');
  assert.equal(m.ctx.stats.positions.taken.length, 2);
  // The limit holds again for the positions that follow.
  report(m, GRINDELWALD);
  assert.deepEqual(m.location.fix.value?.position, INTERLAKEN);
});

test('a waiting tap ends when the map screen is left', async () => {
  const m = await make();
  m.location.tap();
  m.page.value = 'settings';
  assert.equal(m.location.button.value, 'idle');
  assert.equal(running(m), 0);
});

// --- POS-2, POS-3: permission and notices ------------------------------------------------------------------

test('a tap while access is refused for good shows the notice for 8 s, and asks nothing', async () => {
  const m = await make({ permission: 'denied' });
  m.location.tap();
  assert.equal(m.platform.env.geo.watches.length, 0);
  assert.deepEqual(m.location.notice.value, { kind: 'access-off', text: 'Location access is off for Sunshine.' });
  assert.equal(m.location.button.value, 'idle');
  m.platform.advance(NOTICE_MS - 1);
  assert.notEqual(m.location.notice.value, null);
  m.platform.advance(1);
  assert.equal(m.location.notice.value, null);
});

test('a tap while the location is switched off shows its notice; a new notice replaces the old one', async () => {
  const m = await make({ permission: 'denied' });
  m.location.tap();
  m.platform.advance(3000);
  m.platform.env.geo.setPermission('granted');
  assert.equal(running(m), 1);
  m.platform.env.geo.error(2);
  assert.equal(m.location.notice.value?.kind, 'access-off', 'no notice without a tap');
  m.location.tap();
  assert.equal(m.platform.env.geo.watches.length, 2, 'the tap makes a new request');
  m.platform.env.geo.error(2);
  assert.deepEqual(m.location.notice.value, { kind: 'switched-off', text: NOTICE_TEXTS['switched-off'] });
  assert.equal(m.location.button.value, 'idle');
  m.platform.advance(NOTICE_MS - 1);
  assert.equal(m.location.notice.value?.kind, 'switched-off', 'the new notice has its own 8 s');
});

test('the answer at the prompt that a tap opened shows nothing', async () => {
  for (const answer of ['refuse', 'refuse for good'] as const) {
    const m = await make();
    m.location.tap();
    if (answer === 'refuse for good') m.platform.env.geo.setPermission('denied');
    m.platform.env.geo.error(1);
    assert.equal(m.location.button.value, 'idle', answer);
    assert.equal(m.location.notice.value, null, answer);
    assert.equal(running(m), 0, answer);
  }
});

test('a tap asks again after a refusal that was not for good, and shows the notice after one for good', async () => {
  const m = await make();
  m.location.tap();
  m.platform.env.geo.error(1);
  m.location.tap();
  assert.equal(m.location.button.value, 'waiting');
  assert.equal(running(m), 1);
  m.platform.env.geo.setPermission('denied');
  m.location.tap();
  assert.equal(m.location.notice.value?.kind, 'access-off');
});

test('access allowed at the prompt lets the tap go on as a tap with access', async () => {
  const m = await make();
  m.location.tap();
  m.platform.env.geo.setPermission('granted');
  assert.equal(m.location.button.value, 'waiting');
  assert.equal(running(m), 1);
  assert.equal(m.location.accessMissing.value, false);
  report(m, INTERLAKEN);
  assert.equal(m.location.button.value, 'ready');
});

test('a withdrawn access removes the dot without a notice', async () => {
  for (const to of ['prompt', 'denied'] as const) {
    const m = await make({ permission: 'granted' });
    report(m, INTERLAKEN);
    m.platform.env.geo.setPermission(to);
    m.platform.env.geo.error(1);
    assert.equal(m.location.fix.value, null, to);
    assert.equal(m.location.button.value, 'idle', to);
    assert.equal(m.location.notice.value, null, to);
    assert.equal(running(m), 0, to);
  }
});

test('a request that the browser ends although access read as granted removes the dot without a notice', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  m.platform.env.geo.error(1);
  assert.equal(m.location.fix.value, null);
  assert.equal(m.location.notice.value, null);
  assert.equal(running(m), 0, 'not asked again in a loop');
});

test('a withdrawn access found at the return removes the dot without a notice', async () => {
  const m = await make({ permission: 'granted' });
  report(m, INTERLAKEN);
  m.platform.env.set({ visible: false });
  m.platform.env.geo.permission = 'denied';
  m.platform.env.set({ visible: true });
  await m.platform.settle();
  assert.equal(m.location.fix.value, null);
  assert.equal(m.location.notice.value, null);
  assert.equal(running(m), 0);
});

test('access granted in the settings while in the background shows the dot with the next position', async () => {
  const m = await make();
  m.platform.env.set({ visible: false });
  m.platform.env.geo.setPermission('granted');
  assert.equal(running(m), 0);
  m.platform.env.set({ visible: true });
  await m.platform.settle();
  assert.equal(running(m), 1);
  report(m, INTERLAKEN);
  assert.equal(m.location.fix.value?.fresh, true);
});

test('where the browser has no permission interface, a refusal shows the notice', async () => {
  const m = await make({ permission: 'unsupported' });
  m.location.tap();
  m.platform.env.geo.error(1);
  assert.equal(m.location.notice.value?.kind, 'access-off');
  assert.equal(m.location.accessMissing.value, true);
});

// --- Start at My location (VIEW-9, POS-2) -----------------------------------------------------------------

test('Start at My location moves the map once, keeping the zoom, to the first fresh position', async () => {
  const m = await make({ permission: 'granted', settings: { startAt: 'my-location' } });
  report(m, LAUTERBRUNNEN);
  assert.deepEqual(m.jumps, [{ centre: LAUTERBRUNNEN }]);
  m.platform.advance(2000);
  report(m, GRINDELWALD);
  assert.equal(m.jumps.length, 1);
});

test('Start at My location does not move the map after the camera has moved', async () => {
  const m = await make({ permission: 'granted', settings: { startAt: 'my-location' } });
  m.camera.value = { centre: GRINDELWALD, zoom: 12 };
  report(m, LAUTERBRUNNEN);
  assert.deepEqual(m.jumps, []);
});

test('Start at My location does not move the map after the user has moved it', async () => {
  const m = await make({ permission: 'granted', settings: { startAt: 'my-location' } });
  m.movedByUser.value = true;
  report(m, LAUTERBRUNNEN);
  assert.deepEqual(m.jumps, []);
});

test('Start at My location without access at launch stays silently', async () => {
  const m = await make({ permission: 'prompt', settings: { startAt: 'my-location' } });
  assert.equal(m.platform.env.geo.watches.length, 0);
  m.location.tap();
  m.platform.env.geo.setPermission('granted');
  report(m, LAUTERBRUNNEN);
  assert.deepEqual(m.jumps, []);
  assert.equal(m.location.notice.value, null);
});

test('choosing My location asks for access where it is not decided, and the note follows the access', async () => {
  const m = await make();
  m.page.value = 'settings';
  assert.equal(m.location.accessMissing.value, true);
  m.values.value = { ...m.values.value, startAt: 'my-location' };
  assert.equal(running(m), 1, 'the request opens the prompt');
  m.platform.env.geo.setPermission('granted');
  assert.equal(m.location.accessMissing.value, false);
  assert.equal(running(m), 0, 'no positions on the Settings page');
});

test('choosing My location after a refusal that is not for good keeps the note', async () => {
  const m = await make();
  m.page.value = 'settings';
  m.values.value = { ...m.values.value, startAt: 'my-location' };
  m.platform.env.geo.error(1);
  assert.equal(running(m), 0);
  assert.equal(m.location.accessMissing.value, true);
  assert.equal(m.location.notice.value, null);
});

test('choosing My location asks nothing where access is refused for good or granted', async () => {
  for (const permission of ['denied', 'granted'] as const) {
    const m = await make({ permission });
    m.page.value = 'settings';
    m.values.value = { ...m.values.value, startAt: 'my-location' };
    assert.equal(running(m), 0, permission);
    assert.equal(m.location.accessMissing.value, permission === 'denied', permission);
  }
});
