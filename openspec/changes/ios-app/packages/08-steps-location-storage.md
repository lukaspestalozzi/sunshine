# Package 08: steps-location-storage

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.4, 6.5 and 6.14, in full; the rules below, in full, with
their scenarios.

## Goal

The step definitions of STEPS 6.4, 6.5 and 6.14 for iOS, with the world's models they need, their
model-device parts, the agent's handlers, and a passing and a failing self-test scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/LocationStorage.swift` (and further files
  `Steps/LocationStorage*.swift`)
- `ios/Sources/SunshineHarness/World/LocationStorage*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelLocationStorage.swift`
- `ios/Sources/SunshineAgent/Handlers/LocationStorage.swift`
- `ios/harness/selftest/location-storage.feature`, `ios/harness/steps/location-storage.json` (per
  step: `model: true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/LocationStorage/**`

## What to build

1. Location (25 to 32, 203 to 206, 256): the world's location model (services, access, precise or
   approximate, positions with accuracy and age on S, last known position, the dialog's answers),
   delivered through `Side.location`; D6.6 says which parts are real on the simulator.
2. Stored data (33 to 37, 257, 258): seeds written through `SunshineData`'s own formats by the
   agent before launch; storage faults (38, 39, 41) through `checkpoint`; 42 and 43 through
   `Device.system`.
3. Readings (177 to 183, 248, 259, 260, 263): stored tiles, sizes, places and answers through the
   agent; identity, backup and lowest version through `Device.system` (`notOnThisDevice` on the
   model).

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter LocationStorage`.
- State in your JSON which steps are `model: false` (31's system dialog text, 183, 259, 263, 42)
  and why.

## What only macOS CI shows

The real permission alert, `simctl privacy`, the bundle and container readings: package 42 and CI.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
