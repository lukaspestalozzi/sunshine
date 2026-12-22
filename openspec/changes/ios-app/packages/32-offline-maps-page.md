# Package 32: offline-maps-page

Wave 5. Read `00-common.md` first; then design D4.4 (`RegionsState`), D4.5; the rules below, in
full, with their scenarios.

## Goal

The `Offline maps` page adds, lists and deletes regions and shows what is stored.

## Files you own

- `ios/Sources/SunshinePresentation/OfflineMaps/**`, `Dialogs/DeleteDialogModel.swift`
- `ios/Apple/Sources/SunshineUI/OfflineMaps/**`, `Dialogs/DeleteDialog.swift`
- `ios/Tests/SunshinePresentationTests/OfflineMaps/**`

## What to build

1. REG-2, REG-3: the entry in `Settings`, the page, the area as the map was when `Settings`
   opened, the button's states and the estimate's text.
2. REG-6: the list with names in the current coordinate format, progress, statuses, delete with
   its dialog. REG-7 and KEEP-4: browsed tiles per kind with sizes in MiB, the limit's choice,
   clearing.

## Rules and cases

Rules: REG-2 (4 scenarios), REG-3 (8 scenarios), REG-6 (12 scenarios), REG-7 (10 scenarios),
KEEP-4 (4 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of REG-2, REG-3, REG-6, REG-7, KEEP-4:
  passed and failed on the model, each failure with its reason (the spec, a later package, the
  simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

Downloading (31).
