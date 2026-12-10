# Design

## Context

The case engine, the lock and the checks are written by their own agents before the features, so
that no feature agent writes the tests it is judged by. Their form is given by TEST-1 to TEST-8.
Decisions of the run are in `docs/web-architecture.md` sections 5 and 9 (test seam, build and
tests).

## Goals / Non-Goals

**Goals:** every check fails when it should; the report check accepts only a complete run (no
missing, extra, skipped, pending or expected-to-fail entry).
**Non-Goals:** step definitions and case adapters (rows 3 and 4).

## Decisions

- **Platform-neutral checks in Node ESM under `tools/`** with node:test self-tests, using no
  platform folder (PROJ-7); one test report format, `tools/report-format.md`, that every platform
  writes (architecture §9). No alternative is recorded in the architecture.
- **Runnable copies are generated, never committed** (`web/build/features/`), by
  `tools/generate-features.mjs`; the scenario check reads the copies and the Playwright list
  (`--list`), so a scenario that does not run is found (architecture §9).
- **Lock against the base branch** (`tools/lock-check.mjs origin/main`), as TEST-5 asks; in CI
  against the pull request's base.
- **A rule that is all `Web:`, `Android:` or `iOS:` is read as that platform's scope**
  (f997bb1, found by the scenario writers for NET-2 and STORE-6).
- **Case runner in `web/test/cases/engine/`**, one adapter per case kind, run with
  `npm run test:cases`; the engine and `cases.run.ts` are trust-critical.
- **CI structure as built:** `specs`, `checks`, `web`, `cases`, `scenarios` (4 shards), `timing`
  (serial, PERF-1), `report`; the same steps, in the same order, in `scripts/verify-local.sh`
  (`--quick`, `--no-browser`).
- **Dependencies:** none beyond the root toolchain (Node 22.23.5, npm 11.21.3, OpenSpec 2.3.0).

## Risks / Trade-offs

- The complete report check is red until the features exist; it reports exit status 1
  (incomplete) or 3 (failed tests), which CI shows as it is (TEST-7).
