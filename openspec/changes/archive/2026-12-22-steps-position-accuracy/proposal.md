# Step 27 without `without an accuracy`

## Why

Step 27 offers `the device reports the position {position} without an accuracy` on the apps
(STEPS 3.3, `{accuracy}`). No platform can report such a position: Android drops a location
without an accuracy from every provider (`Location.isComplete`, API 29 to 37), iOS treats a
negative accuracy as an invalid position, and the web requires one. On the emulator the step
can only fail, so the self-test's step 27 scenario sits on `android/known-limits.json`. The
product owner decided on 2026-12-18 (decision 1 of the Android emulator testing research) to
remove the value everywhere.

Off-roadmap: this is the first of the changes that make the Android emulator test the real
platform (decisions 1 to 4 of that research). No roadmap row covers harness work after a
platform's change; `docs/roadmap.md` gets no new row.

## What Changes

- `openspec/STEPS.md` 1.5: the enumeration `{accuracy}` has one value, `with an accuracy of
  {distance}`; a changelog row records the removal. The product owner approves this by merge
  (QA-1); the lock job (QA-5) fails on the changed line, as it must.
- The spec tooling reads `{accuracy}` from 3.3 and keeps working; its tests no longer expect
  the value.
- Android: the parameter reader, the step 27 definition and both device implementations take
  an accuracy that is always given. The self-test scenario of step 27 no longer reports a
  position without one, and its entry in `android/known-limits.json` goes.
- Web: the parameter reader and step 27 lose the branch that refused the value; the self-test
  scenario that showed it fails on the web goes.

## Non-goals

- The app's handling of a platform position without an accuracy (`Location.hasAccuracy()`)
  stays: real devices may still deliver one, and the app draws no circle then.
- No scenario of `openspec/specs/` uses the value; none changes.
- Historical reports in `docs/generation/` keep their text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. No requirement or scenario changes; the change touches the step vocabulary and the
harnesses only, so `.openspec.yaml` carries `skip_specs: true`.

## Impact

- Spec rules touched: POS-4 (the accuracy circle), QA-1 (the vocabulary), QA-3 (the known
  limits).
- Trust-critical files (QA-8): `openspec/STEPS.md`, the Android and web step definitions and
  parameter readers, `android/known-limits.json`.
- No change to the app code of either platform.
