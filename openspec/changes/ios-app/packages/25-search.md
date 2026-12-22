# Package 25: search

Wave 4. Read `00-common.md` first; then design D4.2 (Photon, places), D4.4, D8 (I14); the rules
below, in full, with their scenarios.

## Goal

The search page finds places online, saved places offline, coordinates always, and records recent
entries.

## Files you own

- `ios/Sources/SunshineState/SearchState.swift`
- `ios/Sources/SunshinePresentation/Search/**`
- `ios/Apple/Sources/SunshineUI/Search/**`
- `ios/Tests/SunshineStateTests/SearchStateTests.swift`,
  `ios/Tests/SunshinePresentationTests/Search/**`

## What to build

1. FIND-1 to FIND-5: the page, typing with its pause on the app's clock, one request at a time,
   the notice line, results with their lines and distances, saving places and answers.
2. FIND-7, FIND-8: choosing an entry, the camera's move and zoom, recent entries; the pill on the
   map screen shows what the spec says.

## Rules and cases

Rules: FIND-1 (10 scenarios), FIND-2 (16 scenarios), FIND-3 (7 scenarios), FIND-4 (17 scenarios),
FIND-5 (16 scenarios), FIND-7 (12 scenarios), FIND-8 (12 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of FIND-1, FIND-2, FIND-3, FIND-4,
  FIND-5, FIND-7, FIND-8: passed and failed on the model, each failure with its reason (the spec,
  a later package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

Parsing and the Photon format (16).
