# Steps

The one fixed vocabulary of scenario steps of Sunshine (TEST-1). Every automated scenario in
`openspec/specs/*/spec.md` uses only the steps below, and the Android app, the iOS app and the
website each implement every step, hermetically (TEST-6). The first section repeats the form of
requirements, scenarios and steps; it is the normative copy of `docs/generation/scenario-form.md`.
The second section says what every step assumes. The sections whose headings start with `Steps`
hold the steps.

## The form of requirements, scenarios and steps

The feature generator, the rule check and the report check (TEST-1, TEST-2, TEST-7) read
`openspec/specs/*/spec.md` and `openspec/STEPS.md` by the form below. `openspec/STEPS.md` repeats
this form in its first section; that copy is the normative one once it exists.

### Specs

- One capability per folder: `openspec/specs/<capability>/spec.md`, in OpenSpec's format:
  `# <capability> Specification`, `## Purpose`, `## Requirements`.
- A requirement is a level-3 heading `### Requirement: <ID> <Title>`, where `<ID>` is a rule id
  of sections 1–8 or Appendix A of `spec/SPEC.md` (e.g. `HOR-6`) and `<Title>` is the rule's
  title, optionally followed by `: <part>` when a long rule is split into several requirements
  (e.g. `### Requirement: UI-14 Compact layout: top column`). Requirement names are unique.
- The requirement's text follows the heading: at most 500 characters, containing MUST or SHALL
  (OpenSpec's strict validation).
- A scenario is a level-4 heading `#### Scenario: <name>` under its requirement, followed only by
  bullet lines. Scenario names are unique within a capability.
- The first bullet is the platforms: `- **PLATFORMS** @android @ios @web` (one, two or all
  three tags, in this order).
- Then the steps, one per bullet: `- **GIVEN** <text>`, `- **WHEN** <text>`, `- **THEN** <text>`,
  `- **AND** <text>`, `- **BUT** <text>`. The first step is GIVEN, WHEN or THEN.
- Every step text of an automated scenario matches exactly one step of `openspec/STEPS.md`.
- A scenario whose name starts with `Manual check:` is a manual check (TEST-8). Its steps are
  free text for a person; they need not match `openspec/STEPS.md`. It is not generated into a
  feature file and is listed in `docs/manual-checks.md`.

### The vocabulary of steps

- Each step is a bullet line of the form ``- `<expression>` — <meaning>`` inside a section whose
  heading starts with `## Steps`. `<expression>` is a Cucumber Expression without the keyword,
  e.g. ``- `the device's time zone is {string}` — …``.
- Parameter types: `{string}` (text in double quotes), `{int}`, `{float}`, `{word}` (a run of
  non-space characters). No other parameter types, no optional text, no alternatives, so that
  every platform's step library can bind the expressions as written.
- The literal text of an expression avoids the characters `(`, `)`, `/`, `{`, `}` and `\`, which
  Cucumber Expressions treat as special; such characters belong inside `{string}` values.
- No two expressions can match the same step text.

An expression that itself contains a backtick (the case step of TEST-4) is written in a code span
of two backticks, ``- `` the case `{word}` `` — …``; the expression is the text between the two
double backticks, without the space that pads it on each side.

## What every step assumes

### The simulated world

Each scenario runs against a simulated world (TEST-6): no request reaches a live server, and the
network, the clock, the device's location and time zone, the window and the terrain are those the
scenario arranges. Unless a scenario arranges otherwise, every scenario starts with:

- the app freshly installed (no stored data; on the web, no data stored for the site) and not yet
  launched;
- the device online (DOM-29), its time zone `Europe/Zurich`, its language and region `en-US`, the
  24-hour clock, the light appearance, the default text size (UI-47), reduce motion off and no
  screen reader running;
- the current time `2025-12-21 12:00 UTC+1`;
- a window of 400 × 850 pt with no safe area insets, at a pixel density of 2 px per pt;
- location switched on on the device, location access not allowed, no position and no last known
  position;
- the map tile server `tile.opentopomap.org` answering every request with status 200, a plain
  white 256 × 256 px PNG tile and the header `Cache-Control: max-age=604800`;
- the elevation tile server `tiles.mapterhorn.com` answering every request with status 200 and a
  flat tile at 500.0 m (a 512 × 512 px lossless WebP without alpha whose every pixel is the
  Terrarium colour #81F400), with the header `Cache-Control: max-age=604800`;
- Photon (`photon.komoot.io`) answering every request with status 200, a GeoJSON
  FeatureCollection without features and the header `Cache-Control: max-age=3600`;
- 8 processor cores, and storage that is neither low nor full;
- a permission dialog (location, notifications) for which no answer is arranged with `the location
  dialog will be answered with …` or `the notification dialog will be answered with …` is answered
  `refused` (refused; the platform would show it again), so that no dialog stays open.

A step that arranges something replaces the default for what it names. Among the steps that
arrange the answers of the elevation tile server, a step about one tile wins over a step about
one zoom, which wins over a step about every tile; among steps of the same reach, the later one
wins. Once a scenario names a tile set of B.11 (`the elevation tiles of the set … are served`),
the elevation tile server answers only the tiles of the named sets, as `spec/testdata/` records
them (status 200 with the pinned file unchanged, or 404), and a request for any other elevation
tile fails the scenario (B.11).

The simulated servers answer behind the platform's own HTTP stack, so that its caches behave as
with real servers: on the web, behind the browser's HTTP cache (STORE-6, WEB-20), e.g. as local
servers that the browser reaches for the three host names; Playwright's route interception, which
disables the browser's HTTP cache, does not meet this where a scenario depends on that cache. The
website's own files are always served, also while a scenario has the device offline or the
servers fail (on a real device they would come from the browser's cache); only the requests to the
servers of NET-3 are affected by these arrangements.

### The clock

The simulated clock is the time the app reads as the current time and the base of its timers and
of the simulated servers' delays. It moves only through the steps that say so (`the clock advances
by …`, `the app settles`, `the Sun & shade day is complete` and the steps that wait `within` a
time or `after` a time). A timer or delayed answer due at or before the time the clock moves to
fires. The app's animations (UI-52, UI-37) also run on the simulated clock (on the web, e.g. by
`page.clock` for script-driven animations and the Chrome DevTools Protocol's `Animation` domain for
CSS animations; computations in web workers take the current time from the page, not from their
own clock). The app's own work runs in real time and does not move the clock. Times
of requests (`… s after …`, `from … s to … s`) are read on the simulated clock and counted from the
last `the recorded requests are cleared`, or from the scenario's start.

### Elements, positions and values

- An element is addressed by its test id of UI-49 in a `{string}`, e.g. `"sunshine-headline"`; a
  repeated element by its id with its 1-based position, e.g. `"search-result-1"`.
- Positions on the map are written `<latitude>, <longitude>` in signed decimal degrees, north and
  east positive (DOM-1). Places on the screen are in pt (DOM-31): x from the window's left edge, y
  from its top edge; "right" and "down" are positive, "left" and "up" negative values.
- Times in a `{string}` are wall-clock times of the device's time zone: `HH:mm`, or `HH:mm:ss`,
  optionally followed by a space and the UTC offset written as DOM-18 writes it (e.g.
  `02:30 UTC+2`), which names the instant when the clock shows that time at that offset. Dates are
  `YYYY-MM-DD`; a date and a time together are `YYYY-MM-DD HH:mm`, again with an optional offset.
- Elevation tiles are named by their key `z/x/y` (DOM-6), e.g. `"12/2137/1445"`.
- Colours are `#RRGGBB` (DOM-31).
- The visible text of an element is its texts in reading order, without its icons (UI-37), also
  where an icon is drawn from a font's ligature such as `expand_more`, each run of white space, line
  breaks included, collapsed to one space, without leading or trailing spaces; it is compared code
  point by code point (DOM-34). For example the altitude cell `details-altitude` reads
  `Altitude 568 m`.
- A tolerance written `within x` is met when the difference is at most x; a value without one is
  matched exactly (DOM-35).
- On the website, "tap" means a primary pointer click, except where a step names the mouse or the
  touch screen; the steps of the map name it.

## Steps: cases

- `` the case `{word}` `` — Selects the case folder of this name: `spec/cases/<name>/`, or
  `spec/extra-cases/<name>/` (TEST-4). The case's `platforms` field must include the platform.
- `the case runs` — The platform's case runner computes the case's kind as `spec/cases/README.md`
  defines it, with the app's own code, not a copy, starting with empty tile caches and serving only
  the tiles of the case's `dem` (README 2.4); it may replace the elevation source, the sun
  position, the horizon profile and the device's time zone with those the case's input gives.
- `the result of the case is as expected` — Every field of the case's `[expected]` passes its
  comparison of `spec/cases/README.md` 2.7, with the case's tolerances and no other; the case fails
  as README 2.8 says.

## Steps: device and clock

- `the device's time zone is {string}` — Sets the device's time zone (on the web, the browser's)
  to this IANA identifier before the app is launched.
- `the device's time zone changes to {string}` — Changes the device's time zone to this IANA
  identifier while the app runs, without restarting it.
- `the current time is {string}` — Sets the simulated clock to this instant, a date and a time of
  the device's time zone (e.g. `2025-12-21 12:34:59`, `2025-10-26 02:30 UTC+2`).
- `the clock advances by {float} s` — Moves the simulated clock forward by this duration; the
  app's timers and the simulated servers' delayed answers that fall due meanwhile fire in their
  order, including answers to requests that the app sends during the jump and that fall due
  before its end. It does not wait for computations to finish.
- `the app settles` — Waits in real time until the app is idle: no computation running or queued
  other than the background part of a `Sun & shade` day (SHADE-12) and the agreement check
  (DEBUG-7); no request in progress other than those whose simulated answer is due 1 s or more
  later; no animation running other than the waiting pulse (UI-37). While it waits, the clock
  advances to every timer and delayed answer due less than 1 s ahead, e.g. the 300 ms of a camera
  coming to rest (DOM-12) or of a search (SRCH-5), again and again while new ones become due.
  While the app waits for nothing but a request that a request limit holds back (WEB-22), the
  clock also advances to the next timer or delayed answer, however far ahead, so the held
  request starts at its time. Map tiles that a limit holds back do not keep an otherwise idle app
  from settling; while a step waits for more than that, the clock advances for them too. A
  region download (OFF-12) therefore runs on, at its pace of NET-5, until it is complete, waits
  for the network or for storage, or has only tiles waiting for a retry 1 s or more ahead (NET-10).
  It fails after 120 s of real time.
- `the Sun & shade day is complete` — Waits as `the app settles` does, and also until the
  background `Sun & shade` day (SHADE-12) is computed to its end and the progress (TIME-17) reads
  `100 %`. It fails after 600 s of real time.
- `the window is {int} × {int} pt` — Sets the window (on the web, the viewport) to this width and
  height in pt, with no safe area insets. Before launch it is the window the app starts in; after
  launch it is a change of the window's size (UI-6).
- `the window is {int} × {int} pt with the insets top {int}, bottom {int}, left {int} and right {int}` —
  As the previous step, with these safe area insets T, B, L and R in pt (UI-10); on the web, the
  viewport's safe-area insets.
- `the window is resized to {int} × {int} pt` — Changes the size of the running app's window
  (split screen, freeform window, Split View, a browser window), keeping its insets (UI-6).
- `the device is rotated to {int} × {int} pt with the insets top {int}, bottom {int}, left {int} and right {int}` —
  Rotates the device while the app runs, so that its window has this size and these insets (UI-6;
  on the web, the viewport changes as on a rotated phone).
- `the screen's pixel density is {float} px per pt` — Sets the device's pixel density
  (Android density, iOS scale factor, the browser's device pixel ratio) before launch.
- `the text size is {int} %` — Sets the platform's text size setting (UI-47) to this share of
  the default before launch: Android's font scale, the iOS Dynamic Type size whose body text is
  nearest to it, the browser's default font size (16 px at 100 %).
- `the user style sheet sets the text spacing of WCAG 1.4.12` — Web: applies a user style
  sheet with line height 1.5, paragraph spacing 2, letter spacing 0.12 and word spacing 0.16 times
  the font size (UI-47).
- `reduce motion is on` — Turns on the platform's reduce-motion setting (Android: animations
  removed; iOS: Reduce Motion; web: `prefers-reduced-motion: reduce`).
- `dark mode is on` — Turns on the device's dark appearance (web: `prefers-color-scheme: dark`).
- `the device's language and region are {string}` — Sets the device's (web: the browser's)
  language and region to this BCP 47 tag, e.g. `de-CH`, before launch.
- `the device uses the 12-hour clock` — Sets the device's 12/24-hour setting to 12 hours.
- `a screen reader is on` — The platform reports a running screen reader (TalkBack, VoiceOver)
  to the app, as far as the platform lets a test simulate it.
- `the device has {int} processor cores` — The runtime reports this number of processors
  (Android's available processors, iOS's active processor count, the browser's
  `hardwareConcurrency`).
- `the device is online` — The device has a working internet connection (DOM-29); when it was
  offline, the network returns now.
- `the device is offline` — The device has no network connection: every request fails at once
  with a network error, and the platform (on the web, the browser) reports the device as offline.
  Web: the website's own files still load (as from the browser's cache).
- `the device is connected to a network without internet access` — Apps: the platform reports a
  connected network without validated internet access. Web: the browser reports online. Every
  request fails at once with a network error.
- `the device's storage is low` — Apps: the platform's low-storage condition holds (STORE-4;
  iOS: less than 500 MiB free, IOS-6).
- `the device's storage is no longer low` — Apps: the low-storage condition ends.
- `the device's storage is full` — Apps: every write of a tile fails for lack of space (STORE-7).

## Steps: servers and terrain

- `the elevation tiles of the set {string} are served` — The elevation tile server answers the
  tiles of this tile set of B.11 (e.g. `T-INT`) from `spec/testdata/` as recorded, a 404 with a
  404; a request for a tile outside every named set fails the scenario. A scenario that names a
  set starts the app inside it (e.g. with `the stored last view is …`), as the altitude at the Alps
  overview would read tiles outside it.
- `every elevation tile is served as a flat tile at {float} m` — Every elevation tile is answered
  with status 200 and a 512 × 512 px lossless WebP tile without alpha whose every pixel holds this
  height in Terrarium encoding (DOM-8; the height is a multiple of 1/256 m).
- `every elevation tile of zoom {int} is served as a flat tile at {float} m` — As the previous
  step, for the tiles of this DEM zoom only.
- `every elevation tile of zoom {int} is answered with status {int}` — Every elevation tile of
  this zoom is answered with this HTTP status and an empty body.
- `the elevation tile {string} is answered with status {int}` — The tile with this key is
  answered with this HTTP status and an empty body.
- `the elevation tile {string} is served as a flat tile at {float} m` — The tile with this key is
  served as a flat tile of this height.
- `the elevation tile {string} is served as an undecodable file` — The tile with this key is
  answered with status 200 and bytes that are not a WebP image.
- `the elevation tile {string} is served as a flat tile of {int} × {int} px at {float} m` — The
  tile with this key is a lossless WebP of this size in px, every pixel at this height.
- `the elevation tile {string} fails with a network error` — Every request for this tile fails
  with a network error.
- `every map tile is served as a plain white tile` — Every map tile request is answered with
  status 200 and a plain white 256 × 256 px PNG (the default; it lets tests read the colours drawn
  over the map).
- `the server {string} answers every request with status {int}` — Every request to this host is
  answered with this HTTP status and an empty body.
- `the server {string} answers every request with status {int} and the header {string}` — As
  the previous step, the answer carrying this header, written `Name: value`, e.g.
  `Retry-After: 30`.
- `the server {string} adds the header {string} to every answer` — Every later answer of this
  host carries this header, written `Name: value` (e.g. `Cache-Control: max-age=60`,
  `ETag: "v1"`, `Last-Modified: Mon, 01 Dec 2025 00:00:00 GMT`, `Expires: …`).
- `the server {string} answers every conditional request with status {int}` — Every request to
  this host that carries `If-None-Match` or `If-Modified-Since` is answered with this status (304:
  without a body, with only the headers that `… adds the header …` steps add, so no default
  `Cache-Control`).
- `the server {string} fails every request with a network error` — Every request to this host
  fails at once with a network error.
- `the server {string} accepts every connection and sends nothing` — Every request to this host is
  connected and then gets no data at all, until the app gives up (NET-6).
- `the server {string} answers every request after {float} s` — Every request to this host is
  answered as arranged, but only this long after it was sent, on the simulated clock.
- `the server {string} answers normally again` — Removes every status, network error, delay and
  hang arranged for this host, whether for the host, for a zoom or for one tile (`… answers every
  request with status …`, `… fails every request with a network error`, `… accepts every connection
  and sends nothing`, `… answers every request after …`, `every elevation tile of zoom … is
  answered with status …`, `the elevation tile … is answered with status …`, `the elevation tile …
  fails with a network error`, `the elevation tile … is answered after …`), and the headers added
  with `… adds the header …`. The answers' contents arranged stay: flat tiles and their sizes, an
  undecodable file, the named tile sets (with their recorded 404s) and Photon's results; the server
  then answers as these, or as the default world, say.
- `Photon's answer for {string} holds the result {string}` — Photon's answer for this normalized
  text (the decoded `q` of SRCH-8) holds this result, after the results arranged before it. The
  result is written as `key=value` pairs separated by `; `, with the keys `name`, `street`,
  `housenumber`, `osm_type` (`N`, `W` or `R`), `osm_id`, `osm_key`, `osm_value`, `type`, `city`,
  `county`, `state`, `countrycode`, `lat`, `lon` and `extent` (`west,north,east,south`); a key not
  written is absent. The answer is the same for any `lat` and `lon`.
- `Photon's answer for {string} holds no result` — Photon answers this normalized text with a
  FeatureCollection without features.
- `the elevation tile {string} is answered after {float} s` — Every request for the elevation tile with this key is answered as otherwise arranged for it, but only this long after it was sent, on the simulated clock; other tiles are answered as arranged.

## Steps: stored data and the app's life

- `the app is freshly installed` — Removes the app's data (web: clears every kind of data stored
  for the site, the browser's HTTP cache included); the next launch is the first after
  installing.
- `the stored setting {string} is {string}` — Before launch, stores this value for the setting
  with this label, in the form the app stores it (SET-17): the entries of the table under SET-5
  with their option texts (`Decimal`, `Swiss grid LV95`, `Last view`, `Normal`, `Custom`,
  `512 MiB`, `30 days`), `on` or `off` for `Keep screen on`, `60 %` for `Overlay opacity`; the
  values of `Custom resolution` as `Sun & shade cell` (`3 pt`) and `Sun & shade step`
  (`15 min`); the debug switches `Timings`, `Tiles`, `Day state` and `Agreement check` (`on`,
  `off`); `Details` (`expanded`, `collapsed`) and `First-run hint` (`dismissed`,
  `not dismissed`). A value that the setting does not allow is stored in the same form.
- `the stored setting {string} holds a value of another type` — Before launch, stores for this
  setting a value of another type than the app stores for it (e.g. a number for a text).
- `the stored settings cannot be read` — Before launch, replaces the stored settings as a whole
  with 256 random bytes.
- `the stored last view is {float}, {float} at zoom {float}` — Before launch, stores this map
  centre and map zoom as the last view (DOM-14), whatever their range.
- `the stored last view has no zoom` — Before launch, stores a last view with a centre and
  without a map zoom.
- `the browser refuses storage for the site` — Web: every write to the site's storage fails, as
  in private browsing with a full quota.
- `the device holds the saved place {string} received {float} days ago` — Before launch, stores
  the place that a Photon result written as in `Photon's answer for … holds the result …` would
  give (SRCH-20), received this long before the current time.
- `the device holds a saved answer for {string} around {string} received {float} days ago, listing {string}` —
  Before launch, stores a saved answer (SRCH-20) for this normalized text and rounded crosshair
  (e.g. `46.7, 7.9`), received this long before the current time, listing the saved places with
  these keys in this order (e.g. `N31664302, W1`; empty for an empty answer).
- `the elevation tiles of the set {string} are stored on the device` — Apps: before launch, the
  tiles of this set of B.11 are stored as browsed tiles (OFF-1), received at the current time with
  `Cache-Control: max-age=604800`; the set's 404s are stored as records of unpublished tiles.
- `the map tile {string} is stored, received {float} s ago with the headers {string}` — Apps:
  before launch, the map tile with this key `z/x/y` is stored as a browsed tile with these
  headers of its last answer, separated by `; ` (e.g. `Cache-Control: max-age=60; ETag: "v1"`).
- `the elevation tile {string} is stored, received {float} s ago with the headers {string}` —
  Apps: as the previous step, for an elevation tile.
- `the app's version name is {string}` — The version name the build reports (AND-2, IOS-2,
  WEB-2) is this value for the test.
- `the app is launched` — A launch by the user (DOM-30): the app starts, or on the web the page
  loads, and the step waits until the map screen's first frame is shown. The app is not running
  before it (a first launch, or after `the user closes the app`).
- `the page is reloaded` — Web: the browser reloads the page, which is a launch (WEB-9).
- `the app goes to the background` — The app leaves the screen (home); on the web the page becomes
  hidden.
- `the app returns to the foreground` — The app (the page) is shown again.
- `the platform ends the app in the background and recreates it` — Apps: while the app is in the
  background, the platform ends its process and recreates it with its saved state at the user's
  return (UI-7); this is not a launch.
- `the user closes the app` — Apps: the user removes the app from the recent apps (the app
  switcher). Web: the user closes the tab.
- `the app's process ends` — Apps: the platform ends the app's process at once, while it runs.
- `the stored elevation tile {string} cannot be removed` — Apps: from now on, every attempt of the app to remove the stored elevation tile with this key `z/x/y` from its storage fails, as when its file cannot be deleted; the tile stays stored and readable, and other tiles are removed as usual.

## Steps: the map

- `the map is centred on {float}, {float} at zoom {float}` — Moves the camera at once to this
  centre and map zoom (DOM-5), as an arrangement: it does not count as a move by the user (MAP-5).
- `the user drags the map by {float} pt right and {float} pt down` — One finger (on the web, a
  touch) presses the map at the crosshair, moves by this offset and lifts without speed; the map
  content follows the finger by exactly this offset.
- `the user drags the map by {float} pt right and {float} pt down and keeps the finger down` — As
  the previous step, without lifting the finger.
- `the user lifts the finger` — Lifts the finger kept down, without speed.
- `the user flings the map at {float} pt per s right and {float} pt per s down` — One finger drags
  the map and lifts with this speed.
- `the user drags the map with the mouse by {float} pt right and {float} pt down` — Web: the mouse
  presses the map at the crosshair, moves by this offset and releases.
- `the user pinches the map by {float} zoom levels` — Two fingers spread (positive) or close
  (negative) about the crosshair, as far as this change of the map zoom would take, limits not
  considered.
- `the user rotates the map with two fingers by {float}°` — Two fingers turn clockwise by this
  angle about the crosshair (web: the platform's rotate gesture, touch or mouse with a modifier).
- `the user tilts the map with two fingers by {float}°` — Two fingers move up together for a tilt
  of this angle (web: the platform's tilt gesture).
- `the user taps the map at {float} pt right and {float} pt down from the crosshair` — One single
  tap (on the web, a touch) at this place relative to the crosshair's centre.
- `the user double-taps the map at {float} pt right and {float} pt down from the crosshair` — Two
  taps in quick succession at this place.
- `the user clicks the map at {float} pt right and {float} pt down from the crosshair` — Web: one
  click of the mouse's primary button at this place.
- `the user double-clicks the map at {float} pt right and {float} pt down from the crosshair` —
  Web: a double click at this place.
- `the user turns the mouse wheel forward over the map` — Web: one notch of the wheel away from
  the user, with the pointer at the crosshair.
- `the user turns the mouse wheel backward over the map` — Web: one notch towards the user.

## Steps: touch, keyboard and dialogs

- `the user taps {string}` — Taps the centre of the element's touch box, after scrolling its page
  until it is visible when it is not.
- `the user taps {string} at {float} pt right of its centre` — Taps the element on its horizontal
  centre line, this far right (negative: left) of its centre.
- `the user drags {string} by {float} pt right` — One finger (on the web, the pointer) presses the
  element's centre, moves this far right (negative: left) and lifts without speed.
- `the user flings {string} at {float} pt per s right` — One finger drags the element and lifts
  with this horizontal speed (negative: to the left).
- `the user swipes {string} away sideways` — Swipes the element towards the side of the window.
- `the user scrolls {string} by {float} pt` — Scrolls the element's content down by this distance
  (negative: up).
- `the user types {string}` — Types these characters one by one into the element that has the
  focus; each character is a change of the text (SRCH-5).
- `the user types {string} into {string}` — Taps the element (a text field), then types as the
  previous step.
- `the user sets the text of {string} to {string}` — Replaces the field's text with this text in
  one change, as a paste does.
- `the user presses the key {string}` — Presses this key, named as in the UI Events standard
  (`Tab`, `Escape`, `Enter`, `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `+`, `=`, `-`), with
  modifiers joined by `+` (`Shift+Tab`); the key goes to the element that has the focus.
- `the user goes back` — The platform's back (UI-2): Android's system back, iOS's swipe from the
  left edge on a page, the browser's back button.
- `the user taps outside the dialog` — Taps the window outside the open dialog.
- `the user picks the date {string} in the date dialog` — Selects this date in the open date
  dialog, without confirming it.
- `the user sets the clock dialog to {string}` — Sets the open clock dialog to this `HH:mm`,
  without confirming it.
- `the user moves the slider {string} to {string}` — Drags the slider's thumb to the stop whose
  value text is this (e.g. `30 %`, `4 pt`, `15 min`) and lets go.
- `the user moves the slider {string} to {string} and holds it` — As the previous step, without
  letting go.
- `the user lets go of the slider {string}` — Releases the slider held.
- `the screen reader performs the action {string} on {string}` — Performs this accessibility
  action of the element (e.g. `Earlier`, `Later`, `Zoom in`, `Zoom out`; iOS: also the adjustable
  element's increment or decrement for `Later` and `Earlier`), as a screen reader would.

## Steps: location and permissions

- `location access is {string}` — Sets the app's location access: `not allowed` (never answered;
  the platform would show its dialog), `refused` (refused; the platform would show its dialog
  again), `refused for good` (the platform answers without a dialog), `precise`, `approximate`,
  or `allowed once` (iOS: for the current session only).
- `location is switched off on the device` — The device's location is switched off (web: the
  browser reports the position as unavailable).
- `location is switched on on the device` — The device's location is switched on.
- `the location dialog will be answered with {string}` — The next location permission dialog
  (web: the browser's prompt) is answered with `precise`, `approximate`, `allowed once`,
  `refused` or `refused for good`; the access changes accordingly.
- `the location dialog was shown` — The app asked the platform for location access at least once
  since the scenario's start, so that a dialog was shown.
- `the location dialog was not shown` — The app did not ask for location access since the
  scenario's start.
- `the location dialog was shown {int} times` — The number of dialogs since the scenario's start.
- `the notification dialog will be answered with {string}` — Apps: the next notification
  permission dialog is answered with `allowed` or `refused`.
- `the notification dialog was shown` — Apps: the app asked for the notification permission since
  the scenario's start.
- `the notification dialog was not shown` — Apps: it did not ask.
- `the device reports the position {float}, {float} with an accuracy of {float} m` — The
  platform's location service (web: the browser's geolocation) delivers this position with this
  horizontal accuracy at the current time, to the app if it listens.
- `the device reports the position {float}, {float} without an accuracy` — As the previous step,
  without a reported accuracy.
- `the device's last known position is {float}, {float} with an accuracy of {float} m` — The
  platform holds this last known position from before the scenario, received 10 minutes before
  the current time. Web: browsers give a page no last known position (WEB-13); the browser answers
  no request with it, so the step arranges nothing the page can read.
- `the app receives position updates` — The app is listening for position updates now (LOC-15).
- `the app receives no position updates` — The app is not listening for position updates now.
- `the app's page in the system settings was opened` — Apps: the app opened its own page of the
  system settings since the scenario's start.
- `the device's location settings were opened` — Apps: the app opened the device's location
  settings since the scenario's start.

## Steps: what is shown

- `{string} is shown` — The element is present and visible in the window (it may be covered).
- `{string} is not shown` — The element is absent or not visible.
- `{string} is shown within {float} s` — Advances the clock in steps of at most 0.1 s, up to this
  time, until the element is shown; fails if it is not shown by then.
- `{string} disappears within {float} s` — As the previous step, until the element is not shown.
- `{string} is still shown after {float} s` — Advances the clock by this time in steps of at most
  0.1 s; the element is shown throughout.
- `the text of {string} is {string}` — The element's visible text is exactly this text.
- `the text of {string} is not {string}` — The element's visible text differs from this text.
- `the text of {string} contains {string}` — The element's visible text contains this text.
- `the text of {string} becomes {string} within {float} s` — Advances the clock in steps of at
  most 0.1 s, up to this time, until the element's visible text is this text.
- `the text of {string} shows the time {string} within {int} min` — The first `HH:mm` in the
  element's visible text, as an instant of the selected day (DOM-17), lies within this many
  minutes of this time.
- `the times in {string} are {string} within {int} min` — The `HH:mm` times in the element's
  visible text, in order, are as many as the comma-separated times given, and each lies within
  this many minutes of its counterpart, as instants of the selected day.
- `the text of {string} shows the duration {string} within {int} min` — The duration
  `<h> h <m> min` in the element's visible text lies within this many minutes of this one.
- `the number in {string} is {float} within {float}` — The first number in the element's visible
  text (an optional `-`, digits, an optional dot and decimals) lies within the tolerance of this
  value.
- `the text of {string} is shown on {int} lines` — The element's text is laid out on this many
  lines.
- `line {int} of {string} is {string}` — The element's text, as laid out, has this text on its
  line of this number, counted from 1 (for the debug box: its value line).
- `{int} entries {string} are shown` — The elements with the test ids `<id>-1` to `<id>-<n>`
  are shown and no element `<id>-<n+1>` is (e.g. `3 entries "search-result" are shown`).
- `{string} is enabled` — The element reacts to taps.
- `{string} is disabled` — The element is shown and does not react to taps.
- `{string} is selected` — The toggle segment is selected, the radio option marked, or the switch
  on.
- `{string} is not selected` — The opposite of the previous step.
- `{string} has the keyboard focus` — The element has the input focus.
- `the keyboard is shown` — The on-screen keyboard is shown (web on a desktop: the focus is in a
  text field).
- `the keyboard is not shown` — The on-screen keyboard is hidden.
- `{string} shows the icon {string}` — The element shows the Material Symbols icon of this name
  (UI-37).
- `the icon of {string} pulses` — The element's icon changes its opacity continuously (UI-37).
- `the icon of {string} does not pulse` — The element's icon keeps one opacity.
- `the icon of {string} is drawn at {int} % opacity` — The element's icon has this opacity.
- `the link {string} was opened outside the app` — Since the scenario's start this address was
  opened in the device's browser outside the app (web: in a new browser tab), and the app's own
  screen (web: tab) stayed as it was.
- `no link was opened` — No address was opened since the scenario's start.
- `the download notification shows the title {string} and the progress {string}` — Apps: the
  notification of OFF-14 is shown with this title and progress text and a progress bar.
- `no download notification is shown` — Apps: no notification of the app is shown.
- `the app keeps the screen on` — The screen timeout is suspended for the app (Android: the
  keep-screen-on flag; iOS: the idle timer disabled; web: a screen wake lock held).
- `the app lets the screen turn off` — The screen timeout applies.
- `the text of {string} does not contain {string}` — The element's visible text does not contain this text.
- `the sun periods in {string} match {string} within {int} min, ignoring periods and gaps shorter than {int} min` — Reads the periods `<start>–<end>` of the element's visible text (a headline of PSUN-9), each time an instant of the selected day (DOM-17): `HH:mm` at the offset written after it, else at the selected time's offset, and an end `00:00` the next midnight. The expected periods are written the same way, separated by `, `. They match as the field `periods` of the kind `sun-periods` matches (`spec/cases/README.md` 3.4), with `boundary_minutes` the first number and `sliver_minutes` the second. Fails when the text holds no period (`all day`, `none this day`, `…`, `unknown`).

## Steps: drawn states

- `the state badge shows the state {string}` — The state badge's exposed state (UI-54) is `sun`,
  `shade`, `night`, `unknown` or `not computed`: the state its text shows (`Sun`, `Shade`,
  `Night`, `Unknown`, `…`; SUN-6), which can differ from the sunshine state, e.g. `night` for an
  unknown state at night.
- `the strip state at {string} is {string}` — The exposed state (UI-54) of the strip's step at
  this time is `sun`, `shade`, `night`, `unknown` or `not computed`.
- `the strip states from {string} to {string} are {string}` — Every step from the first time to
  the second, both included, has this exposed state.
- `the time tape strip has {int} steps` — The strip exposes this many steps for the selected day.
- `the first strip step that is not {string} is between {string} and {string}` — The earliest
  step whose state is not this one lies at or after the first time and at or before the second.
- `the last strip step that is not {string} is between {string} and {string}` — The latest such
  step lies between the two times, both included.
- `the time under the needle is {string}` — The tape is positioned so that this time, to the
  second, is under its needle (TIME-11).
- `the sun line is {string}` — The sun line's exposed style (UI-54) is `solid`, `dashed` or
  `dotted`.
- `the sun line points to {float}° within {float}°` — The sun line's exposed azimuth, compared
  around the circle.
- `the sun line is {float} pt long within {float} pt` — The sun line's exposed length.
- `the position dot is {string}` — The position dot's exposed state (UI-54) is `fresh` or `old`.
- `the position dot is at {float}, {float} within {float}°` — The geographic position the dot is
  drawn at.
- `the accuracy circle has a radius of {float} m within {float} %` — The accuracy circle's radius
  on the ground.
- `the time tape labels its hour ticks {string}` — The labels of the time tape's hour ticks (TIME-9) over the whole selected day, from the day's start to its end, are these texts in this order, separated by `, ` (e.g. `0, 1, 3, 4`); they are read whether or not they lie inside the window, without moving the tape or changing the selected time.

## Steps: camera and geometry

- `the map centre is {float}, {float} within {float}°` — The camera's centre (DOM-11) lies within
  this tolerance of this position, in latitude and in longitude.
- `the map zoom is {float} within {float}` — The camera's map zoom (DOM-5).
- `the map is north-up and flat` — The camera's bearing is 0° and its tilt 0° (MAP-4).
- `the visible area spans latitudes {float} to {float} and longitudes {float} to {float} within {float}°` —
  The visible area (DOM-13), as a geographic rectangle, has these edges.
- `the last camera move was animated over {float} ms within {float} ms` — The camera's last move
  took this long on the simulated clock.
- `the last camera move happened at once` — The camera's last move was shown in one frame,
  without intermediate frames.
- `every map tile requested is of tile zoom {int}` — Every map tile request since the records were
  last cleared has this tile zoom.
- `the map tiles are drawn {float} pt wide within {float} pt` — Each map tile shown is drawn this
  wide on the screen.
- `{string} spans x {float} to {float} and y {float} to {float} pt within {float} pt` — The
  element's visible bounds in the window (shadows excluded, UI-12).
- `{string} spans x {float} to {float} pt within {float} pt` — The element's horizontal extent.
- `{string} spans y {float} to {float} pt within {float} pt` — The element's vertical extent.
- `the touch box of {string} spans x {float} to {float} and y {float} to {float} pt within {float} pt` —
  The area in which the element reacts to taps (UI-45).
- `{string} is {float} pt wide and {float} pt tall within {float} pt` — The element's visible
  size.
- `{string} lies inside the safe area` — The element's visible bounds lie inside the window minus
  its insets (UI-10).
- `{string} does not overlap {string}` — The two elements' visible bounds do not intersect.
- `{string} can be scrolled` — The element's content is taller than the element and scrolls
  vertically.
- `{string} cannot be scrolled` — The element's content fits it.
- `the scroll position of {string} is {float} pt within {float} pt` — The element's content is
  scrolled down by this distance.
- `the pixel of {string} at {float}, {float} pt has the colour {string} within {int} per channel` —
  In a screenshot, the pixel at this place relative to the element's top-left corner has this
  colour, each channel within this tolerance (0–255).
- `the pixel at {float}, {float} pt has the colour {string} within {int} per channel` — As the
  previous step, at this place of the window.
- `the overlay is drawn {string} at {float} pt right and {float} pt down from the crosshair` — Over
  plain white map tiles, the 8 × 8 pt square centred at this place relative to the crosshair shows
  the look of this state (SHADE-8, UI-34, UI-35): `shade` every pixel Shade at the chosen opacity,
  `sun` every pixel untinted, `unknown` the hatching stripes at the chosen opacity and white between
  them.
- `the text of {string} is set in {string} at {float} pt with weight {int}` — The element's text
  uses this typeface, size and weight.
- `{string} shows the focus ring` — The element has the keyboard focus and shows the focus ring of
  UI-38.

## Steps: accessibility

- `the accessible name of {string} is {string}` — The name that screen readers read for the
  element (content description, accessibility label, accessible name).
- `the accessible role of {string} is {string}` — The element's role for screen readers: `button`,
  `link`, `switch`, `radio group`, `radio button`, `adjustable`, `text field`, `heading` or
  `image`. On the web these are the ARIA roles `button`, `link`, `switch`, `radiogroup`, `radio`,
  `slider`, `textbox`, `heading` and `img`; in the apps the platform's equivalent accessibility
  role or trait (e.g. iOS's adjustable trait, Android's range semantics for `adjustable`).
- `the accessible value of {string} is {string}` — The value or state text screen readers read
  for the element.
- `{string} offers the accessible action {string}` — The element offers this named accessibility
  action.
- `{string} is hidden from screen readers` — Screen readers do not reach the element.
- `{string} is announced politely` — When the element appears or its text changes, it is announced
  to screen readers after the current speech and without moving the focus (a polite live region,
  an announcement).
- `the screen reader reads the children of {string} in the order {string}` — The elements with
  these comma-separated test ids all lie inside the element and are read by a screen reader in
  this order; elements without one of the listed ids (e.g. a value inside an entry) may be read
  between them.

## Steps: requests

- `the recorded requests are cleared` — Forgets the requests and tile reads recorded so far and
  restarts the request times at 0 s.
- `the request {string} was sent` — A request with exactly this URL was sent.
- `the request {string} was not sent` — No request with this URL was sent.
- `the request {string} was sent {int} times` — Requests with this URL were sent this many times.
- `the request {string} was cancelled` — A request with this URL was sent and the app cancelled it
  before its answer arrived, or dropped it unsent.
- `{int} requests were sent to {string}` — Exactly this many requests went to this host.
- `at most {int} requests were sent to {string}` — At most this many went to this host.
- `no request was sent to {string}` — No request went to this host.
- `every request went to a server of NET-3` — Every request went to `tile.opentopomap.org`,
  `tiles.mapterhorn.com` or `photon.komoot.io` over HTTPS, or, on the web, to the website's own
  origin.
- `every request to {string} matches {string}` — Every request to this host has a URL of this
  form, in which `<z>`, `<x>` and `<y>` stand for whole numbers and `<text>` for any text without
  `&`.
- `the request {string} carried the header {string}` — The request with this URL carried this
  header, `Name: value`, exactly.
- `every request to {string} carried the header {string}` — Every request to this host carried it.
- `no request to {string} carried a header named {string}` — No request to this host carried a
  header of this name.
- `no request contained the text {string}` — No request's URL, headers or body contains this text.
- `at most {int} requests to {string} were in progress at once` — At no moment were more requests
  to this host sent and not yet answered, failed or cancelled.
- `at most {int} requests to {string} were started in any {float} s` — No window of this length on
  the simulated clock holds more starts of requests to this host.
- `no request was sent to {string} from {float} s to {float} s` — No request to this host was sent
  in this span of the simulated clock.
- `the request {string} was sent {float} s after the request {string} within {float} s` — The
  first request was sent this long after the second one, on the simulated clock.
- `the elevation tile {string} was requested` — The URL of this elevation tile was requested.
- `the elevation tile {string} was not requested` — It was not.
- `an elevation tile of zoom {int} was requested` — At least one elevation tile of this zoom was
  requested.
- `no elevation tile of zoom {int} was requested` — None was.
- `at most {int} elevation tiles were requested` — Requests went to at most this many distinct
  elevation tiles.
- `every elevation tile requested is of zoom {int} to {int}` — Every elevation tile requested has
  a zoom in this range, both included.
- `no elevation tile was read` — The app read no elevation tile, from memory, from its storage or
  from the network.
- `every request to {string} carried a header named {string}` — Every request to this host carried a header of this name, whatever its value (e.g. `Referer`, `Origin`).
- `no preflight request was sent to {string}` — No CORS preflight, an `OPTIONS` request carrying `Access-Control-Request-Method`, went to this host (in the apps, no `OPTIONS` request went to it).
- `the requests {string} were sent at intervals of {string} s within {float} s` — The requests with this URL, in the order they were sent, are separated on the simulated clock by these comma-separated durations in seconds, from the first request on (e.g. `5, 10, 20` for four requests), each within the tolerance; requests after the last listed interval are not checked.
- `at most {int} elevation tiles were requested for the overlay of the selected time` — Requests
  went to at most this many distinct elevation tiles from the last `the recorded requests are
  cleared` (or the scenario's start) until the `Sun & shade` overlay of the selected time was first
  drawn, before the background `Sun & shade` day (SHADE-12) requested any tile (PERF-18).

## Steps: stored values

- `the setting {string} is stored as {string}` — The stored value of the setting (named as in
  `the stored setting … is …`) is this value, in the app's persistent storage (web: the browser's
  storage for the site).
- `the last view is stored as {float}, {float} at zoom {float}` — The stored last view's centre
  lies within 0.0001° and its zoom within 0.01 of these values.
- `no last view is stored` — No last view is stored.
- `the saved place {string} is stored` — A saved place with this key (e.g. `N31664302`) is
  stored.
- `{int} saved places are stored` — Exactly this many saved places are stored.
- `{int} saved answers are stored` — Exactly this many saved answers are stored.
- `the map tile {string} is stored` — Apps: the map tile with this key is stored.
- `the map tile {string} is not stored` — Apps: it is not.
- `the elevation tile {string} is stored` — Apps: the elevation tile with this key is stored.
- `the elevation tile {string} is not stored` — Apps: it is not.
- `the elevation tile {string} is stored as not published` — Apps: a record of a 404 for this
  tile is stored.

## Steps: test seams and timings

- `the horizon of every location is a complete {float}° at every azimuth` — Replaces the app's
  horizon computation: every location's profile is complete with this angle at every grid azimuth
  of HOR-1, the ground height is known, and no elevation tile is read for a horizon.
- `the horizon of every location is incomplete with the lower bound {float}° and the upper bound {float}° at every azimuth` —
  As the previous step, with an incomplete profile with these bounds at every grid azimuth.
- `the fastest of 3 runs after 2 warm-up runs of {string} takes at most {float} ms` — CI timing
  (PERF-1): runs the named computation of section 5 on data already in memory 5 times and checks
  the fastest of the last 3. The name is one of those the scenarios use (e.g. `the altitude at the
  crosshair`); each platform binds every such name to the app's own code for that computation,
  with the inputs of the app's current state (the crosshair, the selected time, the tiles held).
  Where the computation must still load data and waits for nothing but a request that a request
  limit holds back (WEB-22), the clock advances to the next timer, as in `the app settles`; the
  duration counts only the app's own work, not that wait.
- `{string} takes at most {float} times as long as {string}` — CI ratio (PERF-1): the fastest of 3
  runs after 2 warm-up runs of the first named computation, divided by that of the second, on the
  same machine in the same run.
- `the interval between two frames stayed at most {float} ms` — During the gestures of the
  scenario so far, no two successive frames were further apart.

## Steps: text fields and links

- `the placeholder of {string} is {string}` — The text field is empty and shows exactly this
  placeholder text (SRCH-3).
- `the text field {string} is empty` — The text field holds no text; a placeholder it shows does
  not count as text.
- `the user taps the link {string} in {string}` — Taps the link whose visible text is this text
  inside the element (links inside attribution lines have no test ids, UI-49).

## Steps: order on a page

- `{string} lies above {string}` — The first element's visible bounds end at or above the top of
  the second element's visible bounds, both measured in the coordinates of the content they
  scroll with, also when one of them is scrolled out of view.

## Steps: storage faults and browser features

- `the saved places cannot be removed` — From now on, every attempt of the app to remove saved
  places or saved answers from its storage (web: the browser's storage for the site) fails, and
  the stored places and answers stay as they are (SRCH-29).
- `the browser offers no screen wake lock` — Web: before launch, the browser offers no Screen
  Wake Lock API to the page (SET-7).

## Steps: debug box

- `line {int} of {string} matches the pattern {string}` — The element's line of this number, as
  `line {int} of {string} is {string}` counts it (for the debug box: its value line), equals this
  text in which `<n>` stands for a whole number of ASCII digits, `<d>` for a number (an optional `-`,
  digits, an optional dot and decimals) and `<t>` for a duration as DEBUG-3 writes it (`<n> ms`
  with n below 10000, or `<s> s` with one decimal and s at least 10.0); every other character
  matches itself.
- `the number in line {int} of {string} is {float} within {float}` — The first number in the
  element's line of this number (as the previous step counts it) lies within the tolerance of
  this value.
- `the agreement check is complete` — Waits as `the app settles` does, and also until no
  agreement check (DEBUG-7) is running or due within 1 s on the simulated clock. It fails after
  600 s of real time.

## Steps: test seams of the horizon

- `the horizon of every location is a complete {float}° at every azimuth and {float}° in the sectors {string}` —
  As `the horizon of every location is a complete … at every azimuth`, except that at the grid
  azimuths of HOR-1 inside the listed sectors the complete angle is the second value. The sectors
  are written `<from>-<to>` in degrees and separated by `, ` (e.g. `170-175, 195-200`); each runs
  from its first azimuth clockwise to its second, both included.

## Steps: layout

- `line {int} of {string} has the form {string}` — The element's text, as laid out, has on its line
  of this number, counted from 1, a text that equals this one when each `#` in it stands for any
  one ASCII digit (e.g. `Sunshine ##:##–##:##,`).
- `{string} ends at y {float} pt within {float} pt` — The bottom edge of the element's visible
  bounds in the window (shadows excluded, UI-12) lies at this y.
