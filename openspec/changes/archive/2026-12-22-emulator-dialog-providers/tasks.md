## 1. Feeder

- [x] 1.1 `PositionFeeder` (Java) in the test APK, its manifest entry, `FeederClient`, `EmuPositions` through it.
- [x] 1.2 `--force-queryable` for the test APK from API 30; `emulator-run.test.mjs` asserts it.

## 2. Dialog text and known limits

- [x] 2.1 `PermissionTexts.LOCATION_APPROXIMATE`, the JVM's model and its test, the emulator's finder, the self-test sentence.
- [x] 2.2 The known limits of step 29's choice and step 256 removed.

## 3. Verification

- [x] 3.1 Temporary CI job: location self-test and my-location as expected (try 3, run 50309223421); then removed.
- [x] 3.2 `BASE_REF=origin/main ./scripts/verify-local.sh` passes. The full local run was not made: CI on the pull request stands for it (the product owner, 2026-12-18); it passed (pull request 52).
