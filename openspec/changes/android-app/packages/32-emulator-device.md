# Package 32: the emulator's device parts and steps

Wave 4. Read `00-common.md` first; design D5.2, D6.2, D6.3, D9 gaps 1 and 2, risks R1, R5, R6;
`openspec/STEPS.md` 4.8 and the rows of steps 30, 60, 181 to 184, 211 to 213, 219, 244, 245,
252, 253, 259, 263; the results of emulator round 1 in `docs/generation/progress.md` and in your
task message. **Nothing of this package runs on your machine**; the gate of wave 4 runs it in
CI.

## Goal

On the emulator every part of `Device` drives and reads the platform itself, and the 16 emulator
steps have definitions with self-tests, so that `selftest --complete` can pass for all 232
steps.

## Files you own

- `android/app/src/androidTest/kotlin/sunshine/emulator/device/EmuWindow.kt`, `EmuRadio.kt`,
  `EmuPositions.kt`, `EmuJobs.kt`, `EmuNotices.kt`, `EmuInstalled.kt`, `EmuOpened.kt`,
  `EmuFiles.kt`, `EmuDialogs.kt` (UI Automator)
- `android/harness/src/main/kotlin/sunshine/harness/steps/Platform.kt` (the 16 emulator steps;
  replace their `EmulatorOnly` registrations in `steps/Device.kt` of package 08, which is the
  one line a step you may change there),
  `android/harness/src/main/assets/selftest/platform.feature`

## What to build

1. Each part by the emulator column of D6.2's table. Shell commands through
   `UiAutomation.executeShellCommand`; say for each command which Android versions (29, 31, 33,
   37) accept it, from the platform's documentation, and branch where they differ.
2. The permission dialogs (location with both precisions, notifications on 33 and newer)
   operated by UI Automator by resource id first and text second, for each of the four API
   levels; the JVM models of package 07 use the same texts.
3. Steps 181, 182, 244, 245 from `NotificationManager` and the running services; 183, 184, 263
   from `PackageManager` (the app's own permission that AndroidX defines does not count); 259
   from the installed package's backup rules against the folders that hold each `{kept}`; 211,
   212 as checks of the profile; 213 by `appops` (R6) with the injected refusal as the
   documented fall-back behind one switch; 252 and 253 by the platform's split screen and free
   windows; 60 and 219 by D9 gap 1.
4. Self-test scenarios for each, against the stub (the stub posts a notification and runs a
   foreground job when its stage says so).

## Rules

ANDROID-1 to ANDROID-3, REG-5, PRIVACY-3, KEEP-1, KEEP-2, GEN-19.

## Checks (beside the common ones)

- `node android/scripts/run.mjs build` builds the test APK.
- `node android/scripts/run.mjs selftest --complete` still passes on the JVM (the 16 steps are
  left out there, and the self-test of D6.2 that compares the emulator-only members with STEPS
  4.8's list passes).
- List, per step, what you could not check without a device and what in CI's log would show a
  fault.

## Out of scope

Fixing what the CI round shows (the gate, 40).
