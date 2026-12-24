# Package 23: settings

Wave 4. Read `00-common.md` first; then design D4.2 (`Settings`), D4.5, D8 (I6, I11, I17); the
rules below, in full, with their scenarios.

## Goal

`Settings`, `Custom resolution`, About and the licences work and persist.

## Files you own

- `ios/Sources/SunshineState/KeepScreenOn.swift`
- `ios/Sources/SunshinePresentation/Settings/**`, `Dialogs/ChoiceDialogModel.swift`,
  `Dialogs/LicencesDialogModel.swift`
- `ios/Apple/Sources/SunshineUI/Settings/**`, `Dialogs/ChoiceDialog.swift`,
  `Dialogs/LicencesDialog.swift`
- `ios/Tests/SunshinePresentationTests/Settings/**`

## What to build

1. CFG-1: the entries in order with their values, choice dialogs, the custom resolution page with
   its sliders and limits; STATE-4: what persists and how each value falls back.
2. CFG-2: effects of each setting on the rest of the app through `Settings.observe` (coordinates'
   format EARTH-5, keep screen on). CFG-3: About, the links, the licences from `licences.json`.

## Rules and cases

Rules: CFG-1 (27 scenarios), CFG-2 (12 scenarios), CFG-3 (4 scenarios), STATE-4 (8 scenarios),
EARTH-5 (10 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of CFG-1, CFG-2, CFG-3, STATE-4,
  EARTH-5: passed and failed on the model, each failure with its reason (the spec, a later
  package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

The debug box (30). `Offline maps` (32).
