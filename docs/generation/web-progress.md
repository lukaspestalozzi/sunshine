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

- Step 3 checkers done; `add-specs` archived; features and manual checks generated.
- Step 4 `web-calculations` done and archived: core, tile service, horizon worker, case harness;
  B.9 smoke 180/180 (`docs/generation/web-b9-smoke.md`). Step definitions and SEAMS.md done.
- Step 6 overlay done (implementer): 12 of 12 overlay cases pass; 23 unit tests. Its notes for
  the map screen: `docs/generation/web-ui-needs.md`; its progress: `web-overlay-progress.md`.
- Network simulation: a later flat-tile step now replaces an earlier status fault (STEPS.md).

## In progress (2026-12-08 14:25 UTC)

- Steps 5 and 7 (UI implementer): map screen, time tape, location, search, settings, and the
  overlay wiring (`setActive`, `timeChanged`, `agreementCheckOn`, `agreementSwitched`).
- Open conflict: Mapterhorn requests on the page clock stall at WEB-22's 150 per 10 s, because
  the scenarios advance the clock by less than 1 s; the UI implementer is fixing it at the root.

## Next

- Integrate, run every @web scenario and all 95 cases; OpenSpec changes for steps 5 to 8;
  five runs, fresh review, documents, report, pull request.
