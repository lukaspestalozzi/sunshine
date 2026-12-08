// The website's test runner (TEST-7): the cases (tests/cases/) and the scenarios of
// openspec/features/ (step definitions in tests/steps/, bound by playwright-bdd) run against the
// site built in test mode, which adds the case harness page. No retries: a test passes or fails on
// its only run. Every run writes test-results/report.json (tests/report/). Trust-critical (PROJ-3).
import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const scenariosDir = defineBddConfig({
  features: '../openspec/features/*.feature',
  steps: ['tests/steps/**/*.ts', 'tests/support/fixtures.ts'],
  outputDir: '.features-gen',
  tags: '@web',
  missingSteps: 'fail-on-gen',
  featuresRoot: '../openspec/features',
});

// SUNSHINE_PORT lets parallel runs (separate worktrees) each serve their own build.
const PORT = process.env.SUNSHINE_PORT ? Number(process.env.SUNSHINE_PORT) : 4173;

export default defineConfig({
  retries: 0,
  forbidOnly: true,
  fullyParallel: true,
  workers: process.env.SUNSHINE_WORKERS ? Number(process.env.SUNSHINE_WORKERS) : undefined,
  reporter: [['list'], ['./tests/report/sunshine-reporter.ts', { outputFile: 'test-results/report.json' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'cases', testDir: 'tests/cases', testMatch: /case-runner\.spec\.ts$/, use: { ...devices['Desktop Chrome'] } },
    { name: 'scenarios', testDir: scenariosDir, use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: `npx vite build --mode test --outDir dist-test --emptyOutDir && npx vite preview --mode test --outDir dist-test --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/tests/cases/harness.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
