import { test as base } from '@playwright/test';
import { MapPage } from './map-page.ts';

export { expect } from '@playwright/test';

/** For a test that measures time: it runs by itself, after the others, because tests beside it double the pauses. */
export const ALONE = { tag: '@alone' };

export const test = base.extend<{ sunshine: MapPage }>({
  sunshine: async ({ page }, use) => {
    await use(new MapPage(page));
  },
});
