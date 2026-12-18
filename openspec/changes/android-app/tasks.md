# Tasks: the Android app of Sunshine

Each task below is one work package: one helper agent, one worktree, one branch from the current
commit of the generation branch. Its brief is `packages/<nn>-<name>.md`; every brief starts from
`packages/00-common.md`. The packages of one wave own disjoint files and run in parallel. A wave
starts only when every package of the wave before it is merged and that wave's gate has passed.
A task is checked off when its package is merged; its verification is the "Checks" section of
its brief, run on a fresh clone of its branch.

Waves 1 and 2 together are the scaffold and the harness: they end with a case and a scenario
running against a stub that has every test id and no behaviour, and with the harness proof
(GEN-13 point 2). No feature code is written before their gate. The emulator is in CI only
(design D7, risk R1): the lead opens the draft pull request at the gate of wave 1, and the
gates of waves 3 to 6 push the generation branch `claude/android-generation` (never `main`), so
that the pull request's CI runs the emulator jobs; the lead reads their artifacts.

## 1. Wave 1: toolchain and seam (alone)

- [x] 1.1 Package 01 `toolchain-seam`: the Gradle project `android/` with its four modules and pinned toolchain, `Platform` with the simulated clock, the hook and semantics, the boundary check, `run.mjs`, the jobs `android-checks` and `android-build`. Verify: the checks of `packages/01-toolchain-seam.md` pass on a fresh clone.
- [x] 1.2 Gate: merge 01; `./scripts/verify-local.sh` passes (shared steps, the website's steps, Android's setup, style, unit, build); the lead pushes the generation branch and opens the draft pull request (base `claude/project-thread-peazud`). Verify: its last line reads `[PASS] All … steps passed`; the APK exists.

## 2. Wave 2: harness and skeleton (3 in parallel)

- [x] 2.1 Package 02 `scenario-harness`: the features' compile, runner, world, servers with their defaults, idle and advance, `Device` with its JVM base parts, report writer, shards, the base steps 1, 3, 4, 51, 52, 54, 79, 100, 102, the stub and the self-test, the CI jobs and local steps of D7 for the JVM. Verify: the checks of its brief.
- [x] 2.2 Package 03 `case-runner`: the case runner, comparisons, pinned and synthetic terrain for cases, the part `cases`, the decoder test over all pinned tiles, the harness proof. Verify: the checks of its brief.
- [x] 2.3 Package 04 `app-skeleton`: every interface of D4 as a compiling stub, `AppGraph`, the shell and one inert component per element with its test id. Verify: the checks of its brief.
- [x] 2.4 Gate: merge 02, 03, 04. A scenario runs against the stub and against the skeleton (`node android/scripts/run.mjs scenarios --name "<one scenario of ANDROID-3>"` fails at a check step, not at the launch); a case runs (`run.mjs cases --case ref-25` fails only with "no calculation"); the harness proof passes in `run.mjs unit`; `run.mjs selftest` passes 3 times in a row with the same results. Verify: the four commands' output. Expected red from here to wave 4: `cases` as a whole. Expected red to wave 6: `scenarios`, `timing`, the merged report.

## 3. Wave 3: step definitions, calculations, network, look, emulator run (15 in parallel)

Packages 14 to 18 and 33 need only package 04 and 02's interfaces. If fewer than 15 helpers run
at once, start 33 and 05 to 13 first.

- [x] 3.1 Package 05 `steps-network`: steps of 6.2 and 6.13, the servers' rules, the HTTP cache model, the request log, connectivity. Verify: its brief's checks.
- [x] 3.2 Package 06 `steps-terrain-cases`: steps of 6.3 and 6.17, synthetic and pinned terrain as tiles, the WebP writer, horizon profiles, the stated sun. Verify: its brief's checks.
- [x] 3.3 Package 07 `steps-location-storage`: steps of 6.4 (but 30), 6.5 and the JVM steps of 6.14, the location and permission models, stored data, storage faults. Verify: its brief's checks.
- [x] 3.4 Package 08 `steps-device`: step 2 and the JVM steps of 6.6 apart from 51, 52, 54: window, rotation, settings, background, process end, update. Verify: its brief's checks.
- [x] 3.5 Package 09 `steps-gestures`: steps of 6.7 and 6.8. Verify: its brief's checks.
- [x] 3.6 Package 10 `steps-controls`: steps of 6.9 apart from 79. Verify: its brief's checks.
- [x] 3.7 Package 11 `steps-elements`: steps of 6.10 apart from 100 and 102, and of 6.15. Verify: its brief's checks.
- [x] 3.8 Package 12 `steps-layout`: steps of 6.11, the composed screen, pixels, fonts, contrast. Verify: its brief's checks.
- [x] 3.9 Package 13 `steps-map`: steps of 6.12 and 6.16, the timing suite. Verify: its brief's checks.
- [x] 3.10 Package 14 `core-earth-time-sun`: EARTH, CLOCK, SKY and their case kinds. Verify: its cases pass; its brief's checks.
- [x] 3.11 Package 15 `core-terrain-horizon`: TERR and its case kinds. Verify: its cases pass; its brief's checks.
- [x] 3.12 Package 16 `core-search-regions`: the pure parts of FIND, NETW-7 and REG-3, REG-4 and their case kinds. Verify: its cases pass; its brief's checks.
- [x] 3.13 Package 17 `data-net`: the HTTP engine, scheduler, connectivity, tile store, elevation store, map tile loader, Photon client. Verify: its brief's checks.
- [x] 3.14 Package 18 `shell-look`: tokens, fonts, icons, primitives, router, saved state, shell, back. Verify: its brief's checks.
- [x] 3.15 Package 33 `emulator-run`: `emulator.sh`, `emulator-run.mjs`, `HarnessRunner`, the emulator's base device parts, the jobs `android-emulator`, `android-devices`, `android-device-cases`, `android-timing`, `report-android`, `android-targeted`. Verify: its brief's checks (compiles; scripts' tests).
- [x] 3.16 Gate: merge 05 to 18 and 33. `run.mjs selftest --complete` passes on the JVM: every Android step but the 16 emulator steps has a definition and ran; style, unit and build pass.
- [x] 3.17 Gate, emulator round 1: push the generation branch (the draft pull request's CI). Verify: `android-emulator-selftest-complete` shows the self-test's result on the emulator (the union of the parts of `android-emulator-selftest`); every profile of `android-devices` boots and runs one scenario to its first check; `android-device-cases` runs. Each fault found goes to one fix task before wave 4 starts (the lead, or a helper with the job's artifacts); record the measured seconds per scenario and per boot in `docs/generation/progress.md`.
  - Round 1's faults outside package 32's device parts went to the fix `helper/ae1`: the self-test in parallel parts with one union job (design D7, changed after round 1), the case folders and tiles that the self-test's steps 22 and 199 read pushed to the device, the self-test's log judged by verdicts.
  - Done in rounds 2 to 4 (CI runs 49773534262, 49793275325, 49846856347): every profile boots (android-10 21 s, android-12 37 s, android-13 43 s, no-play 36 s, default 30–48 s) and runs its scenarios; `android-device-cases` passes 96 of 96; the self-test union shows its result (round 4: 522 of 601 as expected). Behaviour scenarios take about 4.7 s each on the emulator; the measured seconds are in `docs/generation/progress.md` and `android/harness/weights.json`.

## 4. Wave 4: features on the base (8 in parallel)

- [x] 4.1 Package 19 `core-sunshine-overlay`: LIGHT, OVL-3, OVL-4 and their case kinds. Verify: `run.mjs cases` passes as a whole and prints its duration.
- [x] 4.2 Package 20 `engine`: compute jobs, statistics, altitude, the works that need no sunshine. Verify: its brief's checks.
- [x] 4.3 Package 21 `map-view`: camera, renderer, gestures, crosshair, start view. Verify: its brief's checks.
- [x] 4.4 Package 22 `settings`: settings store and format, `Settings`, `Custom resolution`, About, licences, keep screen on. Verify: its brief's checks.
- [x] 4.5 Package 23 `time-panel`: selected time and day, chips, pickers, tape, details. Verify: its brief's checks.
- [x] 4.6 Package 24 `search`: saved places, search state, the `Search` page. Verify: its brief's checks.
- [x] 4.7 Package 25 `map-chrome`: layout of the floating elements, insets, search pill, first-run hint, attribution, offline and slowed notices. Verify: its brief's checks.
- [x] 4.8 Package 32 `emulator-device`: the emulator's remaining device parts and the 16 emulator steps with their self-tests. Verify: its brief's checks (compiles; unit tests of what can run on the JVM).
- [x] 4.9 Gate: merge 19 to 25 and 32. `./scripts/verify-local.sh` passes as far as wave 4 can (every case passes; the report check with `--only cases` exits 0). Push the generation branch (the draft pull request's CI). Verify: the script's last line; `android-emulator-selftest-complete` shows `selftest --complete` for all 232 steps on the emulator, or each failing step is listed with its fix task.
  - Round 4 (run 49846856347 on d994fab, after packages 19 to 33): `verify-local.sh` passed its 20 steps on 793ba38, cases 96 of 96 with `--only cases` complete. `android-emulator-selftest-complete`: 232 of 232 Android steps have a definition and ran on the emulator; 79 self-test scenarios not as expected and 3 named at the wrong step, each listed with its fix task (`e2`) in `docs/generation/android-failures-wave-5.md`.

## 5. Wave 5: sunshine on the map, offline regions (6 in parallel)

- [x] 5.1 Package 26 `point-sunshine`: horizon, periods, state, strip of the crosshair; badge, headline, strip, sun line. Verify: its brief's checks.
- [x] 5.2 Package 27 `overlay`: overlay engine, drawing, toggle, status card. Verify: its brief's checks.
- [x] 5.3 Package 28 `location`: location source, button, permission, positions, dot, notices. Verify: its brief's checks.
- [x] 5.4 Package 29 `debug-box`: the debug box and its groups. Verify: its brief's checks.
- [x] 5.5 Package 30 `region-download`: the regions' records and tile lists, the downloader, the worker, the foreground job and its notification. Verify: its brief's checks.
- [x] 5.6 Package 31 `offline-maps-page`: the `Offline maps` page, the region list, sizes, clearing, low storage. Verify: its brief's checks.
- [x] 5.7 Gate: merge 26 to 31. Run the whole JVM suite once in the background (`run.mjs scenarios`, then `run.mjs timing`); keep the parts of `android/reports/`; push the generation branch (the draft pull request's CI) and keep the emulator's merged report and artifacts. Write both lists of failed scenarios, with their failed steps, to `docs/generation/android-failures-wave-5.md` and give each closing package the failures of its capabilities, grouped by the step or module at fault where that is visible. Verify: the parts name every scenario; the measured durations replace `android/harness/weights.json`.
  - Done on d994fab with CI's parts (run 49846856347): JVM 944 of 959 pass, emulator 1089 of 1200 (cases 185 of 185 and 96 of 96), timing 24 of 25 on the emulator. Lists by closing package in `docs/generation/android-failures-wave-5.md`; `android/harness/weights.json` holds the emulator's measured milliseconds of 1616 scenarios. The local run of the whole JVM suite ran beside CI.

## 6. Wave 6: closing by capability on the JVM (6 in parallel)

- [x] 6.1 Package 34 `close-overlay-performance`: `sun-and-shade-overlay`, `performance`. Verify: every non-emulator scenario of these capabilities passes on the JVM.
- [x] 6.2 Package 35 `close-map-net`: `map-screen`, `earth-and-coordinates`, `selected-location`, `network-etiquette`, `data-sources`, `common-states`. Verify: as 6.1.
- [x] 6.3 Package 36 `close-time-info`: `time`, `time-and-sun-information`, `sun-and-sunshine`, `terrain`. Verify: as 6.1.
- [x] 6.4 Package 37 `close-search-location-settings`: `place-search`, `my-location`, `settings`. Verify: as 6.1.
- [x] 6.5 Package 38 `close-offline-platform`: `offline-regions`, `storage`, `privacy`, `platform-android`. Verify: as 6.1.
- [x] 6.6 Package 39 `close-look-navigation`: `look-and-accessibility`, `screens-and-navigation`, `principles`. Verify: as 6.1.
- [x] 6.7 Gate: merge 34 to 39 one after another, each rebased on the one before; style, unit and build pass after each merge; then the whole JVM suite once more and `verify-jvm-report.mjs`. Push the generation branch (the draft pull request's CI). Verify: the JVM report passes or lists what stays red with its reason; the emulator's merged report and artifacts are kept for wave 7.
  - CI round 6 (run 49932250183 on 2e68903, after 34 to 39, e2 and ci1 were merged one after another with style, unit and build after each): the JVM suite 960 of 960 passed in two shards and `verify-jvm-report.mjs` passed (job `android-jvm-report`); cases 96 of 96 on the JVM and on the emulator; the emulator 1180 of 1200 (20 failures, 1 of them timing); the self-test on the emulator 574 of 601 as expected, 232 of 232 steps defined and run. The merged report and the artifacts go to package 40 (wave 7).

## 7. Wave 7: closing on the emulator (alone, in rounds)

- [ ] 7.1 Package 40 `close-emulator`: every scenario that fails in the emulator run: the 30 `@emulator` scenarios, the device profiles, the timing scenarios, and what is green on the JVM and red on the emulator. Works from CI's artifacts; the lead pushes after each round. Verify: `report-android` exits 0, or every remaining failure is a reported conflict with the spec.
  - State at the end (open): seven rounds of package 40 and the lead's fixes took the emulator from 111 failures (round 4) to the same 4 in each of the three runs of `9d46c64` (run 50068221377): W (`docs/generation/android-report.md` 4.1), step 26 twice and step 203 (CI's emulator cannot perform them, section 6). None is a conflict with the spec (review A-R7), so the check is not met; W is the product owner's to decide and the 3 are manual checks. Problems that came and went are listed with their state in the report's section 7 (AN and AR reported, AT a slow runner, AU once).

## 8. Wave 8: release (alone)

- [x] 8.1 Package 41 `release`: measured shard weights, the whole local check, stability (3 runs), GEN-15's evidence, Android's column of `docs/implementation-overview.md`, the documents, the trust-critical list, the installable build. Verify: `BASE_REF=<base> ./scripts/verify-local.sh` passes on a fresh clone (with the note of D7 where there is no emulator); CI's emulator report is complete and gave the same results in 3 runs.
  - Package 41 at round 10; the lead after the review: three CI runs on `9d46c64` (run 50068221377, attempts 1 to 3: 36.9, 25.9, 26.4 min), each with the same 4 scenarios failed, cases 96/96, timing 25/25, the JVM 959/960; the emulator's report complete in runs 2 and 3 (run 1: a slow runner cut shard 9). `BASE_REF=origin/main ./scripts/verify-local.sh` on a fresh clone of `9d46c64`: 32 of 34 steps, the 2 red on W only, with D7's note. The APK: artifact 17130008761. Report sections 1 and 7.
- [x] 8.2 A reviewer with a fresh context checks the result against the spec (GEN-15); each finding is fixed or reported. Verify: the review's findings are listed with their state in `docs/generation/android-report.md`.
  - Fable, 17 December 07:25 to 07:47: findings A-R1 to A-R10, each fixed (R1, R2, R3, R4, R9, R10), partly fixed (R5), fixed in the report (R6), taken (R7) or kept with its reason (R8); listed in `docs/generation/android-report.md` section 6.

## Workflow follow-up

- `/openspec-verify-change android-app` after wave 8; then `/openspec-archive-change android-app`. With `skip_specs: true` the archive merges nothing into `openspec/specs/`.
- `docs/roadmap.md` row 4: set the status when wave 1 is merged and again when the change is archived.
- `docs/generation/progress.md`: one line per merged package; the measured times of each emulator round.
