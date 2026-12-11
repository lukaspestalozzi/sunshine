// The website's unit and property tests: `npm run test:unit`. Node, no browser: the code under test
// takes its clock, transport, storage and workers as ports, which the tests replace.
import { defineConfig } from 'vitest/config';
import { versionName } from './scripts/version-name';

export default defineConfig({
  define: { __SUNSHINE_VERSION__: JSON.stringify(versionName(new URL('./', import.meta.url))) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: {
    include: ['test/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
    pool: 'forks',
    testTimeout: 60_000,
  },
});
