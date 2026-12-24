# Package 07: steps-terrain

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.3, in full; the rules below, in full, with their scenarios.

## Goal

The step definitions of STEPS 6.3 (steps 20 to 24 and 202) for iOS, with the world's models they
need, their model-device parts, the agent's handlers, and a passing and a failing self-test
scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/Terrain.swift` (and further files `Steps/Terrain*.swift`)
- `ios/Sources/SunshineHarness/World/Terrain*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelTerrain.swift`
- `ios/Sources/SunshineAgent/Handlers/Terrain.swift`
- `ios/harness/selftest/terrain.feature`, `ios/harness/steps/terrain.json` (per step: `model:
  true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/Terrain/**`

## What to build

1. Synthetic terrain as elevation tiles: plains, the tables of step 21, encoded losslessly with
   `CWebPEncoder` so that the app decodes real WebP; the pinned tile sets of step 22 served from
   `spec/testdata/`.
2. Stated horizons (23, 24) and the stated sun (202) through `Side.overrides`; the map tiles'
   synthetic images (a PNG writer of your own).

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter Terrain`.
- All `model: true`.

## What only macOS CI shows

Nothing differs on the simulator.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
