# Package 26: map-chrome

Wave 4. Read `00-common.md` first; then design D4.5 (`Layout.swift`), D8 (I12, I13); the rules
below, in full, with their scenarios.

## Goal

The floating elements stand where VIEW-10 and VIEW-11 put them in every window, with the hint, the
attribution and the offline notice.

## Files you own

- `ios/Sources/SunshinePresentation/Chrome/ChromeModel.swift`, `Layout.swift`,
  `TopCardModel.swift`, `AttributionModel.swift`, `ButtonsModel.swift`
- `ios/Apple/Sources/SunshineUI/Chrome/Chrome.swift`, `TopCard.swift`, `Attribution.swift`,
  `Buttons.swift`, `MapScreen.swift`
- `ios/Tests/SunshinePresentationTests/Chrome/**`

## What to build

1. `Layout.swift`: compact and wide, the safe area, the distances, what gives way in VIEW-11's
   order, as pure functions over sizes with tests for every window of the scenarios' tags and text
   sizes up to 310 %.
2. VIEW-12 the hint, VIEW-13 and SRC-2 the attribution with its links, legend and 5 s, STATE-2 the
   offline notice; the Settings button and the search pill; slots for the toggle, the status card,
   the location button, notices and the debug box (28 to 30).

## Rules and cases

Rules: VIEW-10 (12 scenarios), VIEW-11 (6 scenarios), VIEW-12 (5 scenarios), VIEW-13 (14
scenarios), SRC-2 (6 scenarios), STATE-2 (6 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of VIEW-10, VIEW-11, VIEW-12, VIEW-13,
  SRC-2, STATE-2: passed and failed on the model, each failure with its reason (the spec, a later
  package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

The elements in the slots.
