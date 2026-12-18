## 1. Fix

- [x] 1.1 `EmuDevice.platformMotion` reads every window of the app's process; the window with the input counts fully, the others while a motion runs.

## 2. Verification

- [x] 2.1 `run.mjs style` and `run.mjs apks` pass.
- [ ] 2.2 CI on the draft pull request passes, with the self-test part that holds selftest-controls.
