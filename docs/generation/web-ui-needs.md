# Web UI: needs from other parts, and possible conflicts

Written by the UI implementer (steps 5 and 7). Each entry says what is needed, from whom, and what
the UI does meanwhile.

## Needs

- Overlay implementer (step 6): replace the stub in `web/src/ui/overlay-factory.ts` with a factory
  of `OverlayController` (`web/src/ui/overlay-contract.ts`). The map screen draws the toggle, the
  status card (notice and legend), the strip (night applied on top) and the progress from what the
  controller returns; the controller draws the overlay into the MapLibre map (`host.map`), below
  everything the map screen draws over the map. Elevation tiles it reads go to
  `host.recordReads(reads)` (the tests count them, SEAMS.md `elevationTileReads`).
- Calculations implementer: none blocking. The UI uses `engine/elevation.ts` (`Elevation`,
  `client`), `engine/horizon-service.ts` (`HorizonService.compute/recent`), `engine/altitude.ts`.
  The Photon answer parsing and saved-place matching live in `web/src/app/places.ts` (the
  implementation overview lists them under core; moving them is a later refactor).
- `expand_more` / `expand_less` (UI-37): @material-symbols/svg-500 ships these glyphs as
  `keyboard_arrow_down` / `keyboard_arrow_up` (the same glyphs in Material Symbols); the icons
  carry `data-icon="expand_more"` / `"expand_less"`.

- Calculations implementer: the tile worker (engine/tile-worker.ts, platform/mapterhorn.ts) runs the
  request limits, the NET-11 pauses and the NET-6 time limits on the worker's own clock and timers,
  which SEAMS.md 2 forbids (the page clock is the simulated one), and the page cannot tell waiting
  for a server from computing (SEAMS.md `activity()`). Temporary adapter in the UI's folder:
  `web/src/app/elevation-adapter.ts` + `web/src/app/tile-worker-adapter.ts` make the requests on the
  main thread (MapterhornSource with the page clock, raw bytes) and decode in the worker, and count
  the requests in progress. Needed in engine/: the same, or `Elevation.inFlight` and page-clock
  timing in the worker; then map-screen.ts can use `engine/elevation.ts` again.

## Possible conflicts

- TIME-12 / UI-46, scenarios "The selected time is the time under the needle", "The tape's name,
  value and actions", "Earlier and Later move by one step": `the accessible value of "time-tape"
  is "12:00"`. The tape is a `role="slider"` with `aria-valuetext="12:00"` (SEAMS.md: "The tape's
  value is its aria-valuetext"), but Chromium's accessibility tree (CDP
  `Accessibility.getPartialAXTree`) reports a slider's `value` as the number `aria-valuenow`
  (50 when absent), never the value text; checked with a bare page (role slider and
  input type=range alike). Expected "12:00", actual a number. The step would need to read the
  `valuetext` property (or `aria-valuetext`).

## From the overlay

Written by the overlay implementer (step 6). The overlay is `web/src/ui/overlay/overlay-controller.ts`
(`SunShadeOverlay`, factory `sunShadeOverlayFactory`); the switch in `web/src/ui/overlay-factory.ts`
from the stub to it was made by the overlay implementer (one line, nothing else in the UI changed).
What the map screen must call or provide:

1. `overlay.setActive(app.overlay === 'sun-shade')` whenever the toggle's selection changes (and once at
   start with `false`). Without it the overlay never starts: the controller cannot read the toggle.
2. `overlay.timeChanged()` after every change of the selected time or date (also the rounding of
   TIME-13). The controller also re-reads `host.selectedTime()` and `host.resolution()` in
   `notice()`, `stripStates()` and `progress()`, so a missed call only delays it to the next render.
3. `overlay.cameraRested()` after the 300 ms rest — done; `cameraMoving()` at the first move — done.
   A change of the map's size (UI-6) is followed by the controller itself (MapLibre's `resize`
   event, a rest 300 ms later on the page clock), as the map screen does not report it.
4. Host member `agreementCheckOn(): boolean` — the `Agreement check` debug switch
   (`app.s.debugAgreement`). The controller calls it as an optional member
   (`host.agreementCheckOn?.()`); add it to `OverlayHost` and the host object. Without it the
   agreement check (DEBUG-7) never runs. Also call `overlay.agreementSwitched(on)` (a method of
   `SunShadeOverlay`; add `agreementSwitched?(on: boolean): void` to the contract) whenever that
   switch changes, also while the Settings page is shown: switching it off must cancel a running
   check at once (`Agreement –`), even when it is switched on again before the map screen returns.
5. Test hook `timed(name)` (SEAMS.md 3): for these names call `screen.overlay.timed(name)` (a method
   of `SunShadeOverlay`, not of the contract; cast or add `timed?(name): Promise<number>` to the
   contract): `the Sun & shade overlay of the selected time`, `drawing a Sun & shade step from one
   grid`, `drawing a Sun & shade step combined from two grids`, `finding the day to show among 50
   kept days`, `a fresh Sun & shade day of the same visible area after the pan`, `the Sun & shade
   day of the visible area after a pan by half a screen, reusing the complete day of the area before
   the pan`. Each resolves to a real-time duration measured in a worker.
6. The debug values the overlay records itself (via `host.debug.set`): `grid`, `day`, `gridTiles`,
   `memory` (after each grid), `dayState`, `area`, `reusedPercent`, `shown`, `cache`, `agreement`.
7. Drawing: a MapLibre canvas source `sun-shade` and raster layer `sun-shade`, inserted directly
   above the `otm` layer (below any later map layer); an element `[data-testid=overlay-layer]` inside
   `map.getCanvasContainer()` (absolute, inset 0, `pointer-events: none`, no paint) is displayed
   exactly while an overlay is drawn. `window.__sunshineTestMark?.('overlay-drawn')` is called on
   each drawing of the own day's step of the selected time.
8. Possible conflict seen in the scenarios: `The cells cover the visible area up to its top corner and
   its side` and `At map zoom 11 the whole visible area is drawn …` check the overlay at 196 pt right
   and 300 pt up from the crosshair; there the expanded attribution card (shown at launch, still
   expanded on the simulated clock) covers the map, so the pixel reads white although the overlay is
   drawn there. Either the card's place or its collapse is for the map screen to check.
9. Possible conflict with `app/elevation-adapter.ts` (Mapterhorn requests on the page clock): WEB-22
   allows 150 started requests per 10 s; `the app settles` and `the Sun & shade day is complete`
   advance the simulated clock only by less than 1 s, so once 150 requests are started the rest wait
   for ever. On the default world (flat 500 m tiles everywhere) the crosshair's horizon alone takes
   115 tiles and a sunlit `Sun & shade` day another 50–100 (zoom-10 tiles up to 150 km in every sun
   direction, SHADE-3), so the day never completes (seen: requests stop at exactly 150; the same day
   completes in 14–21 s with a running clock). Affected: every `the Sun & shade day is complete` on
   default terrain at Interlaken (debug-info, time-selection `A complete Sun & shade day reads 100 %`,
   user-interface resize after the horizon's 115 tiles). For the test author and the UI implementer.

- WEB-22, "A search request held by the 1-second limit is sent 1 s after the previous one" and "A
  waiting search request whose text changed is dropped unsent": the steps measure 0.697 s / 0.747 s
  between the two Photon requests. On the page clock the app starts them exactly 1.000 s apart
  (checked with Playwright's clock and route: `eig` at 0.332 s, `eige` at 1.332 s). Reading: the
  first request reaches the simulated server late (connection set-up in real time while the clock
  moves), so its recorded send time is late. For the test author.
- SET-7, "On the website without a wake lock the entry is not shown": the sim script defines the
  fake `navigator.wakeLock` when `simInit` runs, before the state script that sets
  `wakeLockMissing` (both `addInitScript`, simInit first), so the page sees a wake lock. The app
  hides the entry when `'wakeLock' in navigator` is false. For the test author.
- SET-4, "A tap on the row toggles a debug switch": `the user taps "debug-switch-day-state" at -150
  pt right of its centre` does not scroll; with UI-27's spacing (24 pt above each heading, 8 pt
  between items, 48 pt entries, the wrapped `Reuse searches for` note) the `Day state` row lies at
  y 874–922 in the 400 × 850 window, below the window, so the click misses it.
- NET-6 / ELEV-7, "While its tile is loading the altitude reads Altitude …": the server answers
  after 60 s and the scenario expects `Altitude 500 m` after 61 s. NET-6 makes an elevation request
  fail after 20 s without data (and `platform/http.ts` already after 10 s without response
  headers, which a browser cannot tell from "no connection"); a failed tile is unavailable and is
  not asked again for the same location (NET-10, ELEV-11), so the app shows `Altitude unknown`.
  Reading: NET-6 decides; the scenario's 60 s delay is longer than the time limit. Also for the
  calculations implementer: `ELEVATION_TIMEOUTS.connectMs` (10 s until headers) fails NET-6's
  example "accepts the connection and sends nothing → failed after 20 s".
- UI-6 / MAP-14, "A rotation keeps the map screen's state": after selecting `Sun & shade` the
  scenario expects `first-run-hint` shown. MAP-14: "While `Sun & shade` is selected, the hint MUST
  be hidden". The app hides it.
- UI-11, "The position dot is drawn over the overlay and the sun line": expects the dot's Here
  colour where the sun line crosses it. UI-11's order from bottom to top is tiles, overlay,
  position dot, sun line, crosshair, so the sun line is drawn over the dot. The app follows UI-11.
- UI-16 / UI-17, "800 × 360 pt (wide), case (b) …": at the first launch the first-run hint (minimum
  42 pt) does not fit in the 38 pt above the panel; UI-17's order lets the panel take only the room
  left before the top card goes, so the hint is shown at 42 pt and the panel starts at y 114 (it
  scrolls by 4 pt). The scenario expects the panel at y 110 (the hint not shown, as if the top card
  were dropped first). The app follows UI-17's order.
- UI-16, "800 × 360 pt, Sun & shade, the status card without a notice at y 64–98": selecting
  `Sun & shade` rounds 01:03 to the step 01:05 (TIME-13); the sun line points to the sun's azimuth
  at 01:05 (22.4°), the scenario expects 21.3°.
- LOC-3/7/10/11/12/14/15 (6 scenarios, e.g. "A position without a reported accuracy has no
  circle", "The next fresh position turns the dot red at the new position"): the app starts at the
  Alps overview (46.8182° N, 8.2275° E, zoom 10, DOM-4); the reported positions near Interlaken
  (7.86°–7.88° E) lie about 500 pt west of the crosshair, outside the 400 pt window, so
  `"position-dot" is shown` fails although the dot is drawn at the right place. Expected: shown;
  actual: off-screen.
- NET-11 (3 scenarios "A 429 without Retry-After pauses the server for 5 s", "A 503 with
  Retry-After … pauses the server"): an elevation request is seen at 3.6 s during the pause. The
  requests go through `MapterhornSource` (platform/mapterhorn.ts) on the page clock (adapter), whose
  limiter pauses on 429/503 with Retry-After; a probe with Playwright's clock and route sent no
  request during the pause. Possibly the simulated server's error answers lack
  `Access-Control-Allow-Origin`, so `fetch` fails as a network error and the status is never seen.
  For the test author / calculations implementer.
- NET-10 "A failed elevation tile is requested again only after a move or the network's return":
  the steps count 9 requests after 60 s; the same arrangement in a probe (route answering 503,
  Playwright clock moved 60 s) sends 1. Not explained yet.
- UI-16 / UI-12, "360 × 800 pt, case (b), details expanded …": the pixel at (180, 420), 4 pt above
  the panel's top (y 424), is expected as Sun #FFC400 within 8; it reads #F0B802 because the docked
  panel's shadow (UI-12: #2914202B, 2 pt up, blur 12 pt) falls on the sun line there.
- Chromium draws a 1.5 pt `border` as 1 CSS px; outlines of 1.5 pt (UI-38) are drawn as inset box
  shadows instead (exact 1.5 pt).
- SHADE-8 / SHADE-11, "The overlay moves with the map during a drag" and "During a pan the previous
  overlay moves with the map and new parts stay untinted": right after a 100 pt drag (finger still
  down, no settle) the pixel at (50, 300) in the newly uncovered strip is expected white (a map
  tile); the map tiles of the newly visible area have not been requested and drawn yet, so it is
  Fog, as MAP-11 / UI-34 / UI-40 want for tiles not yet loaded ("Fog where a tile is not yet
  loaded"). Loading tiles beyond the view in advance would contradict NET-4.
- SHADE-1 / SHADE-7, the point 196 pt right and 300 pt up of the crosshair (x 396, y 125 at
  400 × 850): no floating element of the map screen lies there (the column ends at x 392, the
  status card at x ≈ 192); the white pixel there is not a card. For the overlay implementer.
