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

- Own one-finger pan and two-finger pinch (synchronous jumpTo; MapLibre's drag/touch handlers
  off: they depend on frames and leave click-suppression timers that the paused clock never runs).
- Test hooks in `web/src/ui/test-hooks.ts` (SEAMS.md 3), incl. `timed` for the CI timings.
- Elevation requests on the page clock: temporary adapter `web/src/app/elevation-adapter.ts`.
- Dialog history entries (back closes a dialog), Settings scroll kept across Custom resolution.

## In progress

- Per-capability runs with the local config `web/playwright.ui.config.ts` (untracked; own build on
  port 4174): `npx playwright test -c playwright.ui.config.ts --project=scenarios
  .features-gen/<cap>.feature.spec.js --trace off --reporter=line`.

## Next

- user-interface geometry; my-location; place-search; debug-info (non-overlay); network.

## Pass counts of @web scenarios per capability (UI-side runs)

- map 62/63 (MAP-9 finger-down read; harness frame timing)
- time-selection 66/74 (3 accessible value: conflict noted; 3 hour labels fixed after; 2 overlay)
- settings + about + web 103/119 (overlay colours/Day lines: overlay; conflicts noted in
  web-ui-needs.md)
- point-sunshine + sun-position + elevation 193/196, then fixes (ELEV-8 fixed; ELEV-7 conflict)
