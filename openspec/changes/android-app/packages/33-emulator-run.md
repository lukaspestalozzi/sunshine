# Package 33: the emulator run

Wave 3. Read `00-common.md` first; design D5.2, D6.2 (the device's table), D6.3, D7, D9 gaps 1
to 3, risks R1, R4, R5; `openspec/STEPS.md` 2.7 and 4.8; `docs/test-report.md`;
`.github/workflows/ci.yml`. **Nothing of this package runs on your machine** (no KVM): write it
so that the first CI round tells as much as possible, and keep every script testable without a
device.

## Goal

CI can boot each emulator profile, install the two APKs, run one scenario per instrumentation,
collect results and artifacts into report parts, and merge and check the Android report. The
self-test runs on the emulator first.

## Files you own

- `android/scripts/emulator.sh`, `emulator-run.mjs`, `emulator-images.json`, their tests
  (`android/scripts/test/emulator-*.test.mjs` with a fake `adb` on the `PATH`)
- `android/app/src/androidTest/**`: `AndroidManifest.xml`, `HarnessRunner.kt`,
  `ScenarioOnDevice.kt`, `CasesOnDevice.kt`, `device/EmuDevice.kt`, `EmuAppProcess.kt`,
  `EmuScreen.kt`, `EmuShell.kt` (shell commands through `UiAutomation`), and one file per other
  part whose members throw "comes with package 32"
- shared: `.github/workflows/ci.yml` (jobs `android-emulator`, `android-devices`,
  `android-device-cases`, `android-timing`, `report-android`, `android-targeted`; the trigger
  for `android-trial/**`), `scripts/verify-local.sh` (the emulator steps with the `[NOTE]` of
  D7), `android/README.md` (the emulator's section)

## What to build

1. `emulator.sh <profile>`: image and AVD by `sdkmanager` and `avdmanager` (proxy flags when
   `HTTPS_PROXY` is set), the profile's screen, headless start with KVM, wait for boot, the
   setup of D6.3, `stop`. Pin each image's revision in `emulator-images.json` as CI resolves it;
   the first CI run prints them.
2. `emulator-run.mjs` as D6.3: install, push, per scenario `pm clear`, resets, `am instrument`,
   the status parsed, artifacts pulled, the part written through the same format as `ReportPart`
   (the device writes each scenario's entry; the script only joins them), a dead instrumentation
   as a failure, `--shard`, `--profile` (scenarios by device tag), `--timing`, `--selftest`, the
   DX-2 options. Unit-test it against a fake `adb` that plays recorded outputs.
3. `HarnessRunner` (spike S4), `ScenarioOnDevice` (reads `sunshine.scenario`, runs `ScenarioRun`
   with `EmuDevice` and `createEmptyComposeRule`, reports by instrumentation status),
   `EmuAppProcess` by D9 gap 1 (`ActivityScenario`; `recreate()` with the graph rebuilt between
   destroy and create through an activity lifecycle callback of `HarnessApplication`; a fresh
   launch with the saved state dropped), `EmuScreen` (`UiAutomation.takeScreenshot`, the
   display's real insets).
4. `CasesOnDevice`: the case runner over pushed files (`sunshine.root` on the device).
5. The jobs of D7, each with KVM's udev rule, the AVD cached by image revision, the APKs from
   `android-build`, parts and artifacts uploaded also on failure, `report-android` exactly as
   `docs/test-report.md` 6.3. Actions pinned by commit.
6. A page in `docs/generation/` is not yours; put what the lead must look at in the first CI
   round into your delivery: the ten things most likely to fail, each with the log line that
   would show it.

## Rules

GEN-19, QA-3, QA-6, DX-2, DX-4, DX-5, BUDGET-2; STEPS 4.8.

## Checks (beside the common ones)

- `node android/scripts/run.mjs build` builds `app-release-androidTest.apk` with your classes.
- `node --test android/scripts/` passes with the fake `adb`.
- `./scripts/verify-local.sh` prints the note for the missing emulator and passes.
- The workflow file parses (`node -e` with a YAML check, or `actionlint` if it is on the
  machine; do not install it).

## Out of scope

The other device parts and the emulator steps (32). Fixing what CI shows (the gate's fix tasks,
40).
