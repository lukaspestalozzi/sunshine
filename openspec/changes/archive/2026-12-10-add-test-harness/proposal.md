# Proposal

## Why

The tests decide (PROJ-2), so they must exist and be trusted before any app code: scenarios have to
become runnable copies, every rule needs a requirement, every expected result must stay as approved,
and a run must be complete. The checks must show that they fail when they should (spec 9.3).

## What Changes

- `tools/`: the lock of the expected results (TEST-5), the generator of runnable scenario copies,
  the scenario check (TEST-1), the rule check (TEST-2), the report check (TEST-7), the check of the
  manual-checks list (TEST-8), the CI lists of trust-critical files and changed scenarios (9.3),
  each with node:test self-tests that show it failing.
- `web/test/cases/`: the web case runner (TEST-4) and its engine; `tools/report-format.md`.
- CI: job `checks`, later the website's jobs (`web`, `cases`, `scenarios`, `timing`, `report`) and
  the same steps in `scripts/verify-local.sh` (PROJ-11).
- `docs/trust-critical-files.md` and `docs/manual-checks.md` (the 47 manual checks from the specs).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements row 2 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
- Platform folder: `web/` (case runner only); it reads no code of another platform (PROJ-7).
- Trust-critical files added: `tools/**`, `.github/workflows/ci.yml`, `scripts/verify-local.sh`,
  `web/test/cases/**`, `docs/trust-critical-files.md` (PROJ-3).
- Recorded after the work, at the end of the run. The work is in the merge commits 5b7ab37
  (lock, case engine), 006a562 (checks, CI job `checks`), a38f38a (the website's CI jobs and local
  steps), and the commits f997bb1 (platform scope of a rule that is all `Web:`) and 1d54f9b (manual
  checks list).
