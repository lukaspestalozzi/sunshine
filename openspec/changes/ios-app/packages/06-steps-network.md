# Package 06: steps-network

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.2 and 6.13, in full; the rules below, in full, with their
scenarios.

## Goal

The step definitions of STEPS 6.2 and 6.13 for iOS, with the world's models they need, their
model-device parts, the agent's handlers, and a passing and a failing self-test scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/Network.swift` (and further files `Steps/Network*.swift`)
- `ios/Sources/SunshineHarness/World/Network*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelNetwork.swift`
- `ios/Sources/SunshineAgent/Handlers/Network.swift`
- `ios/harness/selftest/network.feature`, `ios/harness/steps/network.json` (per step: `model:
  true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/Network/**`

## What to build

1. Steps 5 to 19: the servers' rules by request kind (STEPS 4.1), answers, delays on S, held and
   unanswered requests, defects (step 15's list), headers, generated place answers, changed tiles
   with validators.
2. Steps 163 to 176 and 262 over the request log: counts between instants, order, gaps, headers,
   concurrency and windows per server, coordinates in any request. Connectivity states of steps 5
   to 7.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter Network`.
- All your steps are `model: true`: run each against the stub on the model.

## What only macOS CI shows

Nothing differs on the simulator: the HTTP seam is the same code. The real `URLSession` is package
19's.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
