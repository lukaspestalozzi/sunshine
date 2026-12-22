# Package 13: steps-map-timing

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.12 and 6.16, in full; the rules below, in full, with their
scenarios.

## Goal

The step definitions of STEPS 6.12 and 6.16 for iOS, with the world's models they need, their
model-device parts, the agent's handlers, and a passing and a failing self-test scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/MapTiming.swift` (and further files `Steps/MapTiming*.swift`)
- `ios/Sources/SunshineHarness/World/MapTiming*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelMapTiming.swift`
- `ios/Sources/SunshineAgent/Handlers/MapTiming.swift`
- `ios/harness/selftest/map-timing.feature`, `ios/harness/steps/map-timing.json` (per step:
  `model: true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/MapTiming/**`

## What to build

1. Map and panel readings (141 to 162, 235 to 242, 247, 261, 225): camera, overlay around a point
   (pixels on the simulator, the overlay's cells on the model: say so in the JSON), the sun line,
   strip steps, the needle, the dot and circle, the button, frames and computations from the
   hook's records.
2. Timing (194 to 198): the timed view, `Side.run` of a work, the median as D10 says, bounds and
   ratios, tiles read. `Commands/TimingCommand.swift` is yours.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter MapTiming`.
- State per step which reading the model uses.

## What only macOS CI shows

Pixel-based overlay readings and timing verdicts.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
