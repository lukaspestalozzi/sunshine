// Self-tests of the test harness (SPEC 9.3 point 3): `npm run test:harness`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/cases/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
    testTimeout: 60_000,
  },
});
