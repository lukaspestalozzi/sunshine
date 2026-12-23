# Tasks: the iPhone app of Sunshine

Each task below is one work package: one helper agent, one worktree, one branch from the current
commit of the generation branch. Its brief is `packages/<nn>-<name>.md`; every brief starts from
`packages/00-common.md`. The packages of one wave own disjoint files and do not need each
other's work; **at most 4 run at the same time** (the machine has 4 cores), in the order listed,
the next starting when one is merged. A wave starts only when every package of the wave before
it is merged and that wave's gate has passed. A task is checked off when its package is merged;
its verification is the "Checks on Linux" section of its brief, run on a fresh clone of its
branch.

The helpers work on Linux and cannot compile Apple code or run a simulator (design, Risks). The
orchestrator therefore runs a **macOS round** at each gate: it pushes the generation branch
(never `main`), CI runs the macOS jobs of the draft pull request, and the orchestrator reads
their logs and artifacts. A red job that got no runner is handled by
`node ios/scripts/ci-rerun.mjs <run id>` (design D7.2) and by nothing else. A macOS round that
shows compile errors or failures goes back as a fix task to the package that owns the file,
with the log; a gate passes only on what was observed.

Waves 1 and 2 are the scaffold and the harness: they end with a case and a scenario running
against a stub and a skeleton, on Linux and on the simulator, and with the harness proof
(GEN-13 point 2). No feature code is written before their gate.

## 1. Wave 1: toolchain, seam and spikes (2 in parallel)

- [x] 1.1 Package 01 `toolchain-seam`: the portable package with every target, the pins, vendored libwebp, the seam with `ThreadTasks` and SQLite, the simulated clock, the boundary check, `run.mjs`, the jobs `ios-checks` and `ios-unit-core`. Verify: the checks of `packages/01-toolchain-seam.md`.
- [x] 1.2 Package 01b `spikes`: the scripts of S1 to S6 and the workflow `ios-spike.yml`. Verify: the checks of its brief.
- [x] 1.3 Gate, Linux: merge 01 and 01b; `./scripts/verify-local.sh` passes with the iOS steps; the orchestrator pushes the generation branch and opens the draft pull request. Verify: the script's last line reads `[PASS]`, and `ios-checks` and `ios-unit-core` are green on the push.
- [x] 1.4 Gate, spikes: the orchestrator runs `ios-spike.yml` for S1 to S6 on the runners that design D6.9 names, and writes each `DECISION` line with the run's id into `docs/generation/ios-spikes.md`. A spike whose script fails goes back to 01b with the log, at most 3 rounds; a spike still without a decision then takes its fall-back, and the file says so. If S4 shows that a user's close keeps the scene's state, the orchestrator notes it for the product owner (design G1) and the run goes on. Verify: the file has a decision for each of S1 to S6.

## 2. Wave 2: harness, cases, skeleton, then the simulator (3 in parallel, then 1)

- [x] 2.1 Package 02 `scenario-harness`: features, runner, world, clock and idle, the link and `Side`, the simulated platform, `Device` in full with the model device, the report, shards, the base steps, the stub and the self-test with the isolation pairs. Verify: its brief's checks.
- [x] 2.2 Package 03 `case-runner`: the case runner with its comparisons and terrain, the part `cases`, the elevation tile decoder proven on every pinned tile, the harness proof for cases. Verify: its brief's checks.
- [x] 2.3 Package 04 `app-skeleton`: every interface of design D4 as a compiling stub, `AppGraph`, every screen's element models with every test id, the generic element view. Verify: its brief's checks.
- [x] 2.4 Gate, Linux: merge 02, 03, 04. `node ios/scripts/run.mjs selftest` passes; `run.mjs scenarios --name "<one scenario of VIEW-1>" --allow-missing` launches the skeleton on the model and fails at a check step, not at the launch; `run.mjs cases` runs 96 cases, of which `terrarium-decode` passes and the others fail only with `no calculation`. Verify: the three outputs.
- [x] 2.5 Package 05 `simulator-run` (after 2.4): the Apple package, the project, the app targets, Hands, the agent in the app, the simulator's base device parts, `simulator.mjs`, `app.mjs`, `ci-rerun.mjs`, every job of design D7.1. Verify: its brief's checks.
- [x] 2.6 Gate, macOS round 1: merge 05 and push. Verify, from CI: `ios-build` builds both apps, Hands and the driver, and `app.mjs` passes; the self-test in `ios-build` runs the base self-test and the isolation pairs on the simulator with their expected outcomes; one scenario of VIEW-1 against the skeleton fails at a check step on the simulator; the scenario's real time and the build's minutes are written into `docs/generation/progress.md`. Fix rounds go to 05 (and to 04 for `SunshineUI`'s compile errors).

## 3. Wave 3: steps, calculations, data, look, the real platform, the simulator's device (15, 4 at a time)

Start 42, 19, 06 and 14 first: 42 and 19 need the most macOS rounds. Packages 06 to 13 need only
02's interfaces; 14 to 18 only 04's.

- [x] 3.1 Package 42 `simulator-device`: every member of `Device` on the simulator, Hands' commands, the agent's Apple side. Verify: its brief's checks.
- [x] 3.2 Package 19 `apple-platform`: the real platform of design D5.7 and the scene with restoration. Verify: its brief's checks.
- [x] 3.3 Package 06 `steps-network`: steps of 6.2 and 6.13. Verify: its brief's checks.
- [x] 3.4 Package 14 `core-earth-time-sun`: EARTH, CLOCK, SKY and their case kinds. Verify: its cases pass; its brief's checks.
- [x] 3.5 Package 07 `steps-terrain`: steps of 6.3. Verify: its brief's checks.
- [x] 3.6 Package 08 `steps-location-storage`: steps of 6.4, 6.5 and 6.14. Verify: its brief's checks.
- [x] 3.7 Package 09 `steps-device-lifecycle`: step 2 and the steps of 6.6 but 51, 52, 54. Verify: its brief's checks.
- [x] 3.8 Package 10 `steps-gestures-controls`: steps of 6.7, 6.8 and 6.9 but 79. Verify: its brief's checks.
- [x] 3.9 Package 11 `steps-elements-a11y`: steps of 6.10 but 100 and 102, and of 6.15. Verify: its brief's checks.
- [x] 3.10 Package 12 `steps-layout-pixels`: steps of 6.11. Verify: its brief's checks.
- [x] 3.11 Package 13 `steps-map-timing`: steps of 6.12 and 6.16, the timing command. Verify: its brief's checks.
- [x] 3.12 Package 15 `core-terrain-horizon`: TERR and its case kinds. Verify: its cases pass; its brief's checks.
- [x] 3.13 Package 16 `core-search-stores`: the pure parts of search and regions with their case kind; the settings, places and regions stores. Verify: its cases pass; its brief's checks.
- [x] 3.14 Package 17 `data-net`: scheduler, connectivity, tile store, elevation store, map tiles, Photon client. Verify: its brief's checks.
- [x] 3.15 Package 18 `look-shell`: tokens, fonts, symbols, primitives, motion, router, saved state, page and sheet hosts. Verify: its brief's checks.
- [x] 3.16 Gate, Linux: merge all 15. `run.mjs selftest --complete` passes on the model without `--allow-missing`: every step on iOS has exactly one definition, and every `model: true` step ran with a passing and a failing scenario; `run.mjs cases` passes every case of the kinds of 03, 14, 15 and 16 (65 of 96); style and unit pass. Verify: the outputs.
- [x] 3.17 Gate, macOS round 2: push. Verify, from CI: `ios-build` green (`SunshineApple`'s XCTests included); the self-test in `ios-build` complete on the simulator: every step on iOS ran with its expected outcomes, the modelled ones as design D6.6 says; every device of `simulators.json` boots on its runtime and runs one scenario (`ios-devices`), a missing one recorded as design G7 says; `sim cases` passes the same 65 cases in the simulator; `ios26` builds and runs its list's first scenario. Fix rounds go to 42, 19, 18 or the step's package.

## 4. Wave 4: features on the base (7, 4 at a time)

- [x] 4.1 Package 20 `core-sunshine-overlay`: LIGHT, SKY-4, OVL-3, OVL-4 and their case kinds. Verify: `run.mjs cases` passes 96 of 96 and prints its duration.
- [x] 4.2 Package 22 `map-view`: camera, gestures, tile layout, the map view, crosshair, start view. Verify: its brief's checks.
- [x] 4.3 Package 24 `time-panel`: selected time and day, chips, pickers, tape, details. Verify: its brief's checks.
- [x] 4.4 Package 26 `map-chrome`: the layout of the floating elements, hint, attribution, offline notice. Verify: its brief's checks.
- [x] 4.5 Package 21 `engine`: compute jobs, altitude, statistics, the works that need no sunshine. Verify: its brief's checks.
- [x] 4.6 Package 23 `settings`: `Settings`, `Custom resolution`, About, licences, keep screen on. Verify: its brief's checks.
- [x] 4.7 Package 25 `search`: the search page, saved places and answers, recent entries. Verify: its brief's checks.
- [x] 4.8 Gate, Linux: merge all 7. `run.mjs cases`: 96 of 96; the model run of the rules of waves 3 and 4 (`run.mjs scenarios`, in the background, both shards): the counts per rule go into `docs/generation/progress.md`. Verify: the outputs.
- [x] 4.9 Gate, macOS round 3: push. Verify, from CI: `ios-build` green; `sim cases` 96 of 96 in the simulator (`cases-simulator`); the scenario shards and `ios-process` run to their end and write their parts (failures are expected: wave 5 is missing); every scenario's real time is in the report, and `weights.mjs` writes the first measured weights; `ios-timing` gives its first measurements, compared with design D10 and S6. Compile errors go back to the view's package.

## 5. Wave 5: the features that need them (7, 4 at a time)

- [x] 5.1 Package 27 `point-sunshine`: horizon and periods of the crosshair, strip, badge, headline, sun line. Verify: its brief's checks.
- [x] 5.2 Package 28 `overlay`: the toggle, the overlay's steps and day, kept days, resolutions. Verify: its brief's checks.
- [x] 5.3 Package 29 `location`: the button, permission, notices, the dot, updates. Verify: its brief's checks.
- [x] 5.4 Package 31 `region-download`: the queue, interruptions, the background task. Verify: its brief's checks.
- [x] 5.5 Package 32 `offline-maps-page`: adding, listing and deleting regions, browsed tiles. Verify: its brief's checks.
- [x] 5.6 Package 33 `adaptive-restoration`: nothing lost on window changes and returns; iPad windows; the largest text sizes. Verify: its brief's checks.
- [x] 5.7 Package 30 `debug-box`: the debug switches and the box. Verify: its brief's checks.
- [x] 5.8 Gate, Linux: merge all 7. The whole model run and `verify-model-report.mjs`: every scenario that the model can run has run. Verify: the report's counts per capability in `docs/generation/progress.md`.
- [ ] 5.9 Gate, macOS round 4: push. Verify, from CI: every simulator job runs to its end and `report-ios` merges the parts (it may be red for failed scenarios, not for missing ones); the orchestrator lists the failures per capability for the closers, with the artifacts' names.

## 6. Wave 6: closing (7, 4 at a time)

The closers may meet in a file; the orchestrator merges them one by one, each rebased on the
last. Package 40 alone owns the workflow, the scripts and `ios/harness/`.

- [ ] 6.1 Package 34 `close-overlay-performance`. Verify: its brief's checks.
- [ ] 6.2 Package 35 `close-map-net`. Verify: its brief's checks.
- [ ] 6.3 Package 36 `close-time-info`. Verify: its brief's checks.
- [ ] 6.4 Package 37 `close-search-location-settings`. Verify: its brief's checks.
- [ ] 6.5 Package 38 `close-offline-platform`. Verify: its brief's checks.
- [ ] 6.6 Package 39 `close-look-navigation`. Verify: its brief's checks.
- [ ] 6.7 Package 40 `close-simulator`. Verify: its brief's checks.
- [ ] 6.8 Gate, macOS round 5 and after: push after each merged closer's fixes, or start `ios-targeted` for a closer's list. Verify, from CI on the last commit: `report-ios` passes its check: every behaviour scenario on iOS has one result, and each one not passed is listed with its rule and reason in `docs/generation/progress.md`; `ios-timing`, `ios27`, `ios-devices` with the gallery, and every Linux job are green or their red is such a listed scenario; no shard over 20 min.

## 7. Wave 7: release and review (1, then the review)

- [ ] 7.1 Package 41 `release`: the README, the overview's iOS parts and decisions, the report `docs/generation/ios-report.md`, the roadmap and `CLAUDE.md`, the isolation audit, the spikes removed. Verify: its brief's checks.
- [ ] 7.2 Gate, the audit: the orchestrator runs the whole suite once with `--fresh-process` (by hand, over the shards) and package 41's script compares the two reports. Verify: no scenario differs, or each difference is fixed or in the report.
- [ ] 7.3 Review by a fresh helper that has seen none of the run (GEN-13): the pull request against the spec, section 7 first; the trust-critical files; the modelled steps against GEN-19; its findings are fixed by their owners or reported. Verify: its list is empty or answered line by line in the report.
- [ ] 7.4 Gate, final: `./scripts/verify-local.sh` and `BASE_REF=<the base as the remote has it> ./scripts/verify-local.sh` pass; `pnpm exec openspec validate --all --strict --no-interactive`; `node tools/checks/trust.mjs --check`; CI green on the pull request's last commit, or red only for scenarios that the report lists with their reasons; the pull request is marked ready for review (GEN-9) with the report's summary, the gallery's link and the open points for the product owner. Nobody of the run merges it (GEN-5).

## Who has which rule and which case

Every rule with a behaviour scenario on iOS (121, and EARTH-3, which has cases only) belongs to
the package that builds it; every case kind (96 cases) to the package whose calculation it
tests; every capability's scenarios (994) to the closer that brings them through the simulator.
A generator checked the three lists against `node tools/spec/list.mjs --platform ios` and
`spec/cases/`.

| Package | Rules | Case kinds (cases) |
| --- | --- | --- |
| 03 `case-runner` | – | terrarium-decode (1) |
| 14 `core-earth-time-sun` | EARTH-1, EARTH-3, SKY-1, SKY-2, SKY-3, CLOCK-3, CLOCK-4 | coordinate-text (2), lv95-to-wgs84 (2), wgs84-to-lv95 (3), distance (1), map-scale (1), day-steps (3), sun-events (13), sun-position (7) |
| 15 `core-terrain-horizon` | TERR-1, TERR-3, TERR-4, TERR-5 | elevation (22), height-bound (1), horizon (9) |
| 16 `core-search-stores` | EARTH-6, FIND-6, NETW-7, REG-4 | coordinate-search (2) |
| 17 `data-net` | NETW-1, NETW-2, NETW-3, NETW-4, NETW-5, NETW-6, NETW-8, NETW-9, SRC-1, TERR-2, REG-1, KEEP-2, PRIN-4, PRIVACY-2 | – |
| 18 `look-shell` | LOOK-1, LOOK-2, LOOK-3, LOOK-4, LOOK-5, LOOK-6, VIEW-1, VIEW-2, VIEW-3, PRIN-3, PRIN-6, PRIN-7, PRIVACY-1 | – |
| 19 `apple-platform` | APPLE-1, KEEP-1, PRIVACY-3 | – |
| 20 `core-sunshine-overlay` | LIGHT-1, LIGHT-2, LIGHT-3, OVL-3, OVL-4, SKY-4, PRIN-1 | overlay (12), point-state (5), sun-periods (12) |
| 21 `engine` | BUDGET-1, BUDGET-2, BUDGET-5 | – |
| 22 `map-view` | VIEW-5, VIEW-6, VIEW-7, VIEW-8, VIEW-9, EARTH-2, EARTH-4, BUDGET-3 | – |
| 23 `settings` | CFG-1, CFG-2, CFG-3, STATE-4, EARTH-5 | – |
| 24 `time-panel` | INFO-3, INFO-4, INFO-5, INFO-9, INFO-11, CLOCK-1, CLOCK-2, STATE-3 | – |
| 25 `search` | FIND-1, FIND-2, FIND-3, FIND-4, FIND-5, FIND-7, FIND-8 | – |
| 26 `map-chrome` | VIEW-10, VIEW-11, VIEW-12, VIEW-13, SRC-2, STATE-2 | – |
| 27 `point-sunshine` | INFO-1, INFO-2, INFO-6, INFO-7, INFO-8, INFO-10, STATE-1, PRIN-2, BUDGET-4 | – |
| 28 `overlay` | OVL-1, OVL-2, OVL-5, OVL-6, OVL-7, OVL-8, OVL-9 | – |
| 29 `location` | POS-1, POS-2, POS-3, POS-4, POS-5, APPLE-2, PRIN-5 | – |
| 30 `debug-box` | CFG-4 | – |
| 31 `region-download` | REG-5, KEEP-3, APPLE-3 | – |
| 32 `offline-maps-page` | REG-2, REG-3, REG-6, REG-7, KEEP-4 | – |
| 33 `adaptive-restoration` | VIEW-4 | – |

| Closer | Capabilities (behaviour scenarios) |
| --- | --- |
| 34 `close-overlay-performance` | sun-and-shade-overlay (65), performance (26), sun-and-sunshine (28), terrain (31) |
| 35 `close-map-net` | map-screen (80), network-etiquette (67), data-sources (12), earth-and-coordinates (26), common-states (29) |
| 36 `close-time-info` | time-and-sun-information (139), time (22), selected-location (21) |
| 37 `close-search-location-settings` | place-search (105), my-location (59), settings (56), privacy (7) |
| 38 `close-offline-platform` | offline-regions (58), storage (18), platform-ios (36), principles (23) |
| 39 `close-look-navigation` | look-and-accessibility (50), screens-and-navigation (36) |
