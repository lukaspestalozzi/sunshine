// Mutation testing of the pure core (`npm run test:mutation`). Late and informative: it is in
// neither CI nor the verify script (SPEC 9.5). Incremental, so that an interrupted run goes on.
// MUTATE_DIR=sun runs one folder of src/core (reports/mutation/sun.json, sun.html, its own
// incremental file); without it the whole core runs.
const dir = process.env.MUTATE_DIR;
const name = dir ?? 'mutation';

export default {
  mutate: [
    dir ? `src/core/${dir}/**/*.ts` : 'src/core/**/*.ts',
    '!src/core/ports/**', // types only
  ],
  testRunner: 'vitest',
  // The unit and property tests only (without the perf tests, see vitest.mutation.config.ts). The case runner cannot run under Stryker: its fixed limit of
  // 300 s per case (test/cases/cases.run.ts) is exceeded by ref-58-overlay on instrumented code.
  vitest: { configFile: 'vitest.mutation.config.ts' },
  plugins: ['@stryker-mutator/vitest-runner'],
  checkers: [],
  concurrency: 1, // the machine is shared
  dryRunTimeoutMinutes: 30,
  timeoutMS: 20_000,
  timeoutFactor: 3,
  incremental: true,
  incrementalFile: dir ? `reports/stryker-incremental-${dir}.json` : 'reports/stryker-incremental.json',
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: `reports/mutation/${name}.html` },
  jsonReporter: { fileName: `reports/mutation/${name}.json` },
  // The tests read ../spec/testdata by relative path, which a sandbox copy would break. If a run is
  // killed, `git checkout -- src` restores the sources that Stryker instrumented.
  inPlace: true,
  ignoreStatic: true,
};
