import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { createCdp } from './cdp.ts';
import type { World } from './world.ts';

test('the CDP session is the app page’s, in Chromium only', async () => {
  const session = { send: async () => ({}) };
  const page = { context: () => ({ newCDPSession: async () => session }) } as unknown as Page;
  const chromium = createCdp({ engine: 'chromium' } as unknown as World);
  assert.equal(chromium.available, true);
  assert.throws(() => chromium.session('the text size'), /needs the app's page/);
  await chromium.pageMade?.(page);
  assert.equal(chromium.session('the text size'), session);
  const firefox = createCdp({ engine: 'firefox' } as unknown as World);
  assert.equal(firefox.available, false);
  await firefox.pageMade?.(page);
  assert.throws(
    () => firefox.session('the text size'),
    /the text size is available in Chromium only \(D5\.5\), not in firefox/,
  );
});
