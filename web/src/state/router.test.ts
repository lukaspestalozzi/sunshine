import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import { createFakePlatform, type FakePlatform } from '../platform/testing.ts';
import { createRouter, type Router } from './router.ts';

function setUp(): { platform: FakePlatform; router: Router } {
  const platform = createFakePlatform();
  const router = createRouter({ platform } as unknown as AppContext);
  return { platform, router };
}

test('a launch is on the map, with no dialog and no history entry', () => {
  const { platform, router } = setUp();
  assert.equal(router.page.value, 'map');
  assert.equal(router.dialog.value, null);
  assert.deepEqual(router.pages?.value, []);
  assert.equal(platform.env.historyDepth, 0);
});

test('opening a page adds a history entry; the back arrow takes it away again (SITE-3, VIEW-2)', async () => {
  const { platform, router } = setUp();
  router.open('settings');
  assert.equal(router.page.value, 'settings');
  assert.equal(platform.env.historyDepth, 1);
  router.back();
  assert.equal(router.page.value, 'map');
  await platform.settle();
  assert.equal(platform.env.historyDepth, 0);
  // The app's own back is no second back.
  assert.equal(router.page.value, 'map');
});

test("the browser's back goes up one level at a time (VIEW-2)", async () => {
  const { platform, router } = setUp();
  router.open('settings');
  router.open('custom-resolution');
  assert.deepEqual(router.pages?.value, ['settings', 'custom-resolution']);
  assert.equal(platform.env.historyDepth, 2);
  platform.env.browserBack();
  assert.equal(router.page.value, 'settings');
  assert.equal(platform.env.historyDepth, 1);
  platform.env.browserBack();
  assert.equal(router.page.value, 'map');
  assert.equal(platform.env.historyDepth, 0);
  // On the map the browser leaves the website: the router has nothing left to close.
  platform.env.browserBack();
  assert.equal(router.page.value, 'map');
});

test('a dialog is one level above its page, with an entry of its own', async () => {
  const { platform, router } = setUp();
  router.open('settings');
  router.openDialog('choice-dialog');
  assert.equal(router.dialog.value, 'choice-dialog');
  assert.equal(router.page.value, 'settings');
  assert.equal(platform.env.historyDepth, 2);
  router.back();
  assert.equal(router.dialog.value, null);
  assert.equal(router.page.value, 'settings');
  await platform.settle();
  assert.equal(platform.env.historyDepth, 1);
  router.openDialog('choice-dialog');
  platform.env.browserBack();
  assert.equal(router.dialog.value, null);
  assert.equal(router.page.value, 'settings');
  router.openDialog('choice-dialog');
  router.closeDialog();
  await platform.settle();
  assert.equal(router.dialog.value, null);
  assert.equal(router.page.value, 'settings');
  assert.equal(platform.env.historyDepth, 1);
  // closeDialog without a dialog does nothing.
  router.closeDialog();
  await platform.settle();
  assert.equal(router.page.value, 'settings');
});

test('at most one dialog: a second one takes the place and the entry of the first', () => {
  const { platform, router } = setUp();
  router.openDialog('date-dialog');
  router.openDialog('date-dialog');
  assert.equal(platform.env.historyDepth, 1);
  router.openDialog('time-dialog');
  assert.equal(router.dialog.value, 'time-dialog');
  assert.equal(platform.env.historyDepth, 1);
});

test('opening a page while a dialog is open leaves the dialog first', async () => {
  const { platform, router } = setUp();
  router.openDialog('date-dialog');
  router.open('search');
  assert.equal(router.dialog.value, null);
  assert.equal(router.page.value, 'search');
  await platform.settle();
  assert.equal(platform.env.historyDepth, 1);
});

test('opening the page that is open does nothing', () => {
  const { platform, router } = setUp();
  router.open('search');
  router.open('search');
  assert.deepEqual(router.pages?.value, ['search']);
  assert.equal(platform.env.historyDepth, 1);
});

test('back on the map does nothing', async () => {
  const { platform, router } = setUp();
  router.back();
  await platform.settle();
  assert.equal(router.page.value, 'map');
  assert.equal(platform.env.historyDepth, 0);
});

test('backToMap leaves every level and every entry (VIEW-3)', async () => {
  const { platform, router } = setUp();
  router.open('settings');
  router.open('custom-resolution');
  router.openDialog('some-dialog');
  router.backToMap();
  assert.equal(router.page.value, 'map');
  assert.equal(router.dialog.value, null);
  await platform.settle();
  assert.equal(platform.env.historyDepth, 0);
  // Nothing of the app's own backs is taken for the browser's.
  router.open('search');
  await platform.settle();
  assert.equal(router.page.value, 'search');
  assert.equal(platform.env.historyDepth, 1);
});

test("a page opened while the app's own back is in flight keeps the entries in step", async () => {
  const { platform, router } = setUp();
  router.open('settings');
  router.back();
  router.open('settings');
  assert.equal(router.page.value, 'settings');
  await platform.settle();
  assert.equal(platform.env.historyDepth, 1);
  platform.env.browserBack();
  assert.equal(router.page.value, 'map');
  assert.equal(platform.env.historyDepth, 0);
});

test('a page opened and left before its entry was added adds and removes nothing', async () => {
  const { platform, router } = setUp();
  router.open('settings');
  router.back();
  router.open('search');
  router.back();
  await platform.settle();
  assert.equal(router.page.value, 'map');
  assert.equal(platform.env.historyDepth, 0);
});

test('onLeave is called when the page is left, by any back, and not when a page covers it (CFG-1)', async () => {
  const { platform, router } = setUp();
  const calls: string[] = [];
  const stop = router.onLeave('custom-resolution', () => calls.push('custom'));
  router.onLeave('settings', () => calls.push('settings'));
  router.open('settings');
  router.open('custom-resolution');
  assert.deepEqual(calls, []);
  router.back();
  assert.deepEqual(calls, ['custom']);
  await platform.settle();
  router.open('custom-resolution');
  platform.env.browserBack();
  assert.deepEqual(calls, ['custom', 'custom']);
  router.open('custom-resolution');
  router.backToMap();
  assert.deepEqual(calls, ['custom', 'custom', 'custom', 'settings']);
  stop();
  router.open('custom-resolution');
  router.back();
  await platform.settle();
  assert.deepEqual(calls, ['custom', 'custom', 'custom', 'settings']);
});

test('a dialog that is left calls no page listener', () => {
  const { router } = setUp();
  const calls: string[] = [];
  router.onLeave('settings', () => calls.push('settings'));
  router.open('settings');
  router.openDialog('choice-dialog');
  router.back();
  assert.deepEqual(calls, []);
});
