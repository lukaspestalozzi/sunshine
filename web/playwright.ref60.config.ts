/**
 * The check of spec 9.6 that the app itself shows REF-60 in its headline
 * (test/acceptance/ref60-headline.spec.ts): `npm run test:ref60`, after `npm run build:e2e`.
 *
 * A config of its own, not a project of playwright.config.ts: the check is no scenario, so it must
 * not reach the scenario report (TEST-7), and its reporters are Playwright's own only. It serves the
 * e2e build and launches the pinned Chromium exactly as the scenarios do: the same static server,
 * the same `SUNSHINE_E2E_PORT` (default 47000) and `SUNSHINE_E2E_ROOT`, and the scenario world's
 * fixtures. Run it with PLAYWRIGHT_BROWSERS_PATH set where Playwright 1.65.1 installed its browsers.
 */
import { defineConfig } from '@playwright/test';

const port = Number(process.env['SUNSHINE_E2E_PORT'] ?? 47000);
const servedRoot = process.env['SUNSHINE_E2E_ROOT'] ?? 'dist-e2e';

export default defineConfig({
  testDir: 'test/acceptance',
  testMatch: 'ref60-headline.spec.ts',
  // Apart from the scenarios' output folder, which Playwright cleans at each run.
  outputDir: 'test-results/ref60-playwright',
  timeout: 900_000,
  expect: { timeout: 0 },
  retries: 0,
  forbidOnly: true,
  workers: 1,
  // On GitHub, a failure is also an annotation of the run.
  reporter: process.env['GITHUB_ACTIONS'] ? [['list'], ['github']] : [['list']],
  use: { trace: 'off', screenshot: 'off', video: 'off' },
  webServer: {
    command: `node test/bdd/support/serve.mjs ${servedRoot} ${port}`,
    url: `http://127.0.0.1:${port}/__sunshine-bdd-health`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
