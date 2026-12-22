# Package 21: engine

Wave 4. Read `00-common.md` first; then design D4.3, D5.1 (`Tasks`), D10; the rules below, in
full, with their scenarios.

## Goal

Compute jobs run on the two lanes with cancellation; the altitude of the crosshair, the statistics
and the works that need no sunshine exist.

## Files you own

- `ios/Sources/SunshineEngine/Compute.swift`, `PointAltitude.swift`, `Stats.swift`, `Works.swift`,
  `Overrides.swift`
- `ios/Tests/SunshineEngineTests/{Compute,PointAltitude,Works}Tests.swift`

## What to build

1. `Compute`: jobs with a need, a lane and a `CancelFlag`; selected work before background work;
   nothing runs for a need that is gone.
2. The altitude (INFO-1's value), tile counts by source for the debug box, `Works` for
   `sunPosition`, `altitude`, `horizon` with real milliseconds and tiles read cold (BUDGET-1,
   BUDGET-2, BUDGET-5); the other works call package 27's and 28's engines and return `notBuilt`
   until then.
3. `Overrides` read from `Platform.hook` only.

## Rules and cases

Rules: BUDGET-1 (3 scenarios), BUDGET-2 (1 scenarios), BUDGET-5 (10 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of BUDGET-1, BUDGET-2, BUDGET-5:
  passed and failed on the model, each failure with its reason (the spec, a later package, the
  simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

Timing verdicts (`ios-timing`).

## Out of scope

Horizon scheduling for the panel (27), the overlay (28).
