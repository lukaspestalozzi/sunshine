## 1. Measure

- [x] 1.1 The host's phases and the instrumentation's own, per scenario in the log and as means in the summary (`emulator-run.mjs`, `ScenarioRun`, `ScenarioOnDevice`), with tests of `meanPhases` and `totalPhases`.
- [x] 1.2 The time of each step number, and the parts of the finish and of each launch (`EmuDevice.part`).

## 2. Remove the waits

- [x] 2.1 The finish makes the activities ghosts at once (`EmuAppProcess.end`).
- [x] 2.2 The runner counts a ghost's skipped stop down (`HarnessRunner`).

## 3. Verification

- [x] 3.1 android-targeted runs of my-location: 2 (before), 3, 4 (after), 5 (animation scales 0, not kept); same results (57 passed, 3 known limits).
- [x] 3.2 CI on the draft pull request passes (GEN-9 as the product owner decided on 2026-12-18).
