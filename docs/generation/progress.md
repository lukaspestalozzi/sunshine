# Progress record of the generation from spec 0.12

The section "iOS" is the running generation; the sections after it are the record of the website's
and Android's.

## iOS (spec 0.14)

- Base: `main` at `f90e60e`. Branch: `claude/project-thread-c05k33`. The product owner gave the go
  on 2026-12-22 at 10:45 UTC; phase 1, its answers and the plan: `docs/generation/ios-preparation.md`.
- Change: `openspec/changes/ios-app/`. Helpers work in worktrees `/home/user/wt/i<nn>` on local
  branches `helper/i<nn>`, by `docs/generation/helper-rules.md`; the orchestrator merges, pushes
  and reads macOS CI for them.
- Done: phase 1. Wave 0: the design (i00, Fable) merged: `design.md` D1 to D10, `tasks.md` with 7
  waves, 43 package briefs in `packages/`.
- Wave 1: 01 `toolchain-seam` and 01b `spikes` merged. Gate 1.3 on this machine: the quick check
  and every iOS step pass (90 unit tests, 131 script tests). The Android steps of the full
  `verify-local.sh` did not run here (no Android SDK installed; no Android file changed): CI runs
  them; the SDK is installed before the final gate.
- Wave 2, Linux: 02 `scenario-harness`, 03 `case-runner`, 04 `app-skeleton` merged (13:05 UTC), with
  02's stand-in app replaced by one over `AppGraph` and steps 199 to 201 registered. Gate 2.4: 227
  unit tests pass; self-test 32 passed, 19 failed as they must, 2 not run (step 54, simulator);
  96 cases run, `ref-25` passes, 95 `no calculation`; a VIEW-1 scenario launches the skeleton and
  stops at step 118, which has no definition yet.
- First push (`3987173f`): both iOS jobs were red because `ubuntu-latest` is 26.04 and the pinned
  Swift is built for 24.04; the iOS jobs now run on `ubuntu-24.04`.
- 05 `simulator-run`, 06 `steps-network`, 14 `core-earth-time-sun`, 15 `core-terrain-horizon`
  merged (13:50 UTC): 358 unit tests, self-test 64 and 54 as expected, 65 of 96 cases pass, the
  other 31 have no calculation yet; `ios-checks` and `ios-unit-core` green on `67ca2a34`.
- 17 `data-net`, 18 `look-shell`, 19 `apple-platform`, 42 `simulator-device` merged (14:35 UTC):
  484 unit tests. 42 and 19 are written but have not run on a Mac.
- macOS round 1 on `53c9c3cf` (run 51074013661): `ios-build` green at its first compile;
  `ios-selftest` was dropped without a runner after 24 min, so gate 2.6 is still open.
- Spikes: S1, S3, S4, S6 decided, S5 for xcode-27; S2 has had no runner in two runs. S2 and S5 for
  macos-26 run again.
- Found beside the work: the website's property test of SKY-3 (`web/src/core/sun.test.ts:205`)
  failed once in CI (run 51074002456) with seed 417391757, latitude −79.996°: main's code, not this
  change's; for the product owner.
- 16 `core-search-stores`, 07 and 09, 08, 10 merged (15:25 UTC): 613 unit tests, 67 of 96 cases;
  self-test 152 and 138 as expected, 4 with another outcome (steps 36, 179, 258: 08's readings
  meet 16's stores; to fix).
- macOS round 2 on `79fbd937`: `ios-build` green, `ios-selftest` dropped again. The label `xcode-27`
  gave 5 of 12 jobs no runner today and let the others wait 5 to 46 min; `macos-26` mostly started
  within 8 min. So the simulator's jobs run on `macos-26` with Xcode 26.6 and iOS 26.5 for now
  (`ios/.xcode-version`, `ci.yml`); STEPS section 3 lets the definitions pin any iOS from 26 on.
  Decide before wave 6 closes: the main runs on iOS 27 again, or a small job there.
- Decided from 10's question: transitions of pages and dialogs and the expanding details run
  without moving S and the step waits for them (STEPS 5.1, 5.2); only the camera's motions run on S.
- 20 `core-sunshine-overlay`, 22 `map-view`, 11 and 12, harness round h1 merged (16:10 UTC): 730 unit
  tests, 96 of 96 cases, self-test 194 and 206 as expected, 0 with another outcome, 47 need the
  simulator.
- macOS round 3 (run 51093992027 on `aed99a6f`): `ios-build` waited 33 min on `macos-26` and got no
  runner. Since then the self-test runs inside `ios-build` (one runner a round), and
  `.github/workflows/ios-runners.yml` measures which macOS label gives a runner.
- macOS round 4 (run 51105241989 on `43f84c93`): `ios-build` red, one name clash in the stub's
  screen, fixed. The simulator's jobs run on `macos-26-intel` from now on: it started within 6 s
  when no Mac with an Apple chip was to be had (`docs/generation/ios-simulator-rounds.md`).
- S2 decided: pixels are read in-process (exact on the iPhone 17). All spikes are done.
- 13 `steps-map-timing`, 21 `engine`, 23 `settings`, 24 `time-panel`, 26 `map-chrome` merged
  (17:05 UTC): 842 unit tests; gate 3.16 holds: every step has a definition and `selftest --complete`
  has 207 and 248 as expected, 0 with another outcome, 52 need the simulator.
- macOS rounds 5 and 6 (`docs/generation/ios-simulator-rounds.md`): a runner after 33 s and 14 min;
  round 6 (run 51122854684 on `1b75598a`) built everything in 10 min and runs the self-test in four
  jobs, the first scenarios on a simulator.
- 25 `search`, 27 `point-sunshine`, 28 `overlay`, 29 `location`, 30 `debug-box` merged (18:10 UTC): 950
  unit tests. Offline is also inferred from failed requests (STATE-2, design I7).
- First run of the scenarios on the model (18:08 UTC, about 2 min on 4 cores): 644 passed, 59 failed,
  169 need the simulator. 56 of the failures wait for regions (31, 32); the other 3 (the crosshair's
  centre, the map after a return from Settings and from Search) went to package 33.
- 31 `region-download`, 32 `offline-maps-page`, 33 `adaptive-restoration` and six repairs of an early
  review merged (19:20 UTC). Gates 4.8 and 5.8 hold: 1019 unit tests; on the model 784 scenarios pass,
  0 fail, 185 need the simulator (`verify-model-report.mjs`: complete).
- macOS round 6: the harness ran on the simulator, 60 of 507 as expected; nearly all failures came
  from the app's icon on another Home Screen page, repaired. Round 7 (run 51138048946 on `330b7271`)
  runs the self-test and the real scenarios.
- The waits for a Mac came in part from our own runs: a pull request's run starts about 20 Android and
  web jobs, and GitHub runs 20 jobs of the account at once. While only iOS changes, push with
  `[skip ci]` in the head commit's message and start the iPhone app's jobs alone:
  `gh api -X POST repos/lukaspestalozzi/sunshine/actions/workflows/ci.yml/dispatches` with `ref` the
  branch and the inputs `platform` ios, `select` suite, `value` all. The last commit runs everything.
- The simulator round after round 7 (repairs of the harness, faster preparation of the jobs), a second
  early review with its repairs, the first half of 41 `release` and the Linux half of 34 `performance`
  merged (20:10 UTC): 1034 unit tests. Round 7: self-test 288 of 315 as expected, 144 of 187 real
  scenarios passed, 16.7 s for one in the mean; a whole run needs about half of that.
- The timing tests crashed on Linux after 15 of 25 scenarios: a closure that lies bare in a `Mutex` is
  wrapped once more by every access (`Guarded.swift`), here once for every tile. Repaired with a test.
- Round 8 (run 51156077434): 548 of 567 real scenarios passed in the three parts read, 367 of 383 of the
  self-test as expected (`docs/generation/ios-simulator-rounds.md`). Ten findings of the early reviews and
  the causes of round 8 are repaired and merged (21:42 UTC).
- Round 9 (run 51177349697): 886 of 892 scenarios, 54 of 63 of the process, 24 of 25 of the timing and
  the 96 cases passed; 9 scenarios of the iPad and the largest iPhone did not run. Causes and fixes:
  `docs/generation/ios-simulator-rounds.md`.
- Five fresh reviews (22 December, 21:45 to 22:50 UTC; Fable) read the app and the tests: no wrong
  result, loss of data or crash in the app. Their findings are repaired and merged, among them the offline
  latch when one server is down, a fixed `Accept-Language`, 310 % text in small windows, the frames and
  the attitude of the map read from the view, and the start of the delivered app in CI. The small job of the
  other iOS version is now `ios27` (the main run is on iOS 26.5).
- Round 10 (run 51199138705 on `10032f26`, 23 December): 869 of 871 scenarios that ran passed. Every failure
  but one has its cause in the harness or in a job's time limit, and is repaired. The returns that looked
  like a launch (7 scenarios): the driver ended the app in front within 12 s of its start, and iOS then
  dropped the scene's state for good; it waits 16 s now (`docs/generation/ios-simulator-rounds.md`).
- Round 11 (run 51220169859 on `d31c3a0b`, by hand): all 969 behaviour scenarios ran, 821 passed; the
  timing 25 of 25, the 96 cases. 146 of the 148 failures follow an `Allow Once` (repaired in `21493afd`), one
  is the iPad window's corner (the same commit), and one the app in the background, which a busy Mac gave no
  time until iOS ended it: round 10's open cause on iOS 27 too. The driver now keeps the process's priority up
  (`1bfff6db`).
- The first gallery showed two faults of the app, both repaired: a dialog's buttons out of view in a low window
  (`DialogBody.swift`), and an iPad window's buttons over the search pill (`.minimal` in `ios/App/main.swift`).
- A last fresh review of the changes since `a34ee58c` found nothing serious; its findings are repaired
  (`7b7f0476`) or in the report (6.4).
- `platform-ios` passed after that on iOS 26.5 and 27.2, 36 of 36 each (51242734993, 51248869789).
- Round 12 (run 51250980328 on `b10159b6`, the pull request's normal run): its five scenario parts
  gave 887 of 892; all five failures come from the driver and are repaired
  (`docs/generation/ios-simulator-rounds.md`). Its pictures showed one fault of the app, a dialog's
  buttons out of view at the largest text size. `a083baa0` did not repair it (run 51277151891); the cause is
  found and repaired in `ElementPage`: the page grew with an element over the map that has no room.
- The rest of round 12 passed: self-test, process, restarts, the iPad, iOS 27.2 (66 of 66).
- The audit (run 51272575410 on `8a575cfb`, a new process for each scenario): 891 of 892, round 12's five
  failures among them; the one that failed did not begin, because XCTest did not reach the simulator.
- The documents and the report are written, and `verify-local.sh` passed (23 December, 09:26 UTC).
- The pull request's normal run on `e1a516aa` (51318963869) passed whole on 23 December, and the pull request
  was marked ready for review (`docs/generation/ios-simulator-rounds.md`, at the end).
- 24 December: `main` moved to draft 0.15 (pull request 62). It is merged into the branch, and the iOS jobs run
  when its job `plan` says so. The product owner applies none of the report's suggestions (section 10).
- In progress: the pull request's run on the merged commit. When it is green, the pull request is ready for
  review again; the change stays open for the product owner, who also archives it.
- Machine state outside the repository: Swift 6.4.4 in `/opt/swift-6.4.4` (from swift.org, linked
  as `/usr/local/bin/swift`), Node 22.23.5 in `/opt/node-22.23.5` (linked in `/root/.local/bin`).

A new context resumes from this file (GEN-13). The orchestrator updates it with every merge.

- Base: `main` at `39c980c`. Generation branch: `claude/project-thread-peazud`.
- Order: shared inputs (points 1 and 2 of GEN-13), then the website, then Android (GEN-7).
- Helpers work in worktrees under `/home/user/wt/<name>` on local branches `helper/<name>`, by the
  rules of `docs/generation/helper-rules.md`; the orchestrator merges them.
- Phase 1 questions are open with Q; the run proceeds on the recommended answers (see the report).

## Done

- Phase 1: access and tools checked (2026-12-14).

- Wave A merged: OpenSpec 2.4.1 setup (CI job `specs`, `scripts/verify-local.sh`, `CLAUDE.md`,
  session hook) and the spec tooling in `tools/spec/` (lint, rule check, generator, scenario check,
  manual checks, listing; 302 tests).
- Q answered phase 1 on 2026-12-14: all recommended answers (two runs in order, two pull requests
  with Android on `claude/android-generation`, no cap, Fable helpers with Sonnet for mechanical
  work, no attribution, website 0.2.0 and Android 0.1.0, no further probe), and gave the go.

- Wave B merged (2026-12-15): 24 capability files in `openspec/specs/`, 339 requirements, 1355
  scenarios (50 manual checks, listed in `docs/manual-checks.md`); lint, strict validation and rule
  check pass. Five writers were cut off by the usage limit; their drafts were merged as they were.
  Gaps and missing steps so far: `docs/generation/findings.md`.

- Wave C merged (2026-12-15): ten checkers checked every capability (findings in
  `docs/generation/checks/`); the specs hold 340 requirements and 1399 scenarios. The shared checks
  are in `tools/checks/` (report check, report merge, lock, trust list; 231 tests, with the harness
  proofs in `tools/checks/test/harness-proof.test.mjs`); CI has the jobs `specs`, `lock` and
  `review-list`. GEN-13 point 1 is done; of point 2 the shared part is done.

- Website design merged (2026-12-15): the OpenSpec change `openspec/changes/web-app/` (`design.md`
  D1 to D10, `tasks.md` with 7 waves, 35 package briefs in `packages/`, common rules in
  `packages/00-common.md`). Each package: one helper, worktree `/home/user/wt/p<nn>`, branch
  `helper/p<nn>` from the generation branch's current commit; its task message names that commit.
  Reading confirmed by the orchestrator: Firefox and WebKit scenarios fail locally (the session has
  Chromium only) and run in CI; reported in the generation report.

## Website packages merged
- Wave 1: 01 toolchain-seam (the web project, Platform with both clocks, the hook, the stub page, CI job web-checks). Gate passed: verify-local 12 of 12.
- Wave 2: 02 scenario-harness, 03 case-runner (with the harness proof tests/proof/wrong-calculation.test.ts), 04 app-skeleton. Gate: verify-local passes but for the expected red of test:cases; ref-25 passes; the self-test gives the same results 3 times; a scenario runs and fails at step 216 (no definition yet). One integration fix: a case-runner test assumed no TileTerrain.
- Wave 3: 05 to 18 merged; all 212 web steps defined and run in the self-test; core earth/time/sun, terrain/horizon, search, data/net, shell/look. Gate fix (helper/fix3): input events now wait one page frame (World.inputArrived), pool test limit 5 s; self-test --complete and unit tests pass 3 times under load. 64 of 96 cases pass; the other 32 wait for package 19's kinds.
- Wave 4: 19 to 25 merged (sunshine and overlay core with all four case kinds, engine and workers, map view, settings, time panel, search, map chrome). Gate passed: verify-local 14 of 14; all 96 cases pass in 21 s (ref-65 24 s). Fixes at merge: compose.test.ts conflict (22 vs 21), an engine test that relied on the overlay stub. Open for closers: searchUrl leaves ' unencoded (package 16 file; FIND-6 LV95 scenario hangs), private copies lv95ToWgs84/greatCircleMetres in core/coords-parse.ts and core/search.ts, horizon ratio with far tiles unavailable 1.11 to 1.21 against 1.1, Rattenberg horizon 57 tiles against 53, tape step 74 keeps a drag inside the visible strip.
- Wave 5: packages 26–29 merged, strip glued to the overlay's crosshair states (6c75fee). First full run: 852 of 896 web scenarios pass (43.5 min, 2 workers); timing 24 of 25 (horizon with far tiles unavailable over 1.1). The 44 failures went to the closers by capability.
- Wave 6: closers 30–34 merged (34's state glimpse kept, 30's d388ae2 dropped), fixes p36 (polar night state) and p37 (glimpse cancelled at night). Second full run 892 of 896 before those fixes; the 2 left are Firefox and WebKit, which run only in CI.
- Wave 7: package 35 release merged: Pages job, implementation overview, shard weights (6 shards 829–830 s), four full runs on fresh clones gave the same result (894 of 896, the 2 left are Firefox and WebKit), BASE_REF verify 22 of 22 with D9 gap 2's notes.
- Web PR 45: review fixes merged (p38, p39, 3b1dcb3), automated-review fix 8a120c9 (long timers); BASE_REF verify 22 of 22 on 8a120c9; CI three times on 8a120c9 all green (1106 scenarios, 96 cases, 8–11 min); web report filled in; tasks 6.5 ticked, 2.5 left (self-test runs in Chromium only).
- Android wave 1: package 01 toolchain-seam merged (Gradle project android/, seam, boundary check, run.mjs, CI jobs android-checks and android-build; 73 JUnit + 122 script tests). Gate: verify-local 18 of 18; lock and trust listing against the website's branch pass; draft PR 46 opened (base claude/project-thread-peazud).
- Android wave 2: packages 02 scenario-harness, 03 case-runner, 04 app-skeleton merged. Gate: run.mjs unit passes (harness proofs included), self-test passed 3 times (25–26 s), a JVM scenario launches and fails at its first undefined step, ref-25 fails only with no calculation; verify-local 18 of 20 (the expected red of the cases until wave 4). Open: the JVM suite runs in one fork (D6.2 wants 3, forkEvery counts classes).
- Wave 3 batch 2 merged (08 steps-device, 09 steps-gestures, 10 steps-controls, 11 steps-elements); after the merge step 119 reads the keyboard model and step 102 fills in placeholders; style, unit, build and self-test (396 scenarios) pass; tasks 3.4–3.7 ticked.
- Wave 3 batch 3 merged (12 steps-layout, 13 steps-map, 14 core-earth-time-sun, 15 core-terrain-horizon); run.mjs gives Gradle a UTF-8 locale; style, unit, build and self-test (559 scenarios) pass; cases 65 of 96 (the rest are kinds of packages 16 and 19); tasks 3.8–3.11 ticked.
- Wave 3 batch 4 merged (16 core-search-regions, 17 data-net, 18 shell-look); gate 3.16: style, unit, build pass, selftest --complete has 559 scenarios as expected and only nine emulator steps of package 32 undefined; cases 67 of 96. Pushed for gate 3.17 (emulator round 1).
- Wave 4 batch 1 merged (19 core-sunshine-overlay, 20 engine, 21 map-view, 22 settings) after main (the website's squash merge); every case passes (96 of 96); self-test 559, unit, build, style pass; tasks 4.1–4.4 ticked.
- Emulator round 1 (gate 3.17) on 99ea703: boots 22–48 s; device cases ran (67 of 96, as on the JVM then); the self-test failed in 472 of 550 scenarios on a NoSuchMethodError (the app module's test sources have no Compose compiler: fixed, the harness hosts the stub's screen) and timed out at 30 min after 550 of 558 (about 3 s a failing scenario: the self-test needs parts); android-13 and no-play did not start because adb still listed the stopped emulator (fixed in emulator.sh stop); behaviour scenarios 4.7 s a scenario on shard 2 (98 scenarios, 8 passed). Pushed for emulator round 2.
- Wave 4 batch 2 merged (2026-12-16 ~12:00 UTC): e1 (emulator round-1 fixes: self-test in 8 parts and one union job), 23 time-panel, 24 search, 25 map-chrome. After the merge: style, unit, build, self-test 559/559, cases 96/96 pass on the JVM. Emulator round 2 (run 49773534262 on c32f496, before e1): every profile boots (android-10 21 s, android-12 37 s, android-13 43 s, no-play 36 s), the device cases ran, the self-test in one shard was cancelled at 30 min after 169 of 558 scenarios (127 as expected, 42 not: package 32's device parts and emulator faults).
- Wave 5 merged (2026-12-16 ~16:30 UTC): 32 emulator-device (all Emu parts, the 16 emulator steps with 52 @emulator self-tests), 26 point-sunshine, 27 overlay, 28 location, 29 debug-box, 30 region-download, 31 offline-maps-page. Wave 5 ran beside package 32 (no shared files beyond small, listed changes). The two strip contracts of 26 and 27 were joined in AppGraph (27's class renamed OverlayStripState). verify-local (20 steps) passed on 793ba38; after 29–31: style, unit, build pass. Emulator round 3 (run 49793275325 on 8cd533e) read by package 32: 99 not as expected, 72 of them NotYet or density, now built.
- Wave 6 batch 1 merged (2026-12-16 ~21:00 UTC): e2 (the emulator's self-test: 82 problems of round 4 grouped and fixed in the harness, docs/generation/android-emulator-rounds.md), 34 (the out-of-memory errors: horizons now give tiles back; JVM timing 25/25 three times), 37 (step 124 on scrolling pages; search, location, settings pass on the JVM), 38 (step 138, region estimate on the io pool, notification update rate). Round 4 (run 49846856347 on d994fab): JVM 944 of 959, emulator 1089 of 1200, self-test on the emulator 522 of 601 with all 232 steps run; lists in docs/generation/android-failures-wave-5.md.
- Wave 6 batch 2: packages 35, 36, 39 and ci1 (CI speed-up) merged; style, build, unit, cases, quick pass
- Wave 7, package 40 round 1 merged (round 6's failures by cause, harness and app fixes, timing job earlier in CI)
- Wave 7, package 40 round 2 merged (position stamps, IME keys, storage pause, faster sun events, split screen, weights)
- Wave 7, package 40 round 3 merged (split screen, back key on API 37, timing isolation, faster flat-terrain day, weights)
- Wave 7, package 40 round 4 merged (step 239 on the emulator, rotation, splash wait, permission delegate, split-screen chips)
- Wave 7 round 5 (harness self-test) and wave 8 package 41 (report, overview, manual checks) merged; design R6 and D9 gap 1 updated
- Fast Android checks split into three jobs (ci2, DX-3); CI round 11 read (1195/1200, self-test 590/601); fresh review done (10 findings)
- Review fixes merged (rfix: network guard for test JVMs, close race, last view out of backups, step 157 tolerance, location reset, UA version) and package 40 round 6 (step 92 rotation and year scroll, self-test 205 reset race, start check of the delivered APK); local checks pass
- Round 13 read (1194/1200); stub stages for the last view fixed; package 40 round 7 merged (horizon tiles handed on before they are written, a padded PNG decoded from its image chunks, step 92 in landscape, a quiet device before each part's first scenario); local checks pass
- Round 14 (3533052, stability run 1): only the reported limits red. Its second run found AS (a keeping task the shut pools refused at a unit test's end); fixed in 02dd0dc with a test.
- Three CI runs on 9d46c64 (run 50068221377 attempts 1-3): the same 4 scenarios each time (W, step 26 x2, step 203), cases 96, timing 25, JVM 959/960; one problem a run that comes and goes (AT slow runner, AR harness proof, AN southern limit + AU step 253), all reported. Fresh-clone BASE_REF verify on 9d46c64: 32/34, red only on W. Report complete; 8.1 and 8.2 ticked, 7.1 open for W.

## In progress

- Pull request 46 ready for review; the product owner decides W and the harness's wait (AR).

## Next

- CI three times on one commit of the pull request, all green, to show the suite stable in CI's
  configuration (GEN-15); their results into the web report's placeholders.
- The pull request marked ready for review, with CI green.
- Then the Android generation on `claude/android-generation`, stacked on the website's branch,
  by the change `openspec/changes/android-app/` (designed by helper a00 on 2026-12-15:
  `design.md` D1 to D10 with six spikes, `tasks.md`, 41 package briefs in `packages/`,
  common rules in `packages/00-common.md`). Each package: one helper, worktree
  `/home/user/wt/a<nn>`, branch `helper/a<nn>` from the generation branch's current commit; its
  task message names that commit. The waves, each with its gate in `tasks.md`:
  1. 01 toolchain and seam (alone).
  2. 02 scenario harness, 03 case runner, 04 app skeleton.
  3. 05 to 13 step definitions, 14 to 16 calculations, 17 network and kept tiles, 18 shell
     and look, 33 the emulator run. Gate: the self-test complete on the JVM, then emulator
     round 1: push the generation branch and read CI (the emulator exists in CI only;
     design D9 gap 3, risk R1). Record the measured seconds per scenario and per boot here.
  4. 19 sunshine and overlay cells, 20 engine, 21 map, 22 settings, 23 time panel, 24 search,
     25 floating elements, 32 the emulator's device parts and steps. Gate: every case passes;
     push the generation branch for the self-test of all 232 steps on the emulator.
  5. 26 sunshine at the crosshair, 27 overlay, 28 location, 29 debug box, 30 region
     download, 31 Offline maps page. Gate: the first whole JVM run and the first whole
     emulator run; failures to `docs/generation/android-failures-wave-5.md`.
  6. 34 to 39 closing by capability on the JVM, failures assigned by cause.
  7. 40 closing on the emulator, in rounds from CI's artifacts.
  8. 41 release, then the review with a fresh context (GEN-15).
- Machine state the Android run relies on (set up by a00, outside the repository): the SDK
  platforms `android-37.0` and `android-37.2` in `/opt/android-sdk/platforms`, Gradle 9.9.4 and
  about 3 GB of dependencies in `~/.gradle`. A new machine gets them from
  `node android/scripts/run.mjs setup` and the first build (package 01); Maven Central limited
  this address with `429`, so the build uses Google's mirror first (design D1).
