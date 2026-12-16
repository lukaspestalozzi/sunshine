import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import { createFakePlatform } from '../platform/testing.ts';
import { createConnectivity } from './connectivity.ts';

const make = (online: boolean) => {
  const p = createFakePlatform({ env: { online } });
  return { p, c: createConnectivity({ platform: p } as unknown as AppContext) };
};

test('online is what the browser reports at the start', () => {
  assert.equal(make(true).c.online.value, true);
  assert.equal(make(false).c.online.value, false);
  assert.equal(make(false).c.returned.value, 0);
});

test('online follows the browser; returned bumps each time the network returns, not when it goes', () => {
  const { p, c } = make(true);
  p.env.set({ online: false });
  assert.equal(c.online.value, false);
  assert.equal(c.returned.value, 0);
  p.env.set({ online: true });
  assert.equal(c.online.value, true);
  assert.equal(c.returned.value, 1);
  p.env.set({ online: false });
  p.env.set({ online: true });
  assert.equal(c.returned.value, 2);
});

test('a repeated report of the same state changes nothing', () => {
  const p = createFakePlatform();
  const listeners: ((on: boolean) => void)[] = [];
  const env = { ...p.env, onOnline: (fn: (on: boolean) => void) => void listeners.push(fn) };
  const c = createConnectivity({ platform: { ...p, env } } as unknown as AppContext);
  for (const fn of listeners) fn(true);
  assert.equal(c.returned.value, 0);
  for (const fn of listeners) fn(false);
  for (const fn of listeners) fn(false);
  for (const fn of listeners) fn(true);
  for (const fn of listeners) fn(true);
  assert.equal(c.returned.value, 1);
  assert.equal(c.online.value, true);
});
