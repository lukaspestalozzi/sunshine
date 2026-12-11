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

The run goes by folder: `MUTATE_DIR=sun npx stryker run` mutates `src/core/sun/` only and writes
`reports/mutation/sun.json` and `sun.html`; concurrency is 1. `web/scripts/mutation-by-folder.sh`
runs sun, time, geo, sunshine, elevation, horizon and overlay one after the other and skips a folder
whose JSON exists, so rerunning it after a restart resumes (a folder in progress starts again).
text, search, settings and location are not run.

- Throw-away clone (Stryker rewrites its sources): /home/user/wt/web-mutation-run, in `web/`.
- Started 2026-12-11 00:57 UTC with `setsid nohup ./scripts/mutation-by-folder.sh > reports/driver.log 2>&1 &`,
  pid 23937 (the driver; gone after a restart, then start it again the same way).
- Log: /home/user/wt/web-mutation-run/web/reports/driver.log (the run of each folder:
  `reports/mutation/<folder>.log` is not kept; Stryker's own output is in the driver log).
- Results: /home/user/wt/web-mutation-run/web/reports/mutation/<folder>.json. Stop by pid with
  `kill -INT` (Stryker then writes the partial report), then `git checkout -- .` in the clone.
- Then compute the score per folder ((killed + timeout) / (killed + timeout + survived + no
  coverage)) and fill the tables below.

## Results

Not available yet.
