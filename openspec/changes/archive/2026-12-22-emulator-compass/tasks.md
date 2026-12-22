## 1. Compass

- [x] 1.1 `EmuCompass`, started and finished by `EmuDevice`; `EmuPositions.heading` through it.
- [x] 1.2 The HAL bypass mode on API 34+, the reset that asks again, the package check.
- [x] 1.3 The stub falls back to the orientation sensor.

## 2. Known limits

- [x] 2.1 The entries of step 203 (two self-tests, my-location) and step 235 removed.

## 3. Verification

- [x] 3.1 Temporary CI job: location and map self-tests and my-location as expected (runs 50321152876, 50326397367); then removed.
- [x] 3.2 `BASE_REF=origin/main ./scripts/verify-local.sh` passes. The full local run was not made: CI on the pull request stands for it (the product owner, 2026-12-18); it passed (pull request 53).
