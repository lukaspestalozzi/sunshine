/**
 * The fixtures of the web definitions: one `ScenarioWorld` per scenario (STEPS.md 4: each scenario
 * starts a new world with a freshly installed app) and one pool of the pinned browsers per worker.
 */
import { resolve } from 'node:path';
import { test as base } from 'playwright-bdd';
import { BrowserPool } from './browsers';
import { ScenarioWorld } from './world';

/** The port of the static server of the e2e build (playwright.config.ts). */
export const E2E_PORT = Number(process.env['SUNSHINE_E2E_PORT'] ?? 47000);
/** The website's origin in the tests: the `<origin>` of STEPS.md 3.2. */
export const ORIGIN = `http://127.0.0.1:${E2E_PORT}`;
/** The folder that the static server serves (playwright.config.ts): the website's build output
 *  (step 243). Relative to `web/`, where Playwright runs. */
export const E2E_ROOT = resolve(process.env['SUNSHINE_E2E_ROOT'] ?? 'dist-e2e');

export const test = base.extend<{ world: ScenarioWorld }, { browserPool: BrowserPool }>({
  browserPool: [
    async ({ playwright }, use) => {
      const pool = new BrowserPool(playwright);
      await use(pool);
      await pool.closeAll();
    },
    { scope: 'worker' },
  ],
  world: async ({ browserPool }, use, testInfo) => {
    const world = new ScenarioWorld(browserPool, testInfo, ORIGIN);
    await use(world);
    await world.dispose();
  },
});
