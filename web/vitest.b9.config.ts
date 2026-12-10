// The B.9 smoke test (spec B.9, informative): `npm run test:b9`. It writes
// docs/generation/web-b9-smoke.md and fails only when it cannot run, never on a value that misses.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/acceptance/b9-smoke.run.ts'],
    environment: 'node',
    pool: 'forks',
    // Above the test's own limit of 1500 s, so that the test names what it was doing.
    testTimeout: 1_600_000,
  },
});
