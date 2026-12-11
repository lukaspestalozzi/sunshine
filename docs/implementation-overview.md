# Implementation overview

Each implementation of Sunshine has a heading here, with its parts, how data flows through them
and where each part is in the repository (PROJ-12). Each heading also lists the details that the
spec leaves to the agent and that a user could notice (PROJ-14). These details bind the
generations of the other platforms, unless the spec says otherwise (PROJ-7).

## Web

The website is a static site in `web/`, written in TypeScript with Preact. It has no server of its
own, and all its computations run in the browser. It gets data from three servers only:
OpenTopoMap for the map tiles, Mapterhorn for the elevation tiles and Photon for the place search.
[`web-architecture.md`](web-architecture.md) gives the design and the reason for each decision.
[`web-guide.md`](web-guide.md) says how to build, open and test the website.

### Parts

| Part | Path | What it does |
| --- | --- | --- |
| Core | `web/src/core/` | The calculations, in pure TypeScript with no browser or Node dependency: `geo/` (distances, Web Mercator, LV95, coordinate texts), `time/` (zones, days, steps), `sun/` (position, events), `elevation/` (Terrarium heights, the elevation service), `horizon/` (the horizon tracer), `sunshine/` (state and sun periods), `overlay/` (one `Sun & shade` step, days, pictures, the agreement check), `search/`, `settings/`, `location/`, `text/` (the texts that the interface shows). The case runner and the unit tests call it directly. |
| Engine | `web/src/engine/` | The terrain computations on top of the core (`engine.ts`: horizon, overlay step, agreement cells), the WebP decoder (`webp.ts`, libwebp in WASM), the job protocol between the main thread and a worker, and the timing of the timing tests. |
| Workers | `web/src/services/workers/` | Two engine workers with fixed roles. Worker F computes the crosshair's horizon. Worker B computes the `Sun & shade` steps: first the step of the selected time, then the agreement check, then the rest of the day. A worker only computes. It gets its elevation tiles from the main thread (tile RPC) and keeps its own cache of decoded tiles (F 64 tiles, B 96). |
| Ports | `web/src/ports/` | The interfaces for everything that touches time, the network, storage, location and the browser. `ports/browser/` holds the only code of the production build that calls `Date.now`, `setTimeout`, `fetch`, `navigator.*`, `localStorage` or `indexedDB`. |
| Services | `web/src/services/` | The services of the main thread, without UI: `net/` (every request, with the limits, pauses, timeouts and retries of each server), `tiles/` (the elevation tile files held in memory, the map tiles, the decoder), `overlay/` (the `Sun & shade` day manager), `search/` (saved places, one search session), `storage/` (the settings document), `debug/` (the values of the debug box). |
| App | `web/src/app/` | The state of a launch (Preact signals) and one controller per feature: camera and map, selected time, sun, the results at the crosshair (`point.ts`, `terrain.ts`), `Sun & shade` (`sun-shade.ts`), location, search, navigation between the screens, the attribution card, keep screen on, the agreement check. `start.tsx` builds a launch. |
| UI | `web/src/ui/` | The Preact components and the drawing: `shell/` (the map screen with its floating slots and their layout), `map/` (canvas renderer, gestures, overlay painter), `panel/` (sun panel), `time/` (date and time row, time tape), `overlay/` (toggle, status card), `search/`, `settings/` (Settings, Custom resolution, About), `location/`, `debug/`, `sun-line/`, `icons/`, `styles.css`. |
| Entry | `web/index.html`, `web/src/main.ts`, `web/public/robots.txt` | The page with its robots directive and its Content-Security-Policy. `main.ts` starts the app with the ports of the build. |
| Test seam | `web/src/e2e/test-api.ts`, `web/test/world/` | Only in the e2e build (`vite build --mode e2e`, into `web/dist-e2e/`). `test-api.ts` is the contract between the step definitions and the app. `test/world/` is the simulated world that replaces the browser ports: clock, servers, tiles, location, storage and device. The production build cannot contain it, and `web/scripts/check-build.ts` makes sure of that. |
| Tests | `web/test/` | `unit/` (Vitest unit and property tests), `cases/` (the case runner of TEST-4: `cases.run.ts`, `engine/`, `kinds/`), `bdd/` (the step definitions of `openspec/STEPS.md`, their support code and their self-tests), `acceptance/` (REF-60 in the app's headline, the B.9 smoke test), `support/` (the synthetic terrain of B.6, the WebP decoder for Node). |
| Build files | `web/package.json`, `web/vite.config.ts`, `web/playwright*.config.ts`, `web/vitest.*.config.ts`, `web/eslint.config.js`, `web/tsconfig.json` | The pinned tools, the two builds and the test runners. |

### Threads

| Thread | Runs |
| --- | --- |
| Main | The UI, the camera, every timer and every request, the elevation tile files, the altitude, the sun position and events, the sun periods and the strip from a horizon profile, the `Sun & shade` day manager with its kept days, the drawing of the overlay picture of the shown step, search and storage. |
| Worker F | The horizon of the crosshair. |
| Worker B | The `Sun & shade` steps, the pictures of the shown steps (made in the pauses of the running step, D77) and the agreement check. |

### How data flows

**Map.** A gesture (`ui/map/gestures.ts`, `ui/map/interaction.ts`) moves the camera
(`app/camera.ts`, `app/map.ts`). The renderer (`ui/map/renderer.ts`) draws each frame on a canvas.
It uses the map tiles that `services/tiles/map-tiles.ts` requests from `tile.opentopomap.org`
through the network service (`services/net/network.ts`). The camera is at rest when no gesture,
fling or animation moves it and no wheel event came in the last 150 ms (DOM-12).

**From a camera at rest to the headline.**

1. The altitude at the crosshair follows every move. The main thread decodes the zoom-12 elevation
   tiles itself (`app/terrain.ts`). So the altitude shows in the same frame when its tiles are
   held.
2. When the camera comes to rest at a new place, `app/point.ts` asks for the horizon once. A move
   abandons a running horizon. The app keeps up to 16 complete profiles, so a return to a place
   needs no new computation.
3. `app/terrain.ts` sends a `horizon` job to worker F (`services/workers/host.ts`). The worker
   (`services/workers/engine.worker.ts`, `engine/engine.ts`, `core/horizon/`) traces the rays. For
   each batch of elevation tiles that its rays reach, it asks the main thread.
4. The main thread gets each tile file from `tiles.mapterhorn.com` through
   `services/tiles/dem-bytes.ts` and the network service. It holds the files of this page load in
   memory. The worker decodes them with libwebp (`engine/webp.ts`) into heights
   (`core/elevation/`).
5. The profile comes back to the main thread. From the profile alone, without a tile read,
   `core/sunshine/` gives the state at the selected time and the sun periods of the day. A new date
   recomputes them from the same profile.
6. `core/text/panel.ts` writes the headline, such as `Sunshine 10:09–14:51, 15:11–15:52`.
   `ui/panel/SunPanel.tsx` shows it with the state badge. With `Off` selected, or below map zoom
   11, the strip of the time tape (`ui/time/strip-paint.ts`) takes its colours from the same
   profile (TIME-15).

**From the selected time to the overlay.**

1. With `Sun & shade` selected and map zoom 11 or more, `app/sun-shade.ts` gives the day manager
   (`services/overlay/day-manager.ts`) the camera at rest, the map size, the selected time, the
   shade resolution and the network state.
2. The day manager picks the day of the visible area, date and resolution. It takes the day from
   the kept days or makes a new one. A new day reuses the layers of kept days that overlap
   (SHADE-14).
3. `services/overlay/worker-env.ts` sends each step as an `overlay-step` job to worker B
   (`engine/overlay-job.ts`, `core/overlay/step.ts`). The step of the selected time goes first.
   The elevation tiles reach the worker in the same way as for the horizon.
4. The worker sends the states of the cells back, packed in 2 bits per cell. The day manager keeps
   them. It keeps at least the 4 most recently used days.
5. `services/overlay/pictures.ts` asks worker B for the picture of the shown step
   (`core/overlay/image.ts`); the worker makes it in the pauses of the running step and sends it
   back as an `ImageBitmap` (D77). The overlay painter (`ui/map/overlay-painter.ts`) places the
   picture on the map at every frame, in the canvas `#overlay-layer`. The map applies the
   `Overlay opacity`.
6. Worker B then computes the rest of the day: the night steps first, then the steps nearest the
   selected time. At each step, the strip shows the state of the cell under the crosshair as soon
   as it is known (TIME-15). A camera move stops the jobs. The shown step stays and moves with the
   map until its replacement is ready.

**Search.** The search pill (`ui/search/SearchPill.tsx`) opens the Search page
(`ui/search/SearchPage.tsx`) with the area of the map at that moment. `app/search.ts` starts one
session (`services/search/search-session.ts`) each time the page opens. The session recognises
typed coordinates locally (`core/geo/coord-parse.ts`). It shows the matching saved places at once
(`services/search/saved-search.ts`, `core/search/saved-index.ts`). After a pause of 300 ms, with 3
characters or more and online, it reuses a saved answer or sends one request to
`photon.komoot.io` (`core/search/photon.ts`). `core/search/entries.ts` merges and orders the
results. The answers and the places go into IndexedDB (`ports/places-idb.ts`). When the user
chooses a result, the map jumps to it (`core/search/fit-zoom.ts`, `app.map.jumpTo`) before the map
screen comes back, without an animation.

**Location.** The location button (`ui/location/LocationButton.tsx`) calls `app/location.ts`. This
controller reads the browser's permission. While the map screen is visible and access is allowed,
it runs one `watchPosition` (`ports/browser/geolocation.ts`). Pure code holds the rules of the
button (`core/location/button.ts`), the rate of one position per second
(`core/location/throttle.ts`) and the age of a position (`core/location/freshness.ts`). The dot and
the accuracy circle (`ui/location/PositionMarks.tsx`) and the notices
(`ui/location/LocationNotice.tsx`) show the result. A centring tap moves the map with
`app.map.jumpTo`.

**Settings.** The Settings page (`ui/settings/`) writes each change into one JSON document in
`localStorage` (`services/storage/settings-store.ts`, `core/settings/`). The app reads this
document once, before the first map frame. When the browser refuses storage, the settings work in
memory for that page load.

**Debug box.** Each part records its own debug values in `services/debug/records.ts`, also while
the box is hidden. `ui/debug/DebugBox.tsx` shows the groups that are switched on, in the formats of
`core/text/debug.ts`.

### Details left to the agent that a user could notice (PROJ-14)

Each line is one decision of section 11 of [`web-architecture.md`](web-architecture.md), with its
id. That section gives the reasons and the tests.

Map

- **D6** A single tap or click centres the map on that point 250 ms later, if no second tap comes.
  A second tap within 250 ms and 30 pt zooms in one level about the tapped point.
- **D7** After a wheel zoom, the map is at rest 150 ms after the last wheel event. The horizon and
  the overlay start then.
- **D8** One notch of the mouse wheel zooms half a level, animated in at most 150 ms. The arrow
  keys pan by 25 % of the map, and `+` and `-` zoom one level. The keys act at once, without
  animation.
- **D24** A tap moves at most 6 pt. A fling needs 300 pt/s or more over the last 80 ms before the
  release, and it glides with a time constant of 250 ms. A gesture with two fingers never flings.
  Only the primary mouse button drags. The secondary button does nothing.
- **D23** The website stores the last view each time the map comes to rest after a move, when a
  page opens and when the tab is hidden. So a reload or a closed tab never loses it.
- **D16** The website requests a failed map tile again 1 s after the failure, while the tile stays
  in view. Each further failure in a row doubles the wait, up to 64 s.
- **D25** When a failed map tile comes back into view, or the network returns, the website
  requests it again at once. It does not request a tile again in the page load when the server
  does not publish it (404). A tile that failed stays Fog until it loads, without an enlarged
  parent tile in its place.
- **D26** The crosshair has a 3 pt Ink stroke on a 6 pt Paper edge (C.7 suggests 2 pt).
- **D27** A floating card that gives way keeps its first line of text. The panel keeps at least its
  first row plus 24 pt.
- **D18** The attribution card is expanded at every launch. It collapses after 5 s, at the first
  map gesture or tap, or at `Got it`, also while the first-run hint shows. With `Sun & shade`
  selected, the card shows if it is still expanded, and else the attribution button shows.
- **D69** The overlay toggle is one stop of the Tab key. The arrow keys move to the other segment
  and select it.
- **D44** As soon as the crosshair moves (a drag, fling, zoom or animation that moves the centre),
  the state badge and the headline show `…` and the sun line is dotted. A zoom about the crosshair
  keeps them. At rest at a place whose profile the app keeps, the values show again at once.
- **D71** When the first-run hint or the attribution card goes away while it has the keyboard
  focus (after `Got it`, or at the end of the card's 5 s), the focus goes to the attribution button.
  The 5 s run also while the focus or the mouse pointer is in the card.
- **D72** When the first-run hint or the attribution card is hidden for lack of room, the
  attribution button shows at once (UI-50, spec draft 0.11). The hidden card still collapses after
  its 5 s. When the window gives the card room again, the hint or the still expanded card shows in
  place of the button.

Time

- **D1** The time dialog has a 24-hour text field `HH:MM`. The browser's own time picker shows a
  12-hour clock in locales such as en-US, so the website does not use it.
- **D46** The date field accepts 1900-01-01 to 2199-12-31.
- **D42** The time tape (strip, ticks, hour labels) is drawn on one canvas. The hour labels grow
  with the browser's text size, but the 70 pt per hour stay the same.
- **D43** A touch on the tape that moves at most 10 pt within 500 ms is a tap. A release at
  300 pt/s or more starts a fling. The tape then travels v × 0.325 s and slows with a cubic
  ease-out over 150 ms to 1.2 s. It never turns back and stops on a step. A touch stops a fling.
- **D47** For screen readers, the control of the tape is a read-only field with the role `slider`
  and the value `HH:mm`.
- **D50** `Now` has 10 pt rounded corners, not a pill shape.
- **D12** A date that the time zone skips entirely (such as 2011-12-30 in Pacific/Apia) has no
  steps, and it can never become the selected date.
- **D58** While the map moves, the strip and its progress stay as they were at the last rest. A new
  date during the move shows night at once and every other step as not computed, with `0 %` while
  `Sun & shade` is the source.
- **D59** In the clock dialog, `OK` with the hour and minute the dialog opened with keeps the
  selected time, also when typed as `2:30` for `02:30`. A text that is no time shows the inline
  error `Enter a time from 00:00 to 23:59.` under the field.
- **D62** On the focused tape, Up and Page Up act as `Later`, Down and Page Down as `Earlier`, like
  Right and Left.

Sun panel

- **D13** The website finds sun events to the millisecond, also where the sun only grazes the
  threshold.
- **D19** The website checks the sunshine state every 20 s and refines each change to 0.5 s. It
  finds every sun period of 1 min or more, with its ends within 1 s. It can miss a shade or unknown
  gap shorter than 20 s.
- **D45** Each detail cell is one element for screen readers, named `<label> <value>`. The details
  toggle shows `Details` and is named `Show details` or `Hide details`.
- **D48** A badge without an outline paints its fill 1 pt beyond its box.
- **D32** Text sizes: headings 20 pt bold, body text 18 pt, secondary text 17 pt in Slate, all on
  lines of 24 pt. The values of the panel and the progress are 17 pt too.
- **D2** The fonts have no ′ and ″ (degrees, minutes, seconds). The browser's fallback font draws
  them.

`Sun & shade`

- **D55** Every `Sun & shade` job runs on worker B, the step of the selected time first. It never
  waits for the crosshair's horizon on worker F. So the night step of the selected time shows at
  once, also while terrain is still loading.
- **D57** The legend's swatches have square corners, not 4 pt rounded ones.
- **D51** Once the step of the selected time shows, the rest of the day follows in this order. The
  night steps come first, nearest the selected time first. Then the other steps follow, nearest
  the selected time first. Of two steps that are equally near, the later one comes first.
- **D52** After a pan, the new day reuses every kept day of the same date, zone, cell and step
  whose area overlaps and whose map zoom is the same or higher. While online, it reuses no day with
  unknown cells. It computes only the cells outside the reused areas.

Location

- **D10** A position is fresh for 30 s from its arrival. Time while the tab is hidden does not
  count, but time on a page over the map does.
- **D34** The website takes at most one position per second. A position that comes sooner waits.
  Of the positions that wait, only the latest is taken, 1 s after the last one taken.
- **D35** Location is switched off when the browser reports the position as unavailable. A tap
  shows the switched-off notice when the browser says so within 500 ms. After such an answer, the
  next tap asks the browser again and waits up to 500 ms.
- **D36** A location notice stays 10 s, unless another notice replaces it.
- **D37** The position dot is 20 pt: a disc of 14 pt in a 3 pt Paper ring. The accuracy circle is
  filled at 12 % and has a 1 pt outline at 40 %. It is an SVG circle that the map clips.
- **D38** The website asks the browser for its last known position each time the map shows with
  access granted. It draws that position as old and never puts it in place of a newer position.
- **D39** When the browser reports a change of the permission, the change applies at once.
  Withdrawn access removes the dot and leaves the button idle, without a notice. A grant starts the
  updates.
- **D40** In a browser without the Permissions API, nothing starts at launch. The first tap asks.
- **D41** The start view follows the value of `Start at` read at launch. If the user chooses
  `My location` later, the map does not move in that launch. A centring tap counts as a move by
  the user.
- **D30** On the Settings page, the note under `My location` shows while the browser's permission
  is `prompt` or `denied`. When the browser cannot tell, no note shows. Choosing `My location` asks
  the browser once for a position, only while the permission is `prompt` or unknown. This does not
  move the map.

Search

- **D15** The website recognises coordinates only in the spellings of SRCH-22: no leading or
  trailing decimal point, no `−` (U+2212), no `″` written as two apostrophes.
- **D28** Search results within 250 m of each other merge into one. The website does not save the
  results that the list leaves out.
- **D14** A point converted from WGS84 to LV95 and back can move by up to 4.4 m at the north-west
  corner of the LV95 area, and by less than 1 m near Interlaken. An entry of typed LV95 coordinates
  shows the typed values.

Settings and pages

- **D65** When the browser does not open the storage of saved places within 3 s, the search shows
  no saved places, and `Clear saved places` shows `Saved places could not be cleared. Try again.`,
  as the places may still be there. When the browser refuses the storage, `Clear saved places`
  shows `Saved places cleared`.
- **D31** In a choice dialog, a tap applies at once. With the keyboard, the arrow keys move the
  mark, and Enter or Space applies.
- **D33** The switches on the Settings page have a touch box of 56 × 48 pt. When a control at the
  edge of a scrolling page gets the focus, the page scrolls it into view with 24 pt to spare, so
  that its focus ring shows.
- **D60** The browser's forward button opens no page again. After a reload on a page, the browser's
  back button on the map screen leaves the website at once, without stopping at entries of the
  earlier page load.
- **D61** A page that opens takes the keyboard focus on its title. The Search page focuses its
  field. When a page closes, the focus goes back to the control that opened it.
- **D63** The About section's version line is `Sunshine <version>+<commit>`, such as
  `Sunshine 0.2.0+83d240b`: the version of the website and the commit it was built from.

Debug box

- **D29** Durations under 10 ms have one decimal (rounded down). Durations under 1 s are in whole ms
  (rounded down). From 1 s, they are in seconds with one decimal (rounded half up). Memory is in
  whole MiB. The cache line is `Cache <n> day(s)[, <m> MiB]`.
- **D49** `Horizon` is the real time of the job in the worker. `tiles` is the time during which any
  of its tile loads ran. A tile counts as `memory` when it was held before the horizon began, and
  as `network` when a request brought it meanwhile. It counts as `unavailable` for a 404, a failure
  or a tile that is not requested again. `Memory` adds up the held files, the decoded tiles of the
  altitude and the decoded tiles of both workers.
- **D53** `Grid` is the work of the step in the worker, without the waits for tiles. `image` is the
  time to make its picture. `Day` is the real time during which some step of the day was computed,
  without the stops. `Reused` is the mean share of reused area over the ready steps of the day.
- **D54** The agreement check compares 64 cells drawn at random, and the instant of the step fixes
  the draw. It skips cells without a ground height. When a check was abandoned, or the switch was
  turned off and on, the step gets a new check when it shows again.
- **D22** The crosshair's horizon stops a ray early where the rest of the ray cannot change whether
  the sun is visible. The sunshine stays the same, but `Horizon tiles` counts fewer tiles (11 to 45
  at the Alpine test places).

Network and storage

- **D5** The website keeps the elevation tile files of a page load in memory only. It stores no
  tiles. After a reload it requests them again, and the browser's HTTP cache may answer.
- **D4** The website decodes the elevation tiles with WebAssembly, not with a canvas, which some
  browsers' fingerprinting protection alters. Where a browser turns WebAssembly off, as Safari does
  in iOS Lockdown Mode, every elevation result is unknown.
- **D73** The notice `Loading slowed to spare the free map servers.` shows only while the start
  windows of WEB-22 hold requests back. The limit of NET-5 on requests in progress and a server's
  pause never show it.

Names for screen readers

- **D74** The date dialog is named `Choose the date` and its field `Date`. The clock dialog is named
  `Choose the time` and its field `Time, 24-hour clock, HH:MM`.
- **D75** The search results list is named `Results`, the first-run hint `First-run hint`, and the
  map `Map`.
- **D76** The number of search results is announced as `1 result` or `<n> results` when it changes.

These are readings of a contradiction and of a conflict until the product owner decides them
(PROJ-6, PROJ-2). They are not delegated details.

- **C2** When the information panel is lower than its date and time row (for example at 400 %
  zoom in a low window), the whole panel scrolls, the date and time row included. Whenever the row
  fits, it stays at the top of the panel.
- **C1** When two positions come within one second, the website draws the second one 1 s later
  (LOC-15). Two scenarios expect it at once, and they fail.

A user cannot see D3, D9, D11, D17, D20, D21, D56, D64, D66, D67, D68, D70, D77 and G3, so they are not
listed.

## Android

Comes with the Android generation (spec 9.1).

## iOS

Comes with the iOS generation (spec 9.1).
