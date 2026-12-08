# Trust-critical files

The product owner reviews these files (PROJ-3); other code is not reviewed deeply, so the tests
and the expected results must prove it right. `scripts/list-review-scope.mjs` reads the list
below: each line that starts with a path in backticks (a trailing `/` names a folder, `*` any run
of characters). The CI job `review-scope` lists those that a pull request changes.

## CI and the checks

- `.github/workflows/ci.yml` — CI.
- `scripts/verify-local.sh` — the local check script: every check that CI runs.
- `scripts/lib/specs.mjs` — the readers of the spec, the specs, `openspec/STEPS.md` and the cases.
- `scripts/generate-features.mjs` — the feature generator (TEST-1).
- `scripts/check-rules.mjs` — the rule check (TEST-2).
- `scripts/check-lock.mjs` — the lock (TEST-5).
- `scripts/check-report.mjs` — the report check (TEST-7).
- `scripts/generate-manual-checks.mjs` — writes `docs/manual-checks.md` (TEST-8).
- `scripts/list-review-scope.mjs` — this list's reader.
- `scripts/test-checks.mjs` — self-tests of the checks.
- `scripts/package.json` — the pinned dependencies of the checks.
- `scripts/package-lock.json`

## Scenarios

- `openspec/STEPS.md` — the step vocabulary (TEST-1).

## Website

- `web/tests/steps/` — the website's step definitions.
- `web/tests/cases/` — the website's case runner, with its comparison of values and tolerances.
- `web/tests/report/` — the code that writes the test report.
- `web/tests/support/` — the simulation of network, clock, location and terrain shared by steps and cases.
- `web/playwright.config.ts` — the test runner's configuration.
- `web/package.json` — the pinned tools and dependencies of the website.
- `web/package-lock.json`

## Agents

- `.claude/settings.json` — the permissions and hooks of agents.
- `.claude/hooks/session-start.sh` — the session hook.
