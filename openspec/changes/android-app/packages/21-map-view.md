# Package 21: the map

Wave 4. Read `00-common.md` first; design D1 (the map's row), D4.11, D8; the rules below, in
full, with their scenarios; the website's decisions of your area in
`docs/implementation-overview.md` (GEN-3).

## Goal

The map screen shows OpenTopoMap's tiles under a fixed crosshair, moves by gestures, and starts
where VIEW-9 says.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/ui/map/MapView.kt`, `MapGestures.kt`,
  `Crosshair.kt`, `TileLayer.kt`
- `android/applib/src/main/kotlin/sunshine/app/state/CameraState.kt`, `StartView.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. The renderer on a Compose `Canvas`: Fog, then the tiles of the zoom that fits (256 px tiles
   drawn at 512 pt scale as EARTH-4 says), parents or children while a tile loads, a failed tile
   as Fog (the website's decision), only tiles in view requested and those out of view cancelled
   (NETW-3); bitmaps bounded in memory (BUDGET-6); each frame reported to the hook with its
   camera and tiles.
2. Gestures: drag, fling with decay on the toolkit's clock, pinch about its focus, the app's own
   double tap (D8 10) and two-finger tap, the limits of EARTH-2 and EARTH-4; "at rest" 200 ms
   after the last move by a timer on `Clock` (VIEW-8).
3. The crosshair and the selected location (VIEW-7); the start view (VIEW-9) in the order the
   website decided; the camera saved for VIEW-4 and stored as the last view.
4. Accessibility of the map: its name and the actions the website's decision lists, as semantics
   actions (LOOK-5).

## Rules

VIEW-6 to VIEW-9, EARTH-2, EARTH-4, NETW-3, SRC-1, LOOK-5, BUDGET-3, BUDGET-6.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule VIEW-6`, `--rule VIEW-8`, `--rule VIEW-9`:
  passed and failed with reasons.
- Milliseconds of a frame with 12 tiles on the JVM.

## Out of scope

The floating elements (25). The overlay layer, sun line and dot (26 to 28): leave their slots in
the draw order of D4.11.
