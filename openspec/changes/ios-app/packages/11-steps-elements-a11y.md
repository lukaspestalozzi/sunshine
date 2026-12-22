# Package 11: steps-elements-a11y

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.10 and 6.15, in full; the rules below, in full, with their
scenarios.

## Goal

The step definitions of STEPS 6.10 and 6.15 (but 100 and 102) for iOS, with the world's models
they need, their model-device parts, the agent's handlers, and a passing and a failing self-test
scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/ElementsA11y.swift` (and further files
  `Steps/ElementsA11y*.swift`)
- `ios/Sources/SunshineHarness/World/ElementsA11y*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelElementsA11y.swift`
- `ios/Sources/SunshineAgent/Handlers/ElementsA11y.swift`
- `ios/harness/selftest/elements-a11y.feature`, `ios/harness/steps/elements-a11y.json` (per step:
  `model: true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/ElementsA11y/**`

## What to build

1. Text comparisons with STEPS 3.4's rules (own text, groups, tolerances, the `where` table,
   lines), enabled, selected, on, focus, results and recent entries as tables, opened addresses,
   system settings, the dialogs' contents, the keyboard, "no control other than".
2. Accessible name, value, role and offered actions (185 to 188) from the snapshot and `Side`.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter ElementsA11y`.
- All `model: true` but 119.

## What only macOS CI shows

That XCUITest's snapshot gives the same texts and roles as the element tree: package 42 maps
roles; CI shows it.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
