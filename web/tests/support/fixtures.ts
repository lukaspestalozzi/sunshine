// The playwright-bdd test of the scenarios (TEST-1, TEST-6, TEST-7): each scenario gets a fresh
// simulated world (world.ts) in a browser that reaches the simulated servers (servers.ts) for
// every host but the website's own origin. A request outside the simulated servers and the
// website's origin, or an elevation tile outside the named tile sets, fails the scenario at its
// end. Trust-critical (PROJ-3).

import { expect } from '@playwright/test';
import { test as base, createBdd } from 'playwright-bdd';
import type { Browser } from '@playwright/test';
import { browserEnv, simulatedServers, type ServerInfo } from './servers';
import { World } from './world';

/** The longest a scenario may take: its waits are bounded by their own limits (STEPS.md). */
const SCENARIO_TIMEOUT_MS = 30 * 60 * 1000;

export const test = base.extend<{ world: World }, { simServers: ServerInfo; simBrowser: Browser }>({
  simServers: [
    async ({}, use) => {
      const s = await simulatedServers();
      await use(s);
    },
    { scope: 'worker' },
  ],
  simBrowser: [
    async ({ playwright, simServers }, use) => {
      const browser = await playwright.chromium.launch({
        headless: true,
        env: browserEnv(),
        args: simServers.args,
      });
      await use(browser);
      await browser.close();
    },
    { scope: 'worker' },
  ],
  world: async ({ simBrowser, simServers, baseURL }, use, testInfo) => {
    testInfo.setTimeout(SCENARIO_TIMEOUT_MS);
    const world = new World(simBrowser, simServers, baseURL!, testInfo);
    try {
      await use(world);
    } finally {
      const violations = [...world.violations];
      const errors = [...world.pageErrors];
      await world.dispose();
      if (errors.length) await testInfo.attach('page errors', { body: errors.join('\n'), contentType: 'text/plain' });
      expect(violations, 'requests outside the simulated world (TEST-6, NET-3, B.11)').toEqual([]);
    }
  },
});

export const { Given, When, Then, Step } = createBdd(test);
