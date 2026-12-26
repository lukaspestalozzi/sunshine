import { test as base } from '@playwright/test';
import { MapPage } from './map-page.ts';

export { expect } from '@playwright/test';

export const test = base.extend<{ sunshine: MapPage }>({
  sunshine: async ({ page }, use) => {
    await use(new MapPage(page));
  },
});
