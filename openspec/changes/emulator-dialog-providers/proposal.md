# Emulator dialog providers

## Why

On the emulator the location permission dialog never offered a choice of precision: the platform
granted approximate access without a dialog, so steps 29 (a choice the dialog does not offer) and
256 (approximate access alone) could not reach the dialog they check, and two known limits stood
for them. The cause was the harness, not the platform (Android emulator testing research,
2026-12-18): `EmuPositions` added its test location providers through the app's own
`LocationManager`, which makes the app a "location provider package", and PermissionController
grants such a package coarse access on its own. Decision 2 of the product owner (2026-12-18)
fixes this first.

Off-roadmap: harness work after the platform's change; no roadmap row.

## What Changes

- The test providers are added, set and removed by a content provider in the test APK
  (`PositionFeeder`, Java), which runs in the test package's own process and uid; the app's
  process reaches it through `ContentResolver.call`. The app is no longer a location provider
  package.
- `emulator-run.mjs` installs the test APK with `--force-queryable` (API 30 and later), so the app
  can see the feeder's authority.
- The dialog for approximate access alone has its own text on API 37 ("Allow Sunshine to access
  this device's approximate location?", seen in CI): `PermissionTexts.LOCATION_APPROXIMATE`, the
  JVM's model shows it, the emulator's definitions find the dialog by it, and the self-test's
  expected sentence for step 256 names it.
- `android/known-limits.json`: the entries for "Step 29 fails on a choice that the dialog does not
  offer" and "Step 256 fails when the app asks only for approximate access" are removed (QA-3
  unchanged, decision 4).

## Non-goals

- Step 29 "once" and step 26 (withdrawing access) stay known limits: they need a driver outside
  the app's process (a later change).
- No change to the app, the spec or STEPS.md.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Tooling only (`skip_specs: true`).

## Impact

- Spec rules touched: QA-3 (two known limits fewer), QA-6 (the simulated world reaches the
  platform as a device would).
- Trust-critical files (QA-8): `android/known-limits.json`, the self-test feature
  `android/harness/src/main/assets/selftest/location.feature`, `android/scripts/emulator-run.mjs`.
