# Package 29: location

Wave 5. Read `00-common.md` first; then design D5.1 (`LocationSystem`), D6.6 (location rows), D8
(I10); the rules below, in full, with their scenarios.

## Goal

The location button, the permission flow, notices, the dot and its updates work as POS and APPLE-2
say.

## Files you own

- `ios/Sources/SunshineState/LocationState.swift`
- `ios/Sources/SunshinePresentation/Chrome/LocationButtonModel.swift`, `NoticeModel.swift`,
  `Map/PositionDotModel.swift`
- `ios/Apple/Sources/SunshineUI/Chrome/LocationButton.swift`, `Notice.swift`,
  `Map/PositionDotLayer.swift`
- `ios/Tests/SunshineStateTests/LocationStateTests.swift`

## What to build

1. POS-1 to POS-3: the button's states, when access is asked, each notice with its text, action
   and 8 s. APPLE-2: when in use only, approximate access, "Allow Once", the settings link.
2. POS-4, POS-5: the dot fresh or old, the accuracy circle, no direction; updates only while the
   map screen is visible, at most one per second, stopped in the background. PRIN-5: no position
   in any request.

## Rules and cases

Rules: POS-1 (13 scenarios), POS-2 (23 scenarios), POS-3 (4 scenarios), POS-4 (10 scenarios),
POS-5 (9 scenarios), APPLE-2 (7 scenarios), PRIN-5 (2 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of POS-1, POS-2, POS-3, POS-4, POS-5,
  APPLE-2, PRIN-5: passed and failed on the model, each failure with its reason (the spec, a later
  package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

The real `CLLocationManager` (19).
