// The web case runner (TEST-4): `npm run test:cases`. One test per case, in one file, one at a
// time, so that each case has the network guard, the time zone and the tile source to itself.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/cases/cases.run.ts'],
    environment: 'node',
    pool: 'forks',
    fileParallelism: false,
    sequence: { concurrent: false, shuffle: false },
    // Above the runner's own limit of 300 s per case, so that a slow case is reported by the runner.
    testTimeout: 330_000,
  },
});
