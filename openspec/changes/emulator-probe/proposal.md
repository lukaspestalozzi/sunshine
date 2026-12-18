# Emulator probe

## Why

The product owner decided on 2026-12-18 to make the Android emulator test the real platform:
small harness fixes first, then a second runner outside the app's process (decision 2 of the
Android emulator testing research). The research left five questions that only the emulator in
CI can answer: whether the images have a heading sensor, whether system-owned test location
providers work, whether a test can reach the emulator's controls, how to produce "connected
without internet", and how long a reboot takes. This change answers them once, on the images
that CI uses, before the fixes are built on them.

Off-roadmap: harness work after the platform's change; no roadmap row.

## What Changes

- `android/scripts/emulator-probe.sh`: a diagnostic script that prints what the platform does on a
  running emulator. It checks nothing and no CI job runs it.
- The findings of three CI runs on the API 37 (`default`) and API 31 (`android-12`) images, in
  `design.md`, with what each means for the next changes.
- A temporary CI job ran the script on pushes of this branch; it is removed again.

## Non-goals

- No change to the harness, the app or the known limits; the fixes are their own changes.
- API 29 and 33 were not probed: the fixes that depend on the findings are tried there in CI.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Tooling only (`skip_specs: true`).

## Impact

- Spec rules touched: QA-3 (which emulator limits are real), QA-6 (the simulated world reaches
  the platform), GEN-19 (the emulator in CI).
- Trust-critical files (QA-8): `android/scripts/emulator-probe.sh`.
