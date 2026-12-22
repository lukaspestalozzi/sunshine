# Package 10: steps-gestures-controls

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.7, 6.8 and 6.9, in full; the rules below, in full, with
their scenarios.

## Goal

The step definitions of STEPS 6.7, 6.8 and 6.9 (but 79) for iOS, with the world's models they
need, their model-device parts, the agent's handlers, and a passing and a failing self-test
scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/GesturesControls.swift` (and further files
  `Steps/GesturesControls*.swift`)
- `ios/Sources/SunshineHarness/World/GesturesControls*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelGesturesControls.swift`
- `ios/Sources/SunshineAgent/Handlers/GesturesControls.swift`
- `ios/harness/selftest/gestures-controls.feature`, `ios/harness/steps/gestures-controls.json`
  (per step: `model: true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/GesturesControls/**`

## What to build

1. Map and tape gestures (62 to 69, 74 to 78) as timed finger paths through `Device.touch`; the
   closed loops of D6.3 (64, 75, 89) with at most 6 rounds; pinch about a point; rotate and tilt.
2. Controls (80 to 99, 221): back, outside taps, dismissing, typing and replacing, keys,
   accessibility actions through `Side.accessibilityAction`, toggles, sliders, the date and clock
   dialogs, search, choices, scrolling until in view, noting text and bounds.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter GesturesControls`.
- All but the system keyboard's presence are `model: true`; on the model a path becomes
  `TouchSample`s.

## What only macOS CI shows

Real gesture timing, the pickers and the keyboard: package 42 and CI.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
