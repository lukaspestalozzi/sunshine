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

- Step 2 `add-specs` written by six fresh authors: 429 requirements, 1746 scenarios (163 manual
  checks), 256 steps in `openspec/STEPS.md`; rule check and strict validation pass. Gaps the
  authors met: `docs/generation/web-gaps-log.md`.

## In progress (2026-12-08 ~12:20 UTC)

- Three fresh checkers review the `add-specs` deltas against the spec (they edit only the deltas;
  one also owns STEPS.md meanings). Then: archive `add-specs`, generate `openspec/features/`,
  `docs/manual-checks.md`.
- Implementer: `web-calculations` (core, tile service, horizon worker, case harness, B.9 smoke).
- Test author: web step definitions, fixtures and `web/tests/support/SEAMS.md`.

## Next

- Step 5 web-map-and-time and step 7 (UI implementer, to SEAMS.md), step 6 overlay
  (implementer), CI on a pull request only at the end, five runs, fresh review, documents,
  report.
