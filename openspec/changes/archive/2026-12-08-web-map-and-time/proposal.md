## Why

Step 5 of spec/SPEC.md 9.3 (`web-map-and-time`): the map screen around the calculations of step 4.

## What Changes

- `web/src/ui/map-view.ts`: MapLibre with the zoom of DOM-5, no rotation or tilt, OpenTopoMap
  tiles through a `sunshine-otm://` protocol and the map-tile limiter; own pan and pinch
  gestures, taps, double taps, keys.
- `web/src/ui/map-screen.ts`, `geometry.ts`: compact and wide layouts with their give-way rules,
  crosshair, sun line, pill and toggle, cards and notices, attribution, first-run hint, debug box.
- `web/src/ui/panel.ts`, `tape.ts`: the information panel, chips, Now, badge, headline, the
  canvas time tape with strip, ticks, needle, drag, fling, tap and keys.
- `web/src/app/app.ts`, `point.ts`: the app state and the values of the crosshair (sun every
  frame, altitude, horizon at rest, periods and strip).
- `web/src/main.ts`, `index.html`, `public/`: the page, fonts and icons served from the site.

Delivers (sections): 3.1–3.6 and 4 (DOM, MAP, TIME, SUN, ELEV-7–ELEV-8, HOR-10, PSUN-1, UI).

## Capabilities

### New Capabilities

None: step 2 (`add-specs`) wrote every requirement; this change sets `skip_specs: true`.

### Modified Capabilities

None.

## Non-goals

- The overlay (step 6); location, search and settings (step 7).

## Impact

`web/index.html`, `web/public/`, `web/src/main.ts`, `web/src/ui/`, `web/src/app/`.
