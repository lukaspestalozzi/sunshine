// The configuration of the scenario runner (D6.2). `web/scripts/scenarios.mjs` and
// `web/scripts/timing.mjs` start Playwright Test with it; they generate the features, write the
// list of the step files and choose the projects.
//
// No retries, no `only`, no skipped or pending test (QA-3): a scenario runs once and its result
// is its result.

import { defineConfig } from '@playwright/test';

/** A tag as a whole word of a test's title with its tags. */
const tag = (name: string): RegExp => new RegExp(`(^| )@${name}( |$)`);

const SELFTEST = tag('selftest');
const OTHER_ENGINE = [tag('browser-firefox'), tag('browser-webkit')];

export default defineConfig({
  testDir: '.',
  testMatch: 'runner.spec.ts',
  outputDir: '../../test-results',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  // The runner sets each scenario's own limit from its steps (5.5); this one holds before it does.
  timeout: 600_000,
  // CI runs each shard with 3 workers (DX-4).
  ...(process.env.CI ? { workers: 3 } : {}),
  reporter: [[process.env.CI ? 'dot' : 'list'], ['./reporter.ts']],
  use: {
    // What a failed scenario leaves for its reader (DX-5), under web/test-results/.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      // Every scenario that names no other engine, is no case scenario and no timing scenario.
      name: 'chromium',
      use: { browserName: 'chromium' },
      grepInvert: [...OTHER_ENGINE, tag('case'), tag('timing'), SELFTEST],
    },
    { name: 'firefox', use: { browserName: 'firefox' }, grep: tag('browser-firefox'), grepInvert: SELFTEST },
    { name: 'webkit', use: { browserName: 'webkit' }, grep: tag('browser-webkit'), grepInvert: SELFTEST },
    {
      // BUDGET-2: the timing scenarios, one after another (D6.3).
      name: 'timing',
      use: { browserName: 'chromium' },
      grep: tag('timing'),
      grepInvert: SELFTEST,
      fullyParallel: false,
      workers: 1,
    },
    // The hand-written features of tests/selftest/, against the stub page; outside the report.
    { name: 'selftest', use: { browserName: 'chromium' }, grep: SELFTEST },
  ],
});
