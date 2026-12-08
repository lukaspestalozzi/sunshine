# Test seams of the website

What the website must provide so that the step definitions of `openspec/STEPS.md`
(`web/tests/steps/`, `web/tests/support/`) can drive and read it. Everything here is for tests
only: it is invisible to users and MUST NOT change what the app does (UI-54). The steps simulate
everything else with the browser itself (Playwright's clock, viewport, media emulation, the
DevTools protocol, local servers); this file lists only what the app has to do for them.

Part of the step definitions; trust-critical (PROJ-3). A change here is a change of the contract
between the tests and the app and goes with a change of the steps.

## 1 How the tests run the site

- The site is served by `vite preview` at `http://localhost:4173` (the site's own origin). It MUST
  serve `/robots.txt` as text (WEB-2): the steps open it, in a separate tab that runs no app code,
  to write and read the site's `localStorage` before and after a launch.
- Every other host name resolves to the tests' simulated servers, behind the browser's HTTP cache
  (a local HTTPS server; `tile.opentopomap.org`, `tiles.mapterhorn.com`, `photon.komoot.io`). The
  simulated servers answer with `Access-Control-Allow-Origin: *` and expose the headers a scenario
  adds (`Access-Control-Expose-Headers`), e.g. `Retry-After`.
- A launch is `page.goto('/')` in a new tab of the scenario's browser context; `the page is
  reloaded` is `page.reload()`; `the user closes the app` makes the page hidden, then closes the tab
  with its `beforeunload`/`pagehide` handlers.
- The browser window is the viewport (default 400 × 850 CSS px, device pixel ratio 2, touch
  enabled, `isMobile` false). Safe-area insets come from
  `Emulation.setSafeAreaInsetsOverride`, so `env(safe-area-inset-*)` gives them (the page needs
  `viewport-fit=cover`). The text size is the browser's default font size (`Page.setFontSizes`,
  16 px at 100 %): sizes that follow the text size MUST be in `rem`/`em`, not `px`.

## 2 The clock

The simulated clock is Playwright's clock, installed for the whole browser context and paused. It
replaces in the page's main thread: `Date`, `performance.now()`, `Event.timeStamp`, `setTimeout`,
`setInterval`, `requestAnimationFrame`, `requestIdleCallback` and their cancel functions. CSS
animations and transitions (and Web Animations on the document timeline) are frozen with the
DevTools `Animation` domain and moved by the steps together with the clock.

So the app MUST:

- read the current time and measure every duration its behaviour depends on (timeouts of NET-6,
  the 300 ms camera rest of DOM-12, the search delay of SRCH-5, Retry-After pauses of NET-11, the
  request limits of WEB-22, notice and card durations, the 3 s of DEBUG-7, back-offs, the age of
  positions) on the main thread, with `Date`, `performance.now()` and the timers above;
- give web workers the times they need from the main thread (in messages); a worker MUST NOT
  use its own `Date`, `performance.now()` or timers for anything the user can observe;
- drive its animations (camera moves, details, the waiting pulse of UI-37) with
  `requestAnimationFrame` and the page clock, or with CSS animations/transitions or Web Animations
  on the document timeline;
- schedule its background work (the `Sun & shade` day, the agreement check) through worker
  messages and promises, not through main-thread timers, so that it runs in real time and does not
  hold `the app settles`;
- not keep a timer or animation frame pending that repeats less than 1 s apart while nothing is
  happening (the waiting pulse runs as a CSS or Web Animation, infinite, which `the app settles`
  ignores);
- not depend on frames that no user action asks for: a frame is shown only when the clock moves
  to a pending `requestAnimationFrame` (16 ms apart). After each input of the user, and while
  `the app is launched` waits for the first frame, the steps move the clock to the next pending
  animation frame, at most 16 ms ahead.

## 3 The hooks the app installs: `window.__sunshineTest`

At start, before its first frame, the app MUST set `window.__sunshineTest` to an object with these
members (all synchronous except `timed`). The app MAY install them in every build; they read state
and change nothing except `setCamera`.

| Member | Type | Meaning |
| --- | --- | --- |
| `firstFrameShown()` | `() => boolean` | True once the map screen's first frame is shown (DOM-30, `the app is launched` waits for it). It MUST NOT wait for an answer of a server (map tiles, elevation tiles): while the step waits, the clock moves only to animation frames, so a delayed or missing answer would never come. |
| `activity()` | `() => { computing: boolean; backgroundDay: boolean; agreementCheck: boolean; held: boolean; mapHeld: boolean }` | `computing`: a computation of the app is running or queued (horizon, sun periods, altitude, strip, overlay of the selected time, decoding a tile, a search being handled), other than the background part of a `Sun & shade` day (SHADE-12) and the agreement check (DEBUG-7). Requests in progress and timers do not count here, and neither does a computation that only waits for an answer of a server or for a timer: the steps see those themselves (a request the simulated server holds for 1 s or more must not keep `the app settles` waiting). `backgroundDay`: the background part of the `Sun & shade` day is running or queued. `agreementCheck`: an agreement check is running. `held`: a request limit (WEB-22) holds back an elevation request a computation waits for, so it waits for the clock. `mapHeld`: a request limit holds back a map tile; an idle app still settles. |
| `camera()` | `() => { lat: number; lon: number; zoom: number; bearing: number; pitch: number }` | The camera's centre (DOM-11, degrees), map zoom (DOM-5), bearing and tilt (degrees), as last drawn or about to be drawn by the next frame. |
| `setCamera(lat, lon, zoom)` | `(number, number, number) => void` | `the map is centred on …`: moves the camera at once, as an arrangement, not as a move by the user (MAP-5). It follows MAP-1's limits like any other move. |
| `lastCameraMove()` | `() => { start: number; end: number; frames: number } \| null` | The last camera move: `start` and `end` are `Date.now()` of its first and last frame, `frames` the number of frames that showed it (1 for a move shown at once). |
| `mapTilesDrawn()` | `() => { key: string; widthPt: number }[]` | The map tiles shown now (key `z/x/y`) and the width each is drawn at, in CSS px (DOM-7). |
| `elevationTileReads()` | `() => string[]` | Every read of an elevation tile by the app since the page loaded, from memory, the browser's cache or the network, as keys `z/x/y`, in order (one entry per read; `no elevation tile was read`). |
| `timed(name)` | `(name: string) => Promise<number>` | Runs the named computation once with the app's own code on the data it holds now (the crosshair, the selected time, the tiles held) and resolves to its duration in ms (real time, `performance` of the worker or a real clock; the simulated clock does not move). The names are those of the scenarios, listed below. |

`timed` names (PERF-1, from the scenarios): `the altitude at the crosshair`; `the sun position,
events and day length for a new time or location`; `the sunshine state at the crosshair at a newly
selected time`; `the colours of the day's 288 strip steps from the crosshair's horizon`; `an update
of the strip's steps`; `finding the day to show among 50 kept days`; `the Sun & shade overlay of the
selected time`; `the horizon at the crosshair`; `the horizon at the crosshair with the elevation
tiles of zoom 10 unavailable`; `drawing a Sun & shade step from one grid`; `drawing a Sun & shade
step combined from two grids`; `a fresh Sun & shade day of the same visible area after the pan`;
`the Sun & shade day of the visible area after a pan by half a screen, reusing the complete day of
the area before the pan`. An unknown name rejects.

### Marks: `window.__sunshineTestMark(name)`

The tests define this function (it may be missing outside tests: call it as
`window.__sunshineTestMark?.(name)`). The app MUST call it with `'overlay-drawn'` each time it
draws the `Sun & shade` overlay of the selected time (not the background day's steps). It serves
`at most … elevation tiles were requested for the overlay of the selected time`.

## 4 The test configuration the app reads: `window.__SUNSHINE_TEST_CONFIG__`

Set by the tests before any script of the page runs; absent outside tests. The app MUST read it at
start, and `horizon` again at every horizon computation (the steps may change it while the app
runs).

| Field | Type | Meaning |
| --- | --- | --- |
| `versionName` | `string \| null` | When a string: the version name the build reports (WEB-2, ABOUT-2), replacing the built-in one. |
| `screenReader` | `boolean` | `a screen reader is on`: the app behaves as with a running screen reader (LOC-8: notices stay). Browsers do not report screen readers; this is the only way. |
| `horizon` | `null \| { kind: 'complete'; angle: number; sectors: { from: number; to: number; angle: number }[] } \| { kind: 'incomplete'; lower: number; upper: number }` | Replaces the horizon computation (`the horizon of every location is …`): for every location (the crosshair, every overlay cell, the agreement check), the profile on HOR-1's azimuth grid is complete with `angle` at every azimuth, except inside each sector (from `from` clockwise to `to`, both included, degrees) where it is `angle` of the sector; or incomplete with these bounds at every azimuth. The ground height counts as known, and no elevation tile is read for a horizon. The altitude (ELEV-5) is unchanged. |

## 5 What the page's elements expose

Test ids (UI-49) are `data-testid` attributes. A repeated element carries its id with its 1-based
position. Ids are unique among the elements shown.

Drawn states (UI-54), as attributes of the elements with these test ids, kept up to date with what
is drawn:

| Test id | Attribute | Value |
| --- | --- | --- |
| `time-tape-strip` | `data-steps` | JSON array of `[t, state]` (or `{ "t": t, "state": state }`, further fields ignored) for every step of the selected day in order: `t` the step's instant in epoch ms, `state` one of `sun`, `shade`, `night`, `unknown`, `not computed`. The first step is the selected day's start, which is how the steps know the selected date. |
| `sun-line` | `data-style`, `data-azimuth`, `data-length` | `solid`, `dashed` or `dotted`; the azimuth in degrees (decimal); the length in CSS px (decimal). |
| `sun-state` | `data-state` | `sun`, `shade`, `night`, `unknown` or `not computed` (SUN-6). |
| `position-dot` | `data-state` | `fresh` or `old`. |
| `time-tape-needle` | `data-time` | The instant under the needle, epoch ms (`the time under the needle is …`). |
| `time-tape` | `data-hour-labels` | The texts of the hour ticks' labels over the whole selected day, in order, joined by `, ` (TIME-9), whether or not they are on the screen. |

Other forms the steps read:

- **Icons.** Every icon (UI-37) is an element with `data-icon="<Material Symbols name>"`, e.g.
  `data-icon="expand_more"`, inside (or being) the element it belongs to. Its text, if it is drawn
  from a font ligature, is not part of the visible text; the steps leave out `[data-icon]`
  subtrees. The waiting pulse animates the `opacity` of the icon element or an ancestor inside the
  test id's element, with a CSS or Web Animation whose keyframes hold different opacities; its
  opacity is the product of the computed opacities from the icon element up to the test id's
  element.
- **Visible text.** Read in DOM order from text nodes that are visible, with block boxes, flex and
  grid items and `<br>` as line breaks; values of `input` elements are not part of it.
- **Lines.** `line N of …` and `… is shown on N lines` read the laid-out lines of the element's
  text (by the line boxes of its characters). The debug box is the exception (DEBUG-2): each of its
  value lines is an element with the attribute `data-debug-line`, in order, and `line N` is the
  N-th of those that are displayed.
- **Text fields.** The element with the test id is the `input`/`textarea`, or contains exactly one.
  Its placeholder is the `placeholder` attribute.
- **Dialogs.** `date-dialog` contains exactly one `<input type="date">` and `time-dialog` exactly
  one `<input type="time">`, which hold the dialog's value while it is open; the steps set them
  with Playwright's `fill` (an `input` and a `change` event) and the dialog MUST take the value
  from them (`the user picks the date …`, `the user sets the clock dialog to …`).
- **Sliders.** A slider's value text is the element `<slider id>-value`; while the user drags, it
  MUST follow the thumb (SET-9). The steps drag with the mouse along the slider's box until the
  value text reads the wanted stop, then release at the middle of that stop.
- **Selected, enabled.** A toggle segment, radio option or switch is selected when it (or the
  control inside it) has `aria-checked="true"`, `aria-selected="true"`, `aria-pressed="true"` or
  is a checked `input`. An element is disabled when it is `disabled`, `aria-disabled="true"`,
  inside `inert`, or has `pointer-events: none`.
- **Accessibility.** Names, roles and values are read from Chromium's accessibility tree. Roles:
  `button`, `link`, `switch`, `radiogroup`, `radio`, `slider` (adjustable), `textbox`/`searchbox`,
  `heading`, `img`. The tape's value is its `aria-valuetext`.
- **Accessible actions.** The web has no named accessibility actions. `Earlier` and `Later` are
  offered by an element with role `slider` that takes the focus, and are performed as the keys
  `ArrowLeft` and `ArrowRight` on it (TIME-12, WEB-11). `Zoom in` and `Zoom out` are offered by
  the focusable map with `aria-keyshortcuts` naming `+` and `-`, and are performed as those keys
  (UI-46, WEB-11).
- **Live regions.** An element that is `announced politely` is, or lies inside, an element with
  `aria-live="polite"` (or `role="status"`), and MUST be present in the DOM (it may be hidden)
  whenever the steps ask, so that the live region exists before its text appears.
- **Fonts.** The step reads the computed `font-family` (its first family, e.g.
  `"Atkinson Hyperlegible Next"`, or that name followed by ` Variable`), `font-size` and
  `font-weight` of the element holding the first visible text, and checks with
  `document.fonts.check` that the face is loaded.
- **Touch boxes.** The touch box is the union of the boxes of the element and of its descendants
  that take pointer events, provided a tap at its centre reaches the element (`elementFromPoint`).
  An extended touch target (UI-45) MUST therefore be the element itself (its size or padding) or a
  real child element, not a pseudo-element; parts that do not react to taps, and decorations over
  it, have `pointer-events: none`. A tap step taps the centre of this box.
- **Scrolling.** The element with the test id scrolls (`overflow-y: auto|scroll`), or its first
  descendant that does.

## 6 Stored data (SET-17, MAP-6, SRCH-20, WEB-10)

The app MUST keep its stored data in `localStorage` under these keys, in this form; the steps write
them before a launch (`the stored setting …`, `the device holds …`) and read them
(`… is stored as …`).

| Key | Form |
| --- | --- |
| `sunshine.settings` | JSON object: the setting's label → its value as text, exactly the texts of STEPS.md `the stored setting {string} is {string}`: `Coordinates`, `Keep screen on` (`on`/`off`), `Start at`, `Overlay opacity` (`60 %`), `Shade resolution`, `Sun & shade cell` (`3 pt`), `Sun & shade step` (`15 min`), `Reuse searches for`, `Browsed tiles limit` (kept if found, not offered on the web), `Timings`, `Tiles`, `Day state`, `Agreement check` (`on`/`off`), `Details` (`expanded`/`collapsed`), `First-run hint` (`dismissed`/`not dismissed`). A value of another JSON type, or not allowed, or a whole value that is not JSON, falls back as SET-19 says. |
| `sunshine.lastView` | JSON object `{ "lat": number, "lon": number, "zoom": number }` (DOM-14); without `zoom`, or out of range, it counts as missing. |
| `sunshine.places` | JSON object: the place's key (`N`, `W` or `R` and the OSM id, e.g. `N31664302`) → `{ "feature": <the GeoJSON feature exactly as Photon sent it>, "received": <epoch ms> }`. The app derives the title, type label, place, region, country code, position and area from the feature (SRCH-20). |
| `sunshine.answers` | JSON array of `{ "text": <normalized text>, "lat": <rounded crosshair latitude, number>, "lon": <rounded longitude, number>, "received": <epoch ms>, "keys": [<place keys in Photon's order>] }`. |

Storage faults are simulated in the page, not by the app: `the browser refuses storage for the
site` makes every `localStorage` write throw `QuotaExceededError` (and `indexedDB.open`,
`caches.open` fail); `the saved places cannot be removed` makes every write that would remove an
entry of `sunshine.places` or `sunshine.answers`, and `removeItem`/`clear` of them, throw.

## 7 The simulated device, done by the tests without the app's help

For the app's information; it needs nothing beyond the standard APIs:

- **Online and offline (DOM-29).** `navigator.onLine` and the `online`/`offline` events of
  `window` follow the steps; requests to the servers of NET-3 then fail at once with a network
  error, while the site's own files still load. Read the online state on the main thread.
- **Visibility.** `document.visibilityState`, `document.hidden` and `visibilitychange` follow
  `the app goes to the background` and `… returns to the foreground`.
- **Geolocation (WEB-13).** `navigator.geolocation` and `navigator.permissions.query({ name:
  'geolocation' })` are simulated. A call while access is not decided counts as a shown prompt and
  is answered as arranged (`refused` when nothing is arranged: the error `PERMISSION_DENIED` and
  the state stays `prompt`). Positions arrive only when a step reports one (a new request gets the
  last reported position at once); `location is switched off` gives `POSITION_UNAVAILABLE`.
  `without an accuracy` delivers `coords.accuracy === null`. `getCurrentPosition`'s `timeout` runs
  on the page clock. `the app receives position updates` means a `watchPosition` is active.
- **Screen wake lock (SET-7).** `navigator.wakeLock.request('screen')` is simulated: refused while
  the page is hidden, released when it becomes hidden; `the browser offers no screen wake lock`
  removes `navigator.wakeLock`.
- **Processor cores.** `navigator.hardwareConcurrency` (main thread) is the arranged number.
- **Text spacing (WCAG 1.4.12).** A style element with `!important` rules for line height, letter,
  word and paragraph spacing is added to every document.

## 8 How the waiting steps decide

- `the app settles`: repeatedly, the clock moves to the next timer of the page clock, delayed
  answer of a simulated server or end of a finite CSS animation that is due less than 1 s ahead;
  the step ends when nothing is due within 1 s, `activity().computing` is false and no request of
  the page is in progress except those the simulated servers hold for 1 s or more (or forever),
  three times in a row (25 ms of real time apart). While `activity().held` is true, nothing
  computes and no request is in progress, the clock moves to the next timer however far ahead.
  Fails after 120 s of real time.
- `the Sun & shade day is complete`: as above, and also `activity().backgroundDay` is false and
  `tape-progress` reads `100 %`. 600 s.
- `the agreement check is complete`: as above, and `activity().agreementCheck` is false. 600 s.
- The `within … s` and `after … s` steps move the clock in steps of at most 0.1 s and, after each,
  wait in real time (without moving the clock) until `activity().computing` is false and no
  request is in progress, then read.
- `the interval between two frames stayed at most …`: the page's long animation frames
  (`PerformanceObserver`, type `long-animation-frame`, real time) that overlap the scenario's
  gestures are all at most that long.
