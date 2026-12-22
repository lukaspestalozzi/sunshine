# Package 30: debug-box

Wave 5. Read `00-common.md` first; then design D4.3 (agreement, stats); the rules below, in full,
with their scenarios.

## Goal

The four debug switches and the debug box work in every build.

## Files you own

- `ios/Sources/SunshineEngine/Agreement.swift`
- `ios/Sources/SunshinePresentation/Chrome/DebugBoxModel.swift`
- `ios/Apple/Sources/SunshineUI/Chrome/DebugBox.swift`
- `ios/Tests/SunshineEngineTests/AgreementTests.swift`,
  `ios/Tests/SunshinePresentationTests/DebugBoxTests.swift`

## What to build

1. CFG-4: each switch's lines in the Mono cut, durations by `Clock.stopwatch`, tile counts by
   source, the agreement check as background work that never delays selected work.

## Rules and cases

Rules: CFG-4 (13 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of CFG-4: passed and failed on the
  model, each failure with its reason (the spec, a later package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

The switches' rows in `Settings` (23).
