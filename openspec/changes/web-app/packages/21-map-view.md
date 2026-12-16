# Package 21: the map

Wave 4. Read `00-common.md` first; design D1 ("Why no map library"), D4.7 (`MapTileLoader`),
D4.10 (`camera.ts`), D4.11, D5.1 (`Clock.animate`, frames), D8 decisions 6, 7, 10, D9 gaps 3
and 4; SPEC EARTH-1 to EARTH-4, VIEW-6 to VIEW-9, STATE-3, STATE-4, LOOK-4, SITE-4, BUDGET-3,
in full; `openspec/STEPS.md` 5.3, 6.7; the findings about VIEW, EARTH and SITE-4.

## Goal

The map shows raster tiles under a camera that gestures, the mouse and the keyboard move; the
camera rests, starts where VIEW-9 says and is kept as the last view.

## Files you own

- `web/src/state/camera.ts` and its tests
- `web/src/ui/map/MapView.tsx`, `tiles-canvas.ts`, `gestures.ts`, `keys.ts`, `Crosshair.tsx`
  and the tests of their pure parts

## What to build

1. **Camera** (D4.10): centre and zoom within the limits of EARTH-2 and EARTH-4, fractional
   zoom, moves about a screen point, motions on `clock.animate` with the durations of D8,
   flings, the rest of VIEW-8 by a timer (200 ms after the last move), the start view of
   VIEW-9 from the settings (`My location` is completed by package 28: start as the rule says
   while no position is known), the last view kept at rest.
2. **Renderer**: one `<canvas>` in `#map`, Canvas 2D, Fog below, tiles of the zoom the rule
   names for the camera's zoom, each drawn at its box, a blank tile as Fog, no tile of another
   zoom in its place; drawn on `frames.request` only when something changed; `want` the
   visible tiles; a `FrameRecord` per frame through `ctx.stats.recordFrame` (D4.8), with the
   overlay's colours when the seed asks for them.
3. **Gestures** from pointer events, all timing on `clock`: one finger pans, two fingers zoom
   about their middle and never rotate or tilt, a double tap zooms about its point, a tap
   centres (after the window of D8 decision 7), flings; with a mouse, drag, wheel (one notch at
   most one level, about the pointer), double click, click.
4. **Keys** on the focused map (SITE-4, D8 decision 10): arrows pan a quarter of the view,
   `+` and `-` zoom; the map's role, name and description.
5. `MapView` renders, above the tiles, `OverlayLayer`, `SunLine`, `PositionDot` (other
   packages' files) and `Crosshair`.

## Rules

EARTH-2, EARTH-4, VIEW-6 to VIEW-9, STATE-4 (the last view), LOOK-4, SITE-4 (map), BUDGET-3.

## Checks (beside the common ones)

- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: VIEW-6, VIEW-7, VIEW-8, VIEW-9, EARTH-2, EARTH-4, and the map's part
  of SITE-4 and NETW-4 to NETW-8 (map tiles).

## Out of scope

The floating elements and the pill's text (25); overlay, sun line, dot (26 to 28).
