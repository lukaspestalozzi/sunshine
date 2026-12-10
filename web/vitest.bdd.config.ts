// Unit tests of the web step definitions' parsing and comparison helpers (test/bdd/support) and
// the check that the definitions cover STEPS.md section 6: `npm run test:bdd-support`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/bdd/unit/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
    testTimeout: 60_000,
  },
});
