// @ts-nocheck
// The tests that Stryker runs against each mutant (`npm run test:mutation`): the unit config with a
// longer test timeout, because instrumented code on a shared machine is many times slower, and
// without the performance tests, whose limits mean nothing there. No test file is changed.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  define: { __SUNSHINE_VERSION__: JSON.stringify(pkg.version) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: {
    include: ['test/unit/**/*.test.{ts,tsx}'],
    exclude: ['test/unit/**/perf*.test.ts'],
    environment: 'node',
    pool: 'forks',
    testTimeout: 900_000,
  },
});
