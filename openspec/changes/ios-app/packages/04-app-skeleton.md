# Package 04: app-skeleton

Wave 2. Read `00-common.md` first; then design D3, D4 (all), D5.1, D5.5, D5.6; STEPS 10.2 and
10.3; the rules below, in full, with their scenarios.

## Goal

Every interface of D4 exists as a compiling stub, `AppGraph` builds all of them, every screen has
its element models with every test id of STEPS 10.2, and a generic view draws any element, so that
the skeleton can be launched, read and tapped on both devices.

## Files you own

- `ios/Sources/SunshineCore/**` but `Types.swift` (01) and `Terrarium.swift` (03), as stubs
- `ios/Sources/SunshineData/**`, `SunshineEngine/**`, `SunshineState/**`,
  `SunshinePresentation/**`, `SunshineApp/**` (every file that a later brief names, as a stub with
  its final names and signatures)
- `ios/Apple/Sources/SunshineUI/RootView.swift`, `Skeleton/ElementView.swift`, and every view file
  that a later brief names, as a stub that shows its model through `ElementView`
- `ios/Tests/SunshinePresentationTests/TestIDsTests.swift`,
  `ios/Tests/SunshineAppTests/AppGraphTests.swift`

## What to build

1. D4.1 to D4.4 as stubs: the signatures exactly as written, bodies that return `unknown`, empty
   or `nil` (never `fatalError`). The list of files is the union of "Files you own" of packages 14
   to 33 under these folders: read their briefs and create each file.
2. D4.5 in full: `Element` and its subclasses, `TestIDs.swift` with every id of STEPS 10.2 (a test
   compares the list with `vocabulary.mjs --json`), one model class per screen and dialog holding
   its elements with their roles and fixed texts, inert otherwise. `Chrome/Layout.swift` with the
   signature of the layout function and a body that stacks.
3. `AppGraph` (D4.6): builds every service in a fixed order from `Platform`, `start`,
   `enteredBackground`, `enteredForeground`, `shutDown` that really ends everything it started. A
   test builds and shuts down 100 graphs on `FakePlatform` and finds no thread, timer or file
   left.
4. `SunshineUI`: `RootView` over `ScreenModel`; `ElementView` draws any `Element` by its role with
   the accessibility identifier, label, value and traits of D4.7. Use only the SwiftUI subset of
   `00-common.md`.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs build`, `unit --module SunshinePresentation,SunshineApp`.
- After merging package 02 locally (or at the gate): `run.mjs scenarios --name "<one scenario of
  VIEW-1>"` launches the skeleton on the model and fails at a check step, not at the launch.
- `run.mjs style`: the boundary check passes over every stub.

## What only macOS CI shows

That `SunshineUI` compiles and that the skeleton shows on the simulator: `ios-build` and the gate
of this wave. Expect a compile round: keep the views to the subset.

## Out of scope

Any behaviour. `Look/` (18). The Apple package's manifest, the app target and the real platform
(05, 19).
