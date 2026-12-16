import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakePage, install } from './stand-in-env.ts';
import { installVisibility, type VisibilityDriver } from './visibility.ts';
import { installWakeLock, type WakeLockDriver } from './wake-lock.ts';

function page(supported: boolean) {
  const p = fakePage();
  install(p, installVisibility, { visible: true });
  install(p, installWakeLock, { supported });
  return {
    page: p,
    visibility: p.world.visibility as VisibilityDriver,
    wakeLock: p.world.wakeLock as WakeLockDriver,
    request: () =>
      p.run<Promise<EventTarget & { released: boolean; release(): Promise<void> }>>(
        "navigator.wakeLock.request('screen')",
      ),
  };
}

test('a lock is held from its request until its release, and the release fires once', async () => {
  const { wakeLock, request } = page(true);
  assert.equal(wakeLock.held(), false);
  const sentinel = await request();
  assert.equal(wakeLock.held(), true);
  let releases = 0;
  sentinel.addEventListener('release', () => releases++);
  await sentinel.release();
  await sentinel.release();
  assert.equal(sentinel.released, true);
  assert.equal(releases, 1);
  assert.equal(wakeLock.held(), false);
  assert.deepEqual(
    [...wakeLock.log()].map((e) => e.kind),
    ['request', 'release'],
  );
  assert.ok(wakeLock.log().every((e) => typeof e.at === 'number'));
});

test('a held lock is released when the page becomes hidden, and a request while hidden is refused', async () => {
  const { visibility, wakeLock, request } = page(true);
  const sentinel = await request();
  let released = false;
  sentinel.addEventListener('release', () => {
    released = true;
  });
  visibility.set(false);
  assert.equal(released, true);
  assert.equal(wakeLock.held(), false);
  await assert.rejects(request(), (error: Error) => error.name === 'NotAllowedError');
  visibility.set(true);
  await request();
  assert.equal(wakeLock.held(), true);
  assert.deepEqual(
    [...wakeLock.log()].map((e) => e.kind),
    ['request', 'release', 'request'],
  );
});

test('a type other than screen is refused', async () => {
  const { page: p } = page(true);
  await assert.rejects(p.run<Promise<unknown>>("navigator.wakeLock.request('system')"), TypeError);
});

test('step 50: the browser offers no wake lock at all', () => {
  const { page: p, wakeLock } = page(false);
  assert.equal(p.run("'wakeLock' in navigator"), false);
  assert.equal(p.run("'WakeLock' in window || 'WakeLockSentinel' in window"), false);
  assert.equal(wakeLock.held(), false);
  assert.equal(wakeLock.log().length, 0);
});
