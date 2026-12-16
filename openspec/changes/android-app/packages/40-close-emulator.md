# Package 40: closing on the emulator

Wave 7, alone, in rounds. Read `00-common.md` first; design D5.2, D6.3, D7, D9, every risk;
`openspec/STEPS.md` 4.8; the emulator's merged report and artifacts of the last CI run, whose
folder your task message names.

## Goal

The emulator run in CI, which is Android's test report, is complete and green: the 30
`@emulator` scenarios, the device profiles, the 25 timing scenarios, and every scenario that
passes on the JVM and fails on the emulator; or each remaining failure is a reported conflict
with the spec.

## Files you own

- no file of your own: any file under `android/`, and the Android jobs of
  `.github/workflows/ci.yml`

## What to build

1. You cannot run an emulator. Work from the artifacts: for each failed scenario the failed
   step, the screenshot, the semantics tree, the request log, the app's log and the
   instrumentation's output. Group the failures by cause before you fix anything, and write the
   groups down in `docs/generation/android-emulator-rounds.md` (a table per round: cause,
   scenarios, fix, result).
2. Fix a whole group per commit. Where the JVM model and the platform differ, the platform
   decides: correct the model too, so that the JVM run shows the same (risk R3), and run the
   affected scenarios on the JVM.
3. At the end of a round, deliver: the lead pushes the generation branch, waits for CI and starts
   you again with the new artifacts. Expect 3 to 5 rounds; say after each what you expect the
   next run to show.
4. Timing (BUDGET-2): read each measurement and its bound from the timing part; a scenario
   within 20 % of its bound is reported as a risk also when it passes. Performance fixes go into
   the app, never into the measurement.
5. The suite's duration: if a shard takes more than 15 min, change the weights or the number of
   shards (R4) and say what you measured.
6. Never weaken a definition to make the emulator pass. A step that the platform cannot be made
   to show (risks R5, R6, D9 gap 1) keeps its documented fall-back and is reported.

## Rules

GEN-19, QA-2, QA-3, BUDGET-1, BUDGET-2, DX-3, ANDROID-1 to ANDROID-3, REG-5.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios` for every scenario you touched through a model: still
  green on the JVM.
- After the last round: `report-android` exits 0 in CI, or the list of what stays red with
  reason and evidence.

## Out of scope

New features. The release (41).
