import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakePage, install } from './stand-in-env.ts';
import { installVisibility, type VisibilityDriver } from './visibility.ts';

test('the page is visible or hidden as the harness says, with one event per change', () => {
  const page = fakePage();
  install(page, installVisibility, { visible: true });
  const driver = page.world.visibility as VisibilityDriver;
  const heard: string[] = [];
  page.document.addEventListener('visibilitychange', () => heard.push(page.run('document.visibilityState')));
  assert.equal(page.run('document.visibilityState'), 'visible');
  assert.equal(page.run('document.hidden'), false);
  driver.set(false);
  assert.equal(page.run('document.visibilityState'), 'hidden');
  assert.equal(page.run('document.hidden'), true);
  assert.equal(driver.visible(), false);
  driver.set(false);
  driver.set(true);
  assert.deepEqual(heard, ['hidden', 'visible']);
});

test('a page can load hidden', () => {
  const page = fakePage();
  install(page, installVisibility, { visible: false });
  assert.equal(page.run('document.visibilityState'), 'hidden');
});
