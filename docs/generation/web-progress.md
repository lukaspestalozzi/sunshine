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

- Steps 5 and 7 implemented (UI implementer); overlay wired. Change records written; archived
  when their scenarios pass. `add-test-harness` recorded and archived (a 0.05° error in the sun's
  elevation fails 2 cases).
- First integrated run (15:09 UTC): 95 of 95 cases pass, 1408 of 1468 tests pass, 60 scenarios
  fail. Seven my-location scenarios were mis-authored (dot outside the window) and fixed.
- `docs/user-manual.md` written.

- Four fixers (overlay/debug/perf, network/search, settings/tape/location, layout) merged. Their
  worktrees started on the base branch's tip (the first implementation); each states it opened no
  file of it (recorded for the report).
- Steps' clock: `the app settles` follows requests held by WEB-22 (`activity().held`); the app's
  keep-alive timer is gone.
- 9.6 headline check: the app at Interlaken, 2025-12-21, T-INT shows
  `Sunshine 10:09–14:51, 15:11–15:52` (REF-60).
- Fresh-context review done (findings in the report). HOR-5, report duplicates, second offsets and
  the night-step debug sun fixed and merged.
- Second full run (17:45 UTC, 51ab6b3 minus the review fixes): 95/95 cases, 1448/1468 tests pass;
  report check passes; 12 failures are recorded scenario conflicts, 8 are being fixed.

- Review fixer merged: one elevation pipeline (app, workers and case runner), unneeded queued
  requests dropped, dead code and test-only logic removed; 194 unit tests pass.
- PERF-10 timing: timing steps advance the clock while a limit holds a request (STEPS.md).
- Steps 5 and 7 archived; step 8 `review-and-documents` opened; roadmap updated.
- Third full run (19:00 UTC): 95/95 cases, 1449/1468 tests pass; report check passes. 13 failures
  are recorded conflicts; 4 were load flakes (pass alone); WEB-22's map-tile scenario fixed
  (held map tiles no longer move the clock of an idle app); PERF-8 fails reproducibly.

- PERF-8 fixed (images go first; one drawing path for one and several grids).
- Five runs with 4 pages at once, then two series with 2 pages (as on CI). Intermittent failures
  fixed: DEBUG-7 redraw, PERF-11 notice, SET-9 held slider, PERF-7 room for the timed step,
  request dating, the back and resize steps. Final series on 25f7ad4: 1453 to 1455 of 1468 pass
  in each run, 95/95 cases, every failure explained (`docs/generation/web-report.md`).
- `scripts/verify-local.sh` against `origin/ccr-7ff5a91f-t1kgom`: 7 of 8 steps pass; the e2e
  step fails only on the 13 recorded conflicts.
- Step 8 `review-and-documents` archived; roadmap complete. Generation report written.

- Mutation testing of `web/src/core/` (Stryker, 3353 mutants): score 74.2 %; the mutants the
  unit tests did not catch are in `docs/generation/web-mutants.md`.
- Pull request #38 opened against `ccr-7ff5a91f-t1kgom`.

## Next

- Watch CI on the pull request. The rest is the product owner's (see the report).
