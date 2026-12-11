/**
 * The web scenarios (TEST-1, TEST-7) with Playwright 1.65.1 and playwright-bdd 9.2.1
 * (docs/web-architecture.md section 9). Trust-critical (PROJ-3).
 *
 * - Feature files: the runnable copies that `node tools/generate-features.mjs build/features` writes
 *   at the repository's root (STEPS.md 2.7); never committed. `SUNSHINE_FEATURES_DIR` points
 *   elsewhere (e.g. throwaway features). Only `@web` scenarios are generated (`npm run bdd:gen`).
 * - Step definitions: test/bdd/steps/, with the fixtures of test/bdd/support/.
 * - Projects: `functional`, every `@web` scenario that is not `@timing`, fully parallel and run in
 *   4 shards in CI (`--shard=i/4`); `timing`, the `@web` and `@timing` scenarios, serial on one
 *   worker (PERF-1).
 * - The e2e build (`dist-e2e/`, or `SUNSHINE_E2E_ROOT`) served on 127.0.0.1 at `SUNSHINE_E2E_PORT`
 *   (default 47000).
 * - The reporter test/bdd/support/reporter.ts writes the report of tools/report-format.md; the
 *   reporter test/bdd/support/shard.ts deals the tests of a `--shard=i/n` run out in turn, so that
 *   the shards take about equally long. A `--reporter` option on the command line replaces the
 *   reporters below, and with them the report: add `--reporter=list,./test/bdd/support/reporter.ts`
 *   to keep it (and `,./test/bdd/support/shard.ts` for the dealt shards).
 * - Browsers: the pinned builds that Playwright 1.65.1 installs (test/bdd/support/browsers.ts);
 *   run with PLAYWRIGHT_BROWSERS_PATH set to where they are installed.
 */
import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const port = Number(process.env['SUNSHINE_E2E_PORT'] ?? 47000);
const featuresDir = process.env['SUNSHINE_FEATURES_DIR'] ?? '../build/features';
const servedRoot = process.env['SUNSHINE_E2E_ROOT'] ?? 'dist-e2e';

const testDir = defineBddConfig({
  features: `${featuresDir}/*.feature`,
  featuresRoot: featuresDir,
  steps: ['test/bdd/support/fixtures.ts', 'test/bdd/steps/*.steps.ts'],
  outputDir: '.features-gen',
  // Every runnable copy of a @web scenario; manual checks have none (STEPS.md 2.6, 2.7).
  tags: '@web',
  // A step without a definition fails the generation; it is never skipped (TEST-7).
  missingSteps: 'fail-on-gen',
  // The definitions take every argument through one wrapper (test/bdd/support/define.ts), which
  // checks the count itself at run time.
  arityCheck: false,
});

export default defineConfig({
  testDir,
  // Playwright cleans its own output folder; the reports and the cases report lie beside it.
  outputDir: 'test-results/playwright',
  // Scenarios wait for the app in real time per step (test/bdd/support/limits.ts); a whole
  // scenario gets one hour.
  timeout: 3_600_000,
  expect: { timeout: 0 },
  retries: 0,
  forbidOnly: true,
  reporter: [['list'], ['./test/bdd/support/reporter.ts'], ['./test/bdd/support/shard.ts']],
  use: { trace: 'off', screenshot: 'off', video: 'off' },
  webServer: {
    command: `node test/bdd/support/serve.mjs ${servedRoot} ${port}`,
    url: `http://127.0.0.1:${port}/__sunshine-bdd-health`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
  projects: [
    { name: 'functional', grepInvert: /@timing/, fullyParallel: true },
    { name: 'timing', grep: /@timing/, fullyParallel: false, workers: 1 },
  ],
});
