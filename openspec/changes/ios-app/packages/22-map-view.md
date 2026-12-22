# Package 22: map-view

Wave 4. Read `00-common.md` first; then design D1 (map), D4.4 (camera, gestures), D4.5
(`MapSceneModel`), D4.7, D5.5, D8 (I4), D10 (frames); the rules below, in full, with their
scenarios.

## Goal

The map shows OpenTopoMap tiles under the app's own camera and gestures, with the crosshair and
the start view.

## Files you own

- `ios/Sources/SunshineState/Camera.swift`, `StartView.swift`, `MapGestures.swift`,
  `TileLayout.swift`
- `ios/Sources/SunshinePresentation/Map/MapSceneModel.swift`, `CrosshairModel.swift`
- `ios/Apple/Sources/SunshineUI/Map/MapView.swift`, `MapRepresentable.swift`, `TileLayer.swift`,
  `CrosshairLayer.swift`
- `ios/Tests/SunshineStateTests/{Camera,MapGestures,TileLayout,StartView}Tests.swift`

## What to build

1. `CameraState`: limits (EARTH-2, EARTH-4), rest after the last movement (VIEW-8, overview
   decision 6), animated moves on `Clock.animate`, the view's size changes keeping the centre.
2. `MapGestures` from `TouchSample`s: slop, drag, fling with deceleration, pinch about its focus,
   tap to centre, double tap, two-finger tap; rotation and tilt change nothing (VIEW-6, VIEW-7).
3. `tileLayout` and `MapSceneModel`: tiles of the right zoom at the right size, stand-ins while
   loading, the crosshair at the centre of the whole view; `StartView` (VIEW-5, VIEW-9). The
   hook's `FrameReport` per drawn frame.
4. `MapView`: layers moved, never redrawn per frame (BUDGET-3); touches forwarded; accessibility
   of the map as one adjustable element with the custom actions the spec names.

## Rules and cases

Rules: VIEW-5 (3 scenarios), VIEW-6 (18 scenarios), VIEW-7 (8 scenarios), VIEW-8 (2 scenarios),
VIEW-9 (15 scenarios), EARTH-2 (4 scenarios), EARTH-4 (9 scenarios), BUDGET-3 (1 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of VIEW-5, VIEW-6, VIEW-7, VIEW-8,
  VIEW-9, EARTH-2, EARTH-4, BUDGET-3: passed and failed on the model, each failure with its reason
  (the spec, a later package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

That your views compile and draw their models: `ios-build`, then the simulator's run of your rules
at the gate (`sim scenarios --rule …` through `ios-targeted`). Pixels, real touches and real
layout show only there. Expect a compile round.

## Out of scope

Overlay, sun line, dot (27 to 29). Floating elements (26).
