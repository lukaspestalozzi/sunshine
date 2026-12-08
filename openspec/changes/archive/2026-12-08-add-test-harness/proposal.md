## Why

Step 3 of spec/SPEC.md 9.3 (`add-test-harness`): the checks of section 0 and the website's case
runner, so that every later step is tested as it is built. This record was written after the
work, which ran alongside step 2.

## What Changes

- `scripts/generate-features.mjs` (TEST-1), `scripts/check-rules.mjs` (TEST-2),
  `scripts/check-lock.mjs` (TEST-5), `scripts/check-report.mjs` (TEST-7),
  `scripts/list-review-scope.mjs` (PROJ-3), `scripts/generate-manual-checks.mjs` (TEST-8), their
  readers in `scripts/lib/specs.mjs` and self-tests in `scripts/test-checks.mjs`.
- The website's case runner: `web/tests/cases/` (times, comparison with tolerances, runner) and
  the report writer `web/tests/report/sunshine-reporter.ts`; the Playwright configuration.
- CI jobs `specs`, `lock` and `web`; the same steps in `scripts/verify-local.sh`.

## Capabilities

### New Capabilities

None: step 2 (`add-specs`) wrote every requirement; this change sets `skip_specs: true`.

### Modified Capabilities

None.

## Impact

`scripts/`, `web/tests/cases/`, `web/tests/report/`, `.github/workflows/ci.yml`,
`scripts/verify-local.sh`.
