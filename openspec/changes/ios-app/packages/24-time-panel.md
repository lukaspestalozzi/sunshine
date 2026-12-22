# Package 24: time-panel

Wave 4. Read `00-common.md` first; then design D4.4 (selection, tape), D4.5, D5.5, D8 (I3); the
rules below, in full, with their scenarios.

## Goal

The selected time and day exist with their steps; the panel shows the chips, the pickers, the time
tape and the details, without the sunshine values.

## Files you own

- `ios/Sources/SunshineState/Selection.swift`, `TapeGestures.swift`
- `ios/Sources/SunshinePresentation/Panel/PanelModel.swift`, `ChipsModel.swift`,
  `TapeModel.swift`, `DetailsModel.swift`, `Dialogs/DatePickerModel.swift`,
  `Dialogs/ClockPickerModel.swift`
- `ios/Apple/Sources/SunshineUI/Panel/Panel.swift`, `Chips.swift`, `TimeTapeView.swift`,
  `TapeRepresentable.swift`, `Details.swift`, `Dialogs/DateDialog.swift`,
  `Dialogs/ClockDialog.swift`
- `ios/Tests/SunshineStateTests/{Selection,TapeGestures}Tests.swift`,
  `ios/Tests/SunshinePresentationTests/Panel/**`

## What to build

1. `Selection`: `Now` following S, the selected instant, the day in the device's zone as at the
   start or the last return (CLOCK-1, CLOCK-2), what a launch resets (STATE-3).
2. INFO-3 to INFO-5, INFO-9: the panel in both layouts, the chips' texts, the pickers with the
   date range of INFO-4, the tape with labels, needle, drag, fling and snap from `TouchSample`s,
   the details with the sun's events, collapsed state stored.
3. INFO-11: what follows input at once and what waits for rest. `TimeTapeView` is adjustable
   (APPLE-3). Slots for the strip, the badge and the headline (27).

## Rules and cases

Rules: INFO-3 (6 scenarios), INFO-4 (28 scenarios), INFO-5 (24 scenarios), INFO-9 (18 scenarios),
INFO-11 (4 scenarios), CLOCK-1 (4 scenarios), CLOCK-2 (5 scenarios), STATE-3 (2 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of INFO-3, INFO-4, INFO-5, INFO-9,
  INFO-11, CLOCK-1, CLOCK-2, STATE-3: passed and failed on the model, each failure with its reason
  (the spec, a later package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

Strip, badge, headline, sun line (27).
