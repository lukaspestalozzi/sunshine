# Package 33: adaptive-restoration

Wave 5. Read `00-common.md` first; then design D5.6, D6.6 (44, 45, 46, 251, 54 to 60), D8 (I8,
I12, I13); S4 and S5 in `docs/generation/ios-spikes.md`; the rules below, in full, with their
scenarios.

## Goal

Nothing is lost on rotation, resizing, text size changes, the background and a return after the
system ended the app; iPad windows and the largest text sizes lay out right.

## Files you own

- `ios/Sources/SunshineApp/Restoration.swift`, `ios/Sources/SunshineState/Saved.swift`
- `ios/Apple/Sources/SunshineUI/Look/WindowReader.swift`, `Look/DynamicType.swift`
- `ios/Tests/SunshineAppTests/RestorationTests.swift`

## What to build

1. VIEW-4: `SavedState` complete for every page and dialog (typed text, scroll positions, the open
   picker's value); a round trip test per page. What a return restores and what a fresh start
   resets (STATE-3 stays package 24's).
2. Window changes: the layout's inputs from the real window and insets, iPad's windowed sizes,
   rotation; Dynamic Type up to the largest accessibility size without clipping or overlap.

## Rules and cases

Rules: VIEW-4 (10 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of VIEW-4: passed and failed on the
  model, each failure with its reason (the spec, a later package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

The scene delegate (19).
