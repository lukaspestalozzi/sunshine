# Package 02: scenario harness

Wave 2, beside 03 and 04. Read `00-common.md` first; design D5 (all), D6 (all), D7, D9 gaps 1
and 2; `openspec/STEPS.md` sections 2.7, 3 to 5 in full and steps 1, 3, 4, 51, 52, 54, 79, 100,
102; `docs/test-report.md`; `tools/spec/README.md`.

## Goal

A scenario of the generated feature files runs on the JVM against the app, in a simulated world,
on simulated time, and its result is written to a report part. The self-test runs hand-written
scenarios against a stub that has every test id and no behaviour.

## Files you own

- `android/scripts/features.mjs`, `shards.mjs`, `verify-jvm-report.mjs`, their tests
- `android/harness/src/main/kotlin/sunshine/harness/run/**`, `report/**`, `geo/**`,
  `device/Device.kt`, `stub/**`, `steps/Base.kt`
- `harness/…/world/World.kt`, `Servers.kt`, `RequestLog.kt`, `Seed.kt`, `Clock.kt`, and one file
  per later part with its interface and an empty implementation: `Rules.kt`,
  `HttpCacheModel.kt`, `Terrain.kt` (the default plain only), `WebpWriter.kt` (uniform tiles
  only), `Pinned.kt`, `Horizons.kt`, `Storage.kt`
- `harness/…/ui/Tree.kt`, `Find.kt`, and one file per later part with its interface and an empty
  implementation: `Text.kt`, `Gestures.kt`, `Controls.kt`, `Boxes.kt`, `Pixels.kt`, `Fonts.kt`,
  `Contrast.kt`, `A11y.kt`, `MapRead.kt`, `Timing.kt`, `Notes.kt`
- `harness/…/app/SimulatedHttp.kt`, `SimulatedConnectivity.kt`, `FaultyStorage.kt`
  (pass-through), `HarnessHook.kt`, `HarnessExecutor.kt`
- `android/harness/src/main/assets/selftest/base.feature`; `android/harness/weights.json`
  (empty)
- `android/app/src/test/kotlin/sunshine/jvm/suites/{SelfTest,Scenarios,Timing}.kt`,
  `jvm/device/JvmDevice.kt`, `JvmAppProcess.kt`, `JvmScreen.kt` (the plain shot of one window;
  12 composes), and one empty file per other part (`JvmWindow.kt`, `JvmRadio.kt`,
  `JvmPositions.kt`, `JvmJobs.kt`, `JvmOpened.kt`, `JvmFiles.kt`)
- shared: `.github/workflows/ci.yml` (jobs `android-jvm` and `android-cases`, as D7 and
  `docs/test-report.md` section 6), `scripts/verify-local.sh` (the cases with their report
  check, the self-test, the JVM scenarios, `verify-jvm-report`; package 03 writes the cases'
  program in this wave)

## What to build

1. `features.mjs` (D6.2): generate, compile with `loadVocabulary` and `matchStep`, write
   `android/build/scenarios.json`; unit tests: a step without a row fails, a step with two
   readings fails, tables and captures arrive whole.
2. The runner of D6.2: registry by number, the parameter parsers of every type of STEPS 3.2 to
   3.8 with unit tests from the examples of section 3, idle after every step (D5.3, every
   condition, read twice), the settle second, lockstep of S and Compose's `mainClock` as D5.3
   says, the real-time limits, the checks of 4.7, artifacts of a failure, selection (DX-2), no
   retries.
3. `Device` with every part and member of D6.2's table, typed and documented, each part in its
   own nested interface so that the packages of wave 3 implement disjoint files; `EmulatorOnly`.
   Write `JvmAppProcess` in full: launch by `ActivityController`, close, background, foreground,
   `endProcess` with the saved state parcelled and read back (spike S4), `forceStop`, `update`
   (the graph rebuilt, the data kept).
4. The world as far as a launch needs it: the three servers with the defaults of STEPS 4.1,
   pairing and log, held, delayed, not accepted and failed answers as mechanisms, delivery in
   sending order with idle between, a foreign host failing the scenario; the seed; the
   scenario's S (4.2).
5. The base steps. Step 52 stores the last view with `SettingsFormat.toEntries` (D4.6; package
   04 writes it in this wave: build against the signature). Step 79 taps by test id, or a text
   inside a target (3.4), at a screen position through the root's input. Steps 100 and 102 read
   the tree at idle, never wait.
6. The stub (D6.2): `StubActivity` with every Android test id and readable state, driven by
   `StubApp`; the self-test with `@fails-at-<n>`, `@stage-<name>` and `--complete`. Scenarios in
   `base.feature` for each base step, passing and failing, and for the harness itself: every
   item of D6.2's list under "The stub and the self-test".
7. The report writer and the shard script with unit tests: the shards hold every scenario once;
   a part validates against `docs/test-report.md`; `tools/checks/report-check.mjs` accepts
   merged parts of a run whose tests all ran. `verify-jvm-report.mjs` with tests for: exit 0; a
   missing scenario; a failed one; an `@emulator` scenario not expected.
8. The harness must not need the app: everything it reads of the app goes through `AppGraph`'s
   public members, `TestHook` and the semantics tree.

## Rules

QA-1, QA-3, QA-6, DX-2, DX-4, DX-5, GEN-19; STEPS 4.1, 4.2, 4.6, 4.7, 4.8, 5.1 to 5.6.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest` passes, three times in a row with the same results;
  give its seconds.
- `node android/scripts/run.mjs scenarios --name "<a scenario of VIEW-5>"` runs and fails at a
  check, not at the launch (the app has no behaviour yet), and the part names the failed step.
  Give the seconds of one scenario, warm and cold (DX-3: 30 s).
- After a run of one whole shard of 4 in the background: the part is complete for that shard
  (every scenario has an outcome, none is missing); say how long it took and the mean per
  scenario.

## Out of scope

Every step not named above (wave 3). The cases (03). The emulator (33): keep `Device` free of
any JVM class so that 33 can implement it.
