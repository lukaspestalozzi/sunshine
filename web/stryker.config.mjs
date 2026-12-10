// Mutation testing of the pure core (`npm run test:mutation`). Late and informative: it is in
// neither CI nor the verify script (SPEC 9.5). Incremental, so that an interrupted run goes on.
export default {
  mutate: [
    'src/core/**/*.ts',
    '!src/core/ports/**', // types only
  ],
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.mutation.config.ts' },
  plugins: ['@stryker-mutator/vitest-runner'],
  checkers: [],
  concurrency: 2, // the machine is shared
  timeoutMS: 120_000,
  timeoutFactor: 4,
  incremental: true,
  incrementalFile: 'reports/stryker-incremental.json',
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/mutation.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  tempDirName: 'reports/.stryker-tmp',
  cleanTempDir: true,
  ignoreStatic: true,
};
