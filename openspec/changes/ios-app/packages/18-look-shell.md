# Package 18: look-shell

Wave 3. Read `00-common.md` first; then design D1 (fonts, icons), D4.4 (router), D4.5, D4.7, D8
(I2, I16); the SwiftUI subset of `00-common.md`; the rules below, in full, with their scenarios.

## Goal

The look exists as tokens and primitives that draw one element each, with the fonts and symbols
bundled; pages, sheets and back work on the app's clock.

## Files you own

- `ios/Apple/Sources/SunshineUI/Look/**`, `RootView.swift`
- `ios/Sources/SunshineState/Router.swift`, `Saved.swift`;
  `ios/Sources/SunshinePresentation/Look/**` (tokens as values: colours, sizes, spacing, motion
  durations)
- `ios/App/Resources/Fonts/**`, `ios/App/Assets.xcassets/**`, `ios/licences/` (the fonts' and
  symbols' texts and manifest rows)
- `ios/Tests/SunshineStateTests/RouterTests.swift`,
  `ios/Tests/SunshinePresentationTests/LookTests.swift`

## What to build

1. LOOK-1 to LOOK-3 as tokens in portable code (a test checks every colour's contrast of LOOK-5 on
   Linux) and as SwiftUI values; the fonts registered, the symbols as template images, the
   hatching as one drawing function.
2. The primitives of D4.7, each with identifier, label, value, traits, at least 48 × 48 pt to
   touch, and Dynamic Type through scaled metrics. `Motion` (LOOK-4) on `Clock.animate`, off under
   reduce motion.
3. `Router` and `SavedState` (VIEW-1 to VIEW-3): pages, dialogs, back, what a return keeps.
   `PageHost` with the edge swipe from `TouchSample`s; `SheetHost` (I2).

## Rules and cases

Rules: LOOK-1 (12 scenarios), LOOK-2 (4 scenarios), LOOK-3 (4 scenarios), LOOK-4 (6 scenarios),
LOOK-5 (18 scenarios), LOOK-6 (6 scenarios), VIEW-1 (9 scenarios), VIEW-2 (8 scenarios), VIEW-3 (6
scenarios), PRIN-3 (2 scenarios), PRIN-6 (3 scenarios), PRIN-7 (3 scenarios), PRIVACY-1 (1
scenarios).

## Checks on Linux (beside the common ones)

- `run.mjs unit --module SunshineState --filter Router`, `--module SunshinePresentation --filter
  Look`.
- `node ios/scripts/notices.mjs --check`; the fonts' SHA-256 match the manifest.
- On the model: `run.mjs scenarios --rule VIEW-2`: counts and reasons.

## What only macOS CI shows

That `Look/` compiles and looks right: `ios-build` and the gallery. Fonts' registration and symbol
rendering show only there.

## Out of scope

Any page's content. The map and the tape.
