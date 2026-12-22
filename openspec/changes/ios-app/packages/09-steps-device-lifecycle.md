# Package 09: steps-device-lifecycle

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.6, in full; the rules below, in full, with their scenarios.

## Goal

The step definitions of STEPS 6.6 (but 51, 52, 54) and step 2 for iOS, with the world's models
they need, their model-device parts, the agent's handlers, and a passing and a failing self-test
scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/DeviceLifecycle.swift` (and further files
  `Steps/DeviceLifecycle*.swift`)
- `ios/Sources/SunshineHarness/World/DeviceLifecycle*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelDeviceLifecycle.swift`
- `ios/Sources/SunshineAgent/Handlers/DeviceLifecycle.swift`
- `ios/harness/selftest/device-lifecycle.feature`, `ios/harness/steps/device-lifecycle.json` (per
  step: `model: true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/DeviceLifecycle/**`

## What to build

1. Window, insets, rotation, text size (the table 100 % … 310 % to content size categories, with
   the nearest category and the error stated), device settings (48), language (49), display scale
   (210), the iPad window (251).
2. Background and foreground (55, 56, 57), process ends (58, 59, 61), restart (60), power loss
   (219), update (209), the platform stopping a download (255), as the rows of D6.6 say. On the
   model: 58, 59, 61 by discarding the graph; the others `model: false`.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter DeviceLifecycle`.
- Run the model ones against the stub; list the `model: false` ones with their reasons.

## What only macOS CI shows

Every device command (`simctl`, Hands) is package 42's; what you define is the step's meaning.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
