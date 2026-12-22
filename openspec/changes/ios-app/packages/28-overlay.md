# Package 28: overlay

Wave 5. Read `00-common.md` first; then design D4.3 (`OverlayEngine`), D10; the rules below, in
full, with their scenarios.

## Goal

`Sun & shade` draws the selected time at rest, computes the day in the background, keeps days and
follows the resolution.

## Files you own

- `ios/Sources/SunshineEngine/OverlayEngine.swift`
- `ios/Sources/SunshinePresentation/Chrome/OverlayToggleModel.swift`, `StatusCardModel.swift`,
  `Map/OverlayLayerModel.swift`
- `ios/Apple/Sources/SunshineUI/Chrome/OverlayToggle.swift`, `StatusCard.swift`,
  `Map/OverlayLayer.swift`
- `ios/Tests/SunshineEngineTests/OverlayEngineTests.swift`,
  `ios/Tests/SunshinePresentationTests/Overlay/**`

## What to build

1. OVL-1, OVL-2, OVL-5: the toggle, the zoom limit with its card, the image from cells with the
   palette's colours and hatching, nearest-neighbour, between tiles and dot.
2. OVL-6 to OVL-9: when a step computes, the day in the background lane, no step twice, kept days
   by area, date and resolution, reuse after a pan, the resolutions. The works `overlay`,
   `freshDay`, `dayAfterPan`, `freshDayAfterPan`. Strip states from computed steps where the spec
   says so.

## Rules and cases

Rules: OVL-1 (4 scenarios), OVL-2 (3 scenarios), OVL-5 (9 scenarios), OVL-6 (13 scenarios), OVL-7
(11 scenarios), OVL-8 (7 scenarios), OVL-9 (11 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of OVL-1, OVL-2, OVL-5, OVL-6, OVL-7,
  OVL-8, OVL-9: passed and failed on the model, each failure with its reason (the spec, a later
  package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

The agreement check (30).
