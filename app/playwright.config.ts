import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/** The cloud machines of the project bring their own Chromium. */
const OWN_CHROMIUM = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  workers: 3,
  // Firefox draws the map without a graphics chip, and slowly.
  timeout: 60_000,
  use: { baseURL: 'http://localhost:4173/sunshine/next/', viewport: { width: 390, height: 844 } },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        launchOptions: existsSync(OWN_CHROMIUM) ? { executablePath: OWN_CHROMIUM } : {},
      },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        viewport: { width: 390, height: 844 },
        // Firefox gives a computer without a graphics chip no WebGL by itself.
        launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } },
      },
    },
  ],
  webServer: [
    { command: 'vite preview --port 4173 --strictPort --base /sunshine/next/', port: 4173, reuseExistingServer: !process.env.CI },
    { command: 'vite preview -c vite.contract.config.ts --port 4174 --strictPort', port: 4174, reuseExistingServer: !process.env.CI },
  ],
});
