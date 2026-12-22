# Package 12: steps-layout-pixels

Wave 3. Read `00-common.md` first; then design D5, D6.2, D6.4, D6.6 (the rows of your steps),
D6.7, D9; STEPS sections 3 to 5 and 6.11, in full; the rules below, in full, with their scenarios.

## Goal

The step definitions of STEPS 6.11 for iOS, with the world's models they need, their model-device
parts, the agent's handlers, and a passing and a failing self-test scenario for each.

## Files you own

- `ios/Sources/SunshineHarness/Steps/LayoutPixels.swift` (and further files
  `Steps/LayoutPixels*.swift`)
- `ios/Sources/SunshineHarness/World/LayoutPixels*.swift`,
  `ios/Sources/SunshineHarness/Devices/Model/ModelLayoutPixels.swift`
- `ios/Sources/SunshineAgent/Handlers/LayoutPixels.swift`
- `ios/harness/selftest/layout-pixels.feature`, `ios/harness/steps/layout-pixels.json` (per step:
  `model: true|false`, and the row of D6.6 it follows)
- `ios/Tests/SunshineHarnessTests/LayoutPixels/**`

## What to build

1. Geometry from snapshots (124 to 134, 226 to 229, 250): sides, gaps, sizes, touch sizes, the
   compact or wide layout, the floating elements' distances, the safe area, the crosshair's box,
   scrolling.
2. Pixels (135 to 137, 139, 146, 230): colours with tolerances in sRGB, background and foreground
   of an element by sampling its bounds, contrast by WCAG's formula, hatching, symbols (from the
   hook, D6.2). Step 232: the bundled fonts' character maps read from the TTF files by your own
   `cmap` reader, on Linux.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: your scenarios have their expected outcomes; every step of
  your sections that is on iOS has a definition (`sunshine-test scenarios --list-missing`).
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter LayoutPixels`.
- Geometry steps are `model: true` only for elements whose frames `Layout.swift` computes; pixel
  steps are `model: false`. Step 232 runs on Linux.

## What only macOS CI shows

Every pixel step, and geometry of elements that SwiftUI lays out.

## Out of scope

The simulator's side of your `Device` members (42). The app's behaviour: a step asserts what STEPS
says, whatever the skeleton does.
