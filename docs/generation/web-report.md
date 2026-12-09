# Web generation report

The website of Sunshine, generated from `spec/SPEC.md` on 2026-12-08 (sections 9.3 to 9.6).
Branch `web-generation-1`, pull request against `ccr-7ff5a91f-t1kgom`.

## Not done

- CI is not reliably green apart from the conflicts, as 9.6 asks. PERF-8's ratio (a step combined
  from two grids drawn in at most 1.5 times the time of one grid) failed in 2 of 5 CI runs (1.86
  in the first). Alone and without load the two drawings take about the same time. A robust
  margin needs a different way to draw a combined step. Three other timing budgets fail now and
  then under load (see "Timing budgets that fail under load").

## State against 9.6

| Point of 9.6 | State |
|--------------|-------|
| All scenarios and cases pass, apart from those that disagree with the spec | 95 of 95 cases pass. 1455 of 1468 tests pass. The 13 that fail are listed under "Scenarios that disagree with the spec" |
| Strict validation, rule check, feature check, report check, lock | pass (`scripts/verify-local.sh` against `origin/ccr-7ff5a91f-t1kgom`, 2026-12-09) |
| Five runs in a row, each failure explained | five full runs on d07bf59 with Chromium 153 (the build Playwright 1.63 pins) and 2 test pages at once, as on CI: 1453 to 1455 of 1468 pass in each, 95 of 95 cases each time, and the report check passes each time. Every failure is explained below. The ones that were bugs are fixed |
| The app shows REF-60's two sun periods at Interlaken on T-INT | yes: `Sunshine 10:09–14:51, 15:11–15:52` |
| Fresh-context review | done. Findings and their state below |
| The build of 9.4 as a CI artifact | CI's `web` job uploads `web/dist`. See the pull request's checks |
| The documents of PROJ-12 match the implementation | `docs/user-manual.md`, `docs/implementation-overview.md`, `docs/trust-critical-files.md`, `docs/manual-checks.md` (generated, checked) |
| Pull request open, CI green apart from the tests that disagree with the spec | open (#38). Of five CI runs, three failed only on the conflicts (13, plus `No check before 3 s`). Two failed also on PERF-8 (see "Not done") |
| The generation report | this file |

Failures that came and went during the runs, with their causes:

- Fixed in the app: the agreement check's running state did not redraw the screen (DEBUG-7). A
  kept day showed `Computing sun and shade …` while its image was drawn (PERF-11). The Settings
  page reset a held slider when the app changed (SET-9). The background day slowed the timed
  night step (PERF-7).
- Fixed in the step support: a request was dated when it reached the simulated server instead of
  when the page sent it. `the user goes back` did not wait for the page's history step. A resize
  did not wait for the page's `resize` event.
- Not fixed: the timing budgets under load and `No check before 3 s` (both below).

## The phase-1 check

| # | Question | Answer (Q) |
|---|----------|------------|
| 1 | Budget | a: up to 48 h from 2026-12-08 10:40 UTC. Stop when 15 % of the weekly usage is left |
| 2 | OpenSpec version | a: 2.3.0, the latest stable, pinned in CI and in the session hook |
| 3 | CI triggers and the lock | a: every pull request (no branch filter), pushes to `main`, by hand. The lock of TEST-5 compares a pull request with its base |
| 4 | The five runs of 9.6 | a: run locally |
| 5 | Layout tolerances | a: rule geometry ±0.5 pt, text widths ±1 pt, wrapping exact (recorded as a gap) |
| 6 | Fonts | a: the Fontsource files are shipped together, with a coverage check |
| 7 | Mutation testing | a: only if at least 10 % of the budget is left |

## Technology

- TypeScript 6.0, Vite 8.3, MapLibre GL JS 6.19, the Atkinson Hyperlegible Next and Mono
  variable fonts from Fontsource 5.3, Material Symbols 0.49.
- Tests: Vitest 5.1 (unit tests), Playwright 1.63 with playwright-bdd 9.2 (the scenarios of
  `openspec/features` tagged `@web`, and the 95 cases), ESLint 10.
- Computations run in Web Workers: one tile worker holds every decoded elevation tile once, one
  horizon worker, and a pool of overlay workers.
- The simulated servers are a local HTTPS/2 server behind the browser's real HTTP cache. The
  clock, location and wake lock are simulated in the page (`web/tests/support/`, SEAMS.md).

## Decisions taken during the generation

- One elevation pipeline. The app, the horizon worker, the overlay workers and the case
  runner all read heights through the same tile service (`engine/elevation.ts`,
  `engine/tile-worker.ts`). A request that no user needs any more is dropped while it waits in
  the WEB-22 window. A request already sent always completes and its tile is kept (NET-4).
- The steps' clock and WEB-22. At Interlaken at zoom 12 the horizon (about 113 tiles) and the
  overlay (about 40) need more than 150 Mapterhorn requests in 10 s. STEPS.md had no rule for a
  request held by that limit. `the app settles` now moves the clock to the next timer while the
  app waits for nothing but a held request (`activity().held`). The timing steps do the same, and
  their duration counts only the workers' own time. Both are written in STEPS.md and SEAMS.md.
  Held map tiles do not keep an otherwise idle app from settling. Without that, the slowed
  notice of WEB-22 would be gone before a step could see it.
- Images go first (PERF-8). While the raster worker draws an image, the overlay workers wait
  at their next yield (every 2 ms, at most 250 ms), so the background day does not slow the
  shown step. One grid and several grids run the same drawing code.
- Request times on the simulated clock. A request the page starts during a clock jump is
  timed at the jump's end.
- NET-6 on the web. A browser cannot tell "no connection in 10 s" from "no headers yet", so an
  elevation request fails after 20 s without data (`PAGE_ELEVATION_TIMEOUTS`).
- NET-10. "The same location until the location changes" is read as "until the map starts a
  move": a failed tile is asked for again once per move.
- SHADE-1. MapLibre places a canvas source on its tile grid, so the overlay image has a 1 px
  border of repeated edge pixels (at most 1 pt beyond the computed area).
- Screen reader (LOC-8). A browser cannot report one. It is a test setting only.

## Gaps, readings and conflicts (PROJ-6, PROJ-2)

The full list, by the agent that met each one, is in `docs/generation/web-gaps-log.md`. The ones
the product owner must decide:

### Scenarios that disagree with the spec (they stay failing)

| Scenario | Why it disagrees | Proposed fix |
|----------|------------------|--------------|
| user-interface: `A rotation keeps the map screen's state` | expects the first-run hint while `Sun & shade` is on. MAP-14 hides it then | expect it hidden, switch the overlay off, then expect it shown |
| user-interface: `The position dot is drawn over the overlay and the sun line` | the pixel lies on the sun line, which UI-11 draws above the dot | `… and under the sun line`. `#FFC400` there, `#D42A20` at 224.75, 407.33 |
| user-interface: `360 × 800 pt, case (b), details expanded …` | the pixel lies in the panel's UI-12 shadow (about `#F1BA03`) | expect `#F1BA03` within 8 |
| user-interface: `800 × 360 pt (wide), case (b) …` | the first-run hint is the top card (UI-14, UI-17), so the panel starts at 114, not 110 | store the hint as dismissed before the launch |
| user-interface: `800 × 360 pt, Sun & shade, the status card …` | TIME-13 rounds 01:03 to 01:05. The sun is at 22.4°, not 21.3° | time 01:05, sun line 22.4° within 1.0° |
| user-interface: `The slider entry shows its label and value …` (UI-27) | UI-49 names the slider itself `setting-overlay-opacity`. A slider has no text | check its accessible name, or give the entry's label a test id |
| elevation: `While its tile is loading the altitude reads …` | the server is silent 60 s. NET-6 fails the request after 20 s | answer after 15 s, clock by 16 s (passes locally) |
| time-selection: `While the horizon is computed every step that is not night …` (TIME-15) | the same 60 s against NET-6 | the same fix |
| sun-shade-overlay: `The overlay moves with the map during a drag`, `During a pan the previous overlay …` | the pixel is in a map tile that was off screen. Fog there is what UI-40 and MAP-11 require | read pixel 85, 300 pt |
| debug-info: `Every group in its order`, `A newer overlay cancels a running check` | the agreement check finishes within `the Sun & shade day is complete` on the web | store the check off, switch it on after the day |

Also failing with a spec reading behind it:

| Scenario | Why it fails | Proposed fix |
|----------|--------------|--------------|
| user-interface: `A card over the overlay is opaque` | at Interlaken the horizon and the overlay need more than 150 Mapterhorn requests per 10 s (WEB-22). While the app settles the clock moves to the window's end, past the attribution card's 5 s | arrange terrain the horizon reads from memory, or a view that needs fewer than 150 tiles |
| debug-info: `No check before 3 s` (fails in some runs) | the same: the clock can pass DEBUG-7's 3 s while held requests start | the same |

### Timing budgets that fail under load

These budgets are checked "on CI". They pass when run alone and fail now and then when other
test pages share the processor:

| Budget | Limit | Failed | Values when failing | Alone |
|--------|-------|--------|---------------------|-------|
| PERF-5 / HOR-12, horizon with zoom-10 tiles unavailable | ratio at most 1.0 | 3 of 14 local runs | 1.12, 1.17, 1.22 | about 0.85 |
| PERF-7, night step | 20 ms | 0 of 14 local runs with 2 pages | 20.1 to 25.4 ms with 4 pages | 2 to 12 ms |
| PERF-8, combined drawing | ratio at most 1.5 | 2 of 14 local runs, 2 of 5 CI runs | 1.52, 1.67, 1.86 | about 1.0 |
| PERF-10, day after a half-screen pan | ratio at most 0.70 | 1 of 14 local runs | 0.704 | about 0.6 |

The 14 local runs are series B (4 runs on 10b1aa5), C (5 on 25f7ad4), both on Chromium 158, and D (5 on d07bf59, Chromium 153), all
with 2 test pages at once. PERF-5's ratio has no margin for noise.

### Scenario edits made without changing an expected value (for review)

- Seven my-location scenarios put the position dot outside the window. Five gained
  `the stored last view is 46.6863, 7.8632 at zoom 12`. Two place the map at zoom 10.
- STEPS.md: `the app settles` and the timing steps follow requests held by WEB-22 (above).
- Step definitions: the accessible value reads `aria-valuetext`. `the browser offers no screen
  wake lock` removes `navigator.wakeLock`. A tap at an offset scrolls the element into view.

### Other open readings

- PRIV-3 backups: read as excluding app data from Android Auto Backup and iCloud backup (apps).
- AND-4 against AND-7: the boot-completed and wake-lock permissions conflict (apps).
- DOM-7: `round(z + 1)` at exact halves (map zoom 12.5) is not defined.
- DEBUG-7: whether switching the check on, or returning from a page, starts a check.
- SHADE-14 reuse is a SHOULD, but DEBUG-6's example expects `Reused 50 %`.

## Checks not run, and tests thought wrong

- The Android and iOS apps are other generations (9.1).
- The five runs of 9.6 ran locally (answer 4a), not in a CI job started by hand.
- The 163 manual checks (`docs/manual-checks.md`) need a person.
- WEB-22's 60-minute limits, PERF-6 recent locations and WEB-13 auto-start are manual.
- The tests thought wrong are the scenarios in the conflict table above.

## B.9 smoke test

180 of 180 azimuths pass at the five reference locations (`docs/generation/web-b9-smoke.md`).
Largest differences: Interlaken 0.12°, Lauterbrunnen 0.10°, Grindelwald 0.45°, Mürren 0.15°,
Kleine Scheidegg 0.24°.

## Budgets of section 5, measured

On this container (4 workers), not on CI hardware.

| Budget | Limit | Measured |
|--------|-------|----------|
| PERF-3 sunshine at a point | not given | 0.33 ms. Sun periods 3.2 ms |
| Overlay, `Normal` | 500 ms | 43–103 ms |
| Overlay, `Fast` | 250 ms | 41–50 ms |
| Overlay, `Detailed` | 1 s | 116–174 ms |
| Overlay night step | 20 ms | 6–17 ms |
| PERF-8 combined ratio | 1.5 | 0.8–1.4 |
| PERF-9 a day | 110 s | 14–21 s |
| PERF-10 day after a half-screen pan | 70 % of a fresh day | about 60 % (11–12 s against 18–21 s) |
| PERF-11 | not given | under 0.1 ms |
| PERF-18 horizon tiles, Rattenberg | at most 53 | 50 |

## Mutation testing

Answer 7a allows it: less than half of the 48 h budget was used. Stryker 10.1 mutated the 13
files of `web/src/core/` against their Vitest unit tests, in a copy of the tree (the tool is not
added to `web/package.json`). The three timing tests marked `(CI)` were left out and the test
timeout was 60 s, because instrumentation slows them. The cases and scenarios test the core far
more, but they cannot run per mutant. The run took 93 minutes.

| File | Score | Killed | Timeout | Survived | No coverage |
|------|-------|--------|---------|----------|-------------|
| all 13 files | 74.2 % | 1826 | 663 | 439 | 425 |
| coords.ts | 87.9 % | 261 | 0 | 36 | 0 |
| format.ts | 77.9 % | 105 | 1 | 25 | 5 |
| geo.ts | 87.7 % | 128 | 7 | 11 | 8 |
| horizon.ts | 75.6 % | 229 | 71 | 80 | 17 |
| overlay-grid.ts | 82.2 % | 204 | 40 | 28 | 25 |
| overlay-raster.ts | 0 % | 0 | 0 | 0 | 164 |
| overlay-sweep.ts | 73.2 % | 361 | 348 | 190 | 69 |
| sun.ts | 90.6 % | 126 | 125 | 22 | 4 |
| sunshine.ts | 82.4 % | 100 | 3 | 21 | 1 |
| terrain.ts | 70.1 % | 185 | 66 | 12 | 95 |
| test-terrain.ts | 81.8 % | 9 | 0 | 1 | 1 |
| time.ts | 85.1 % | 118 | 2 | 13 | 8 |
| timing.ts | 0 % | 0 | 0 | 0 | 28 |

Every mutant the unit tests did not catch is listed in `docs/generation/web-mutants.md`. No unit
test reaches `overlay-raster.ts` (the overlay image) or `timing.ts`. The overlay cases and the
scenarios test them. The sweep (`overlay-sweep.ts`) and the horizon have the most survivors:
unit tests for their edge cases would catch more.

## Fresh-context review (9.6)

A reviewer with only the spec, STEPS.md and the code found:

| # | Finding | Status |
|---|---------|--------|
| 1 | Queued requests no user needs are not dropped (WEB-22, ELEV-8) | fixed |
| 2 | The case runner used the engine pipeline, not the adapter the app ships (TEST-4) | fixed: one pipeline |
| 3 | Dead code and temporary adapters | fixed |
| 4 | PERF-10 timing copied the day loop. The overlay worker used a 400 ms quiet timer | fixed |
| 5 | HOR-5: azimuths skipped at the edge of the reached area | fixed |
| 6 | NET-6: 20 s instead of 10 s | recorded (reading above) |
| 7 | NET-10: asks again after any move | recorded (reading above) |
| 8 | The `was cancelled` step is stricter than STEPS.md | recorded |
| 9 | The reporter wrote duplicate entries | fixed |
| 10 | Time offsets with seconds (Monrovia) | fixed |
| 11 | The debug sun on night steps | fixed |

## Incident: worktrees on the first implementation (PROJ-7)

The agent worktrees started on the base branch's tip, which still holds the first implementation
of Sunshine. Each agent was told to reset to `web-generation-1` before reading anything. Asked
afterwards, all four said they saw top-level names and commit subjects only. One also saw a
merge's list of changed file paths. None opened a file of the first implementation.

## What the product owner must do

1. Decide the conflict table above and change those scenarios (TEST-7 forbids the agent to).
2. Review the scenario edits and the STEPS.md changes listed above.
3. Add the agents' permission allow-list to `.claude/settings.json` (the session refused to grant
   its own permissions).
4. Decide AND-4 against AND-7 and the PRIV-3 reading before the app generations.
5. Run the manual checks of `docs/manual-checks.md`.
6. Merge (PROJ-5).

## Suggestions

For the spec:
- Give WEB-22 and the steps' clock one rule: what a step does while a limit holds a request.
- NET-6: say what a browser can observe (no headers within a time), not "no connection".
- Say which scenarios may assume data in memory for the timing steps, and arrange PERF-10 so.
- Define `round` at exact halves (DOM-7).
- UI-49: give a setting entry's label its own test id.

For the first prompt of the next generation:
- Tell agents that worktrees start on the base branch's tip, and to start from the generation
  branch.
- Ask for the steps' clock rule before any step definition is written.
