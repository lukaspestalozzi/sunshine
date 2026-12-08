# Web UI progress (steps 5 web-map-and-time and 7 web-location-search-settings)

Owner: the UI implementer. Files: `web/index.html`, `web/src/main.ts`, `web/src/ui/**`,
`web/src/app/**`, `web/public/**`. Contract with the tests: `web/tests/support/SEAMS.md` (by the
test author) and the hooks `window.__sunshineTest` in `web/src/main.ts`.

## Done

- Skeleton: index.html (robots noindex), robots.txt, fonts (fontsource via Vite), icons (inlined
  Material Symbols SVGs), styles (tokens, roles).
- Map (MapLibre, 512-px zoom = DOM-5, 256-px OpenTopoMap raster via `sunshine-otm://` protocol and
  the map-tile limiter; no rotation/tilt, no attribution control, Fog background); taps, double
  taps, keyboard, screen-reader zoom buttons; inertia off for zero-speed lifts.
- Map screen layout (compact/wide, give-way stack, panel docking), crosshair, sun line (length
  per UI-16, style per SUN-9), position dot, pill, toggle, status card, notices, attribution card,
  first-run hint, debug box, location button, attribution button, transient notice.
- Panel: chips, Now, badge, headline wrapping, tape (canvas, strip, ticks, labels, needle,
  gestures, keys), footer, details.
- Calculations wired: sun per frame, altitude via tile client, horizon at rest via HorizonService,
  periods/strip from the profile; test horizon override.
- Pages: Settings, Custom resolution, Search (Photon service with limiter, saved places/answers in
  localStorage), dialogs (choice, date, clock), history entries, Escape.
- Settings storage (`sunshine.settings`, labels → option texts; last view in `sunshine.lastView`).

## In progress

- Running the scenarios as the step definitions land (bddgen works; harness had a recursion bug
  in tests/support/network.ts at the first run).

## Next

- Verify per capability; fix geometry details; wake lock; location flows; search flows.

## Pass counts of @web scenarios per capability

(not run yet)
