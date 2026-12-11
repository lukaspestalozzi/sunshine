# Tasks

Recorded after the work: every task is done, with the verification as it was run.

## 1. Checks in tools/

- [x] 1.1 Lock of the expected results with self-tests (merge 5b7ab37). Verified:
  `node --test tools/test/*.test.mjs` passes (84 of 84 tests on the final head, run again for this
  record).
- [x] 1.2 Generator of runnable copies, scenario check, rule check, report check, manual-checks
  check, listing of trust-critical files and changed scenarios (merge 006a562). Verified: the same
  command; each check has a self-test that makes it fail.
- [x] 1.3 Read a rule that is all `Web:`, `Android:` or `iOS:` as that platform's scope (f997bb1).
  Verified: the tools self-tests pass; the checks pass on
  the specs.

## 2. Case runner

- [x] 2.1 Engine of the web case runner and the report format (merge 5b7ab37). Verified:
  `web/test/cases/engine.test.ts` passes under `npm run test:harness` in `web/`.

## 3. CI and local script

- [x] 3.1 Job `checks` and its step in `scripts/verify-local.sh` (006a562). Verified:
  `./scripts/verify-local.sh --quick` passes; CI job `checks` green.
- [x] 3.2 The website's jobs `web`, `cases`, `scenarios`, `timing`, `report` and the same steps
  locally (a38f38a). Verified: CI run 48646472818 at b276b79: jobs `specs`, `checks`, `web`,
  `cases` green; `scenarios` red by design for the scenarios not yet satisfied (see `web-overlay`).

## 4. Documents

- [x] 4.1 `docs/trust-critical-files.md` (1907ef3 adds the B.6 terrain) and the list of the 47
  manual checks, `docs/manual-checks.md` (1d54f9b). Verified: `node tools/manual-checks-check.mjs`
  passes; the paths of the block exist.
- [x] 4.2 Update `docs/roadmap.md` (row 2). Verified: done in this record.
