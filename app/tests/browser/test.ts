import { test as base } from '@playwright/test';
import { MapPage } from './map-page.ts';

export { expect } from '@playwright/test';

/** For a test that measures time: it runs by itself, after the others, because tests beside it double the pauses. */
export const ALONE = { tag: '@alone' };

/**
 * A screen for each worker, as X11 names them (":101 :102"). Firefox needs a window to draw the map, and windows on one
 * screen cover each other: a covered one gets its frames late, and a drag of the mouse is lost when another one opens.
 */
const SCREENS = process.env.SCREENS?.split(' ');

export const test = base.extend<{ sunshine: MapPage }, object>({
  launchOptions: [
    async ({ launchOptions }, use, { parallelIndex }) => {
      if (!SCREENS) return use(launchOptions);
      const screen = SCREENS[parallelIndex];
      if (!screen) throw new Error(`No screen for worker ${parallelIndex}: SCREENS names ${SCREENS.length}`);
      await use({ ...launchOptions, env: { ...process.env, DISPLAY: screen } });
    },
    { scope: 'worker' },
  ],
  sunshine: async ({ page }, use) => {
    await use(new MapPage(page));
  },
});
