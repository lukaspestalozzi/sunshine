# Web generation: progress

State of the website's generation (spec/SPEC.md, section 9). Updated as work goes on.
Budget (phase 1, answer 1a): up to 48 h from 2026-12-08 10:40 UTC, stopping when 15 % of the
weekly usage is left.

## Phase-1 answers (Q, 2026-12-08)

1a 48 h / 15 % reserve · 2a OpenSpec 2.3.0 · 3a CI on every pull request, lock against the PR's
base · 4a five runs locally · 5a layout tolerances: rule geometry ±0.5 pt, text widths ±1 pt,
wrapping exact (recorded as a gap) · 6a fontsource files together + a coverage check ·
7a mutation testing only if ≥ 10 % budget left.

## Done

- Phase 1 (step 0).
- Step 1 setup: OpenSpec 2.3.0, CI (`specs` job), `scripts/verify-local.sh`, session hook,
  `openspec/config.yaml`, `docs/roadmap.md`, `CLAUDE.md`, README section. The agents'
  permission allow-list in `.claude/settings.json` was refused by the session's auto-mode
  classifier (self-granted permissions): left to Q.
- Step 3, first part (harness, written in parallel with step 2; no app code):
  `docs/generation/scenario-form.md`; `scripts/` generator, rule check, lock (self-tested by
  hand: 9 scenarios), report check, manual-check list, review-scope list;
  `docs/trust-critical-files.md`; `web/` toolchain, case runner, tile serving, reporter,
  Playwright config, comparison unit tests.

## In progress

- Step 2 `add-specs`: scenario author 1 writes `openspec/STEPS.md` and the domain, product,
  data-sources and privacy specs. Then authors 2–6 in parallel for the other capabilities, then
  a second agent checks them.

## Next

- Step 3 rest: `scripts/test-checks.mjs` (deliberately wrong calculation fails a case; scenario
  missing from a report fails the report check; changed case fails the lock), CI jobs, verify
  script steps.
- Step 4 web-calculations (only after step 2 is written).
