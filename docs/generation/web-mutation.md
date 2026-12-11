# Mutation testing of the website's core (web generation 2)

**Status: not finished, and no result file exists.** The run was cut three times by container
restarts (about 23:44, 00:48 UTC and once more) and then paused on the orchestrator's order, so
this document has no per-folder score and no table of surviving mutants yet. SPEC 9.5 allows this:
mutation testing runs late and in the background, and no point of 9.6 waits for it.

## What is in place

- Stryker 10.1.1 (`@stryker-mutator/core`, `@stryker-mutator/vitest-runner`, exact pins, Apache-2.0,
  published 2026-10-23), `npm run test:mutation` in `web/`. Not in CI and not in the verify script.
- `web/stryker.config.mjs`: mutates `src/core/**/*.ts` except `src/core/ports/` (types only): 63 files,
  5559 mutants (5471 after static mutants are ignored). Concurrency 2, per-test coverage, incremental
  file `web/reports/stryker-incremental.json`, HTML and JSON reports in `web/reports/mutation/`
  (`web/reports/` is gitignored).
- `web/vitest.mutation.config.ts`: the unit config with a test timeout of 900 s and without
  `test/unit/**/perf*.test.ts` (their limits mean nothing on instrumented code). No test or app file was
  changed.

## Decisions (PROJ-14)

- **Unit suite only, not the cases.** The case runner has a fixed limit of 300 s per case
  (`test/cases/cases.run.ts`, not ours to change). Under Stryker's instrumentation on the shared
  machine `ref-58-overlay` exceeded it, so the initial dry run failed. The cases are therefore not
  run against mutants; mutants that only the cases would kill show as survivors.
- **`inPlace: true`.** The tests read `../spec/testdata` by a relative path, which Stryker's sandbox
  copy breaks. Stryker then rewrites the sources of the working tree (adds `// @ts-nocheck` and
  instrumentation to all files). Run it only in a throw-away clone, never in a worktree that is
  committed from: a first version of the config was committed with that header and had to be fixed.
- **Timeouts.** Dry run limit 30 minutes (the dry run takes about 2.5 minutes), mutant timeout
  20 s plus 3 times the measured time.

## Progress seen before the cuts (log lines, not a result)

At 25 minutes of the run: 590 of 5471 mutants tested, 86 survived, 21 timed out (the rest killed).
This covers only the first files in Stryker's order and is not a score. Speed was about 4 to 8
mutants per minute with concurrency 2, so a full run needs more than 10 hours on this machine, and
the incremental file is written only when a run ends, so a restart loses a whole run.

## To resume

1. In a clean clone of this branch, `npm ci` in the root and in `web/`.
2. Run Stryker once per folder of `src/core/` so that each run ends and writes its own results
   (a command-line `--jsonReporter.fileName` does not exist in 10.1.1: use one small config file
   per folder), then merge the JSON files, compute the score per folder
   ((killed + timeout) / (killed + timeout + survived + no coverage)) and fill the tables here.
3. Stop by pid with SIGINT after 4 hours of wall time and say so.

## Results

Not available yet.
