# Package 27: point-sunshine

Wave 5. Read `00-common.md` first; then design D4.3 (`PointEngine`), D10; the rules below, in
full, with their scenarios.

## Goal

The crosshair has its horizon and sun periods: strip, badge, headline and sun line show them
honestly while they load.

## Files you own

- `ios/Sources/SunshineEngine/Point.swift`
- `ios/Sources/SunshinePresentation/Panel/StripModel.swift`, `BadgeModel.swift`,
  `HeadlineModel.swift`, `Map/SunLineModel.swift`
- `ios/Apple/Sources/SunshineUI/Panel/Strip.swift`, `Badge.swift`, `Headline.swift`,
  `Map/SunLineLayer.swift`
- `ios/Tests/SunshineEngineTests/PointTests.swift`, `ios/Tests/SunshinePresentationTests/Point/**`

## What to build

1. INFO-1, INFO-2: altitude and horizon when the camera rests, again when the network returns;
   cancellation on movement; partial horizons towards the sun first.
2. INFO-6 to INFO-8, INFO-10: the strip's states per step with progress, the badge, the headline's
   texts, the sun line's length, style and symbol fill. STATE-1 and PRIN-2: loading, unknown,
   empty and error in place.
3. The works `sunPeriods` (BUDGET-4).

## Rules and cases

Rules: INFO-1 (13 scenarios), INFO-2 (8 scenarios), INFO-6 (15 scenarios), INFO-7 (12 scenarios),
INFO-8 (17 scenarios), INFO-10 (15 scenarios), STATE-1 (13 scenarios), PRIN-2 (6 scenarios),
BUDGET-4 (11 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of INFO-1, INFO-2, INFO-6, INFO-7,
  INFO-8, INFO-10, STATE-1, PRIN-2, BUDGET-4: passed and failed on the model, each failure with
  its reason (the spec, a later package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

The overlay (28).
