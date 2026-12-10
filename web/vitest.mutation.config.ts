// The test suites that Stryker runs against each mutant (`npm run test:mutation`): the unit and
// property tests and the case runner together, so that both kill mutants. The case file keeps its
// own sequential order; the unit files run in parallel with it.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  define: { __SUNSHINE_VERSION__: JSON.stringify(pkg.version) },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: {
    include: ['test/unit/**/*.test.{ts,tsx}', 'test/cases/cases.run.ts'],
    environment: 'node',
    pool: 'forks',
    sequence: { concurrent: false, shuffle: false },
    testTimeout: 330_000,
  },
});
