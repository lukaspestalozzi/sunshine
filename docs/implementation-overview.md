# Implementation overview

The parts of each implementation of Sunshine, where they are, and the decisions a user could
notice (GEN-10, GEN-3). Later generations follow the decisions recorded here unless the spec says
otherwise (GEN-3); a generation that cannot follow one reports it.

| Platform | Folder | State | How to install, build, run and test |
| --- | --- | --- | --- |
| Website | `web/` | Version 0.2.0, generated from spec draft 0.12 by the change `web-app` | [`web/README.md`](../web/README.md) |
| Android | `android/` | Not generated yet | |
| iOS | `ios/` | Not generated yet | |

The design behind the website, with the alternatives considered, is
[`openspec/changes/web-app/design.md`](../openspec/changes/web-app/design.md) (D1 to D10; after
the archive under `openspec/changes/archive/`).

## The website

### The stack in ten lines

1. A static site: `index.html`, scripts, fonts, icons and the WebP decoder, all from its own
   origin (SITE-1), built by Vite 8 with `base: './'`, so it runs under any path of GitHub Pages.
2. TypeScript 7 in strict mode, checked with `tsc --noEmit`; Node 22 runs the same `.ts` sources
   for the unit tests and the case runner without a compile step.
3. Preact 11 with signals for the components; the logic is plain TypeScript in `state/` and
   `engine/`, so that unit tests run it without a DOM.
4. The map is our own renderer: raster tiles on a Canvas 2D, the overlay on a second canvas, the
   crosshair, sun line and position dot as SVG above them. No map library (D1).
5. The calculations (sun, terrain, horizon, overlay, search) are our own code in `src/core/`,
   pure functions without a clock or the DOM. The horizon and the overlay's steps run in 1 to 3
   module workers; the crosshair's altitude, the sun's position and events, the sun periods and
   the search's matching run on the main thread.
6. Terrain tiles are decoded by libwebp compiled to WebAssembly (`@jsquash/webp`), the same
   decoder in the workers, the case runner and the timing tests, so all three agree bit for bit.
7. Settings in `localStorage` (read before the first frame), saved places and answers in
   IndexedDB; tiles only in memory and in the browser's HTTP cache.
8. Atkinson Hyperlegible Next and Mono as bundled fonts, with Noto Sans for the marks `′` and `″`
   only (decision 12); Material Symbols Rounded as inlined SVG.
9. Tests: `node --test` for unit tests, our own case runner (QA-4), Playwright Test 1.63 with our
   own thin Gherkin runner for the scenarios of `openspec/specs/` (QA-1); Biome for lint and format.
10. CI on GitHub Actions: fast jobs on every push, six duration-weighted scenario shards and a
    serial timing job for pull requests and `main`, the job `web-pages` that publishes `main`, and
    the job `web-targeted` that runs one rule, scenario, capability or case by hand (DX-2).

### The module map

Layers, from the bottom; a layer imports code only from those above it in this list (some take
only types from a layer below, mostly `app/context.ts`), and the boundary check
(`web/scripts/check-boundaries.mjs`, part of `pnpm --dir web lint`, which holds the exact table)
fails on any other import. The full table, with each module's owner and interface, is design D3.

| Folder under `web/src/` | What is there |
| --- | --- |
| `core/` | Pure calculations: Web Mercator, limits, distances and LV95 (`earth.ts`); coordinate formats and their parsing (`coords.ts`, `coords-parse.ts`); time zones, days, steps and clock formats (`time.ts`); the sun (`sun.ts`); Terrarium decoding and the WebP decoder (`terrarium.ts`, `webp.ts`); terrain tiles, fallbacks and altitude (`terrain.ts`); the horizon (`horizon.ts`); a point's state, sun periods and day steps (`sunshine.ts`); the overlay grid and cells (`overlay.ts`); the search's normalisation, merging and distance text (`search.ts`); the shared types (`types.ts`). |
| `platform/` | The seam (below): clocks, timers, frames, network, workers, storage and the browser's state. `testing.ts` is the fake platform for unit tests. |
| `testhook/` | The hook `window.__sunshine` that the scenario harness reads (`contract.ts`, `install.ts`). |
| `data/` | The request scheduler with NETW-4's limits, windows, timeouts, retries and pauses (`scheduler.ts`); online and offline (`connectivity.ts`); elevation tiles (`elevation.ts`); map tiles (`maptiles.ts`); the Photon client (`photon.ts`); settings and kept state (`settings-format.ts`, `settings.ts`); saved places and answers (`places-format.ts`, `places.ts`); the tiles' addresses (`tile-url.ts`). |
| `engine/` | The workers' jobs and protocol (`compute-api.ts`, `compute-worker.ts`, `compute-client.ts`); the crosshair's altitude, horizon, periods and strip (`point-altitude.ts`, `point.ts`); the overlay's days, steps, kept days and reuse (`overlay-engine.ts`); the debug box's numbers (`stats.ts`); the agreement check (`agreement.ts`); the works of the timing tests (`works*.ts`). |
| `state/` | Pages, dialogs and history (`router.ts`); the camera and its motions (`camera.ts`); the selected time and day (`selection.ts`); location (`location.ts`); search (`search.ts`); the screen wake lock (`wake-lock.ts`). |
| `ui/` | One component per element: `look/` (tokens, type, fonts, icons, buttons, dialogs, switches, sliders), `map/` (map view, gestures, keys, crosshair, overlay, sun line, position dot), `chrome/` (the floating elements, their layout, notices, debug box), `panel/` (information panel, chips, dialogs, time tape, details), `pages/` (Settings, Custom resolution, About, licences, Search). `App.tsx` is the shell. |
| `app/` | The app's services (`context.ts`) and the order in which they are built (`compose.ts`). |
| `main.ts`, `worker.ts` | The page's entry (it creates the platform, composes the app and mounts it) and the workers' entry. |

The tests are beside their modules (`*.test.ts`); the scenario harness, the step definitions,
the case runner and the self-test are under `web/tests/`, the check scripts under `web/scripts/`
(`web/README.md`, "What is where").

### The seam

Every effect that a test must control goes through one object, `Platform`
(`web/src/platform/types.ts`), which `createPlatform()` in `src/main.ts` builds once:

| Member | What it gives |
| --- | --- |
| `clock` | The time (`now`), timers (`setTimeout`-like, cancellable), `animate` for motions, and a stopwatch for the app's own durations. |
| `busy` | `begin(label)` and `during(label, promise)`: the app's own work is counted, so that "idle" can be decided. |
| `frames` | The next animation frame. |
| `net` | `fetch` of bytes, text or JSON, with an abort signal; no other code calls `fetch`. |
| `workers` | The number of cores and the start of a compute worker. |
| `kv`, `db` | `localStorage` and IndexedDB, each able to say that it is not available. |
| `env` | The window's size and insets, the language, the theme, reduced motion, text size, visibility, online state, position, wake lock and history. |
| `seed` | Only when the scenario harness opened the page: what the scenario set before the launch. |

Two clocks implement `clock`. A page opened by a user gets the system clock. A page opened by
the scenario harness (which sets `window.__sunshineHarness` before any script) gets the simulated
clock S of `openspec/STEPS.md` section 5: nothing in the future happens by itself; the harness
moves S with the hook's `advance`, which stops at every instant that has something due, at a
request that starts and at the instant a simulated answer is due, and `settle` says whether the
page is idle and names what is still busy. Every wait, age, window and timeout of the app runs on
`clock`, so it runs on S under test (QA-6); only the app's own work takes real time.

What the seam keeps out: no file outside `src/platform/` names `window`, `globalThis`, `self`,
`navigator`, `fetch`, timers, animation frames, `Date.now`, `performance`, `localStorage`,
`indexedDB`, `caches`, `Math.random`, `Intl` or `new Worker`, with these exceptions: `Intl` in
`core/time.ts`; `new Worker` in `src/main.ts`, which starts the workers; `self` and `performance`
in `src/worker.ts`, the workers' entry, which times their own work. `document` is used only in
`ui/` and `src/main.ts`, so `core/` and the workers use neither the DOM nor `Intl` (apart from
`core/time.ts`). The boundary check enforces it line by line. The workers only compute: they
never fetch, never read the app's clock and never set a timer; the main thread fetches and
transfers the bytes.

The hook `window.__sunshine` (`src/testhook/`) exists only with the harness's seed. It gives the
harness the camera, the frames drawn with their tiles, the computations, the readable states of
`openspec/STEPS.md` 4.6, the works of the timing tests and the clock's controls. The readable
states and icon names are rendered only under the hook's switch; the test ids are always there
(LOOK-6).

### Decisions a user could notice (GEN-3)

Each row is a detail the spec leaves to the agent, or a reading of a gap (GEN-6) that changes
what a user sees. "D8" and "D9" are the sections of the design; "pkg" is the work package that
took the decision. The gaps that go to the product owner are also in the generation report.

| # | Decision | Rule | Source |
| --- | --- | --- | --- |
| 1 | The version is `0.2.0`; About shows `Sunshine 0.2.0`. | CFG-3 | D8 1 |
| 2 | Layout: **compact** when the window is narrower than 600 pt and taller than wide, otherwise **wide**. Margins to the safe area and between floating elements 8 pt. Wide: the controls in a left column and the information panel in a right column, each at most 344 pt wide and at least 8 pt from the crosshair's clear box (its box plus 24 pt on each side). A window lower than 400 pt is "very low". | VIEW-10, VIEW-11 | D8 2 |
| 3 | A position is fresh for 30 s. | POS-4 | D8 3 |
| 4 | The search waits 300 ms after the last keystroke. | FIND-2 | D8 4 |
| 5 | Two results of the same name within 300 m are one. | FIND-4 | D8 5 |
| 6 | Motions: a move of the camera to a place 300 ms, a zoom step (double tap, wheel notch, `+`, `-`) 200 ms, a fling of the map or the tape at most 500 ms; with reduced motion each happens at once. The camera is at rest 200 ms after its last move. | LOOK-4, VIEW-8 | D8 6 |
| 7 | A second tap within 250 ms and 24 pt of the first is a double tap; a single tap acts when that window has passed. | VIEW-6, SITE-4 | D8 7 |
| 8 | The date dialog is the app's own: a heading with month and year, buttons to the month before and after, a `Year` list of the years 2000 to 2100, a grid of day buttons, and `OK` and `Cancel`; days outside 2000-01-01 to 2100-12-31 are disabled. The clock dialog is the app's own, with two lists, hours `00` to `23` and minutes `00` to `59`, and `OK` and `Cancel`. | INFO-4, SITE-4 | D8 8 |
| 9 | `Open-source licences` opens a dialog with the list, not a page. | CFG-3, VIEW-1 | D8 9 |
| 10 | Keyboard and assistive actions: the map is a focusable `Map` (`role="application"`) with `Zoom in` (`+`), `Zoom out` (`-`) and panning with the arrow keys; the time tape is a slider `Timeline` whose value text is the selected time, with `Earlier` (Left) and `Later` (Right). Each element names its keys in its accessible description. | LOOK-5, SITE-4 | D8 10 |
| 11 | The overlay's cells lie on a lattice fixed to the world at the view's zoom; the hatching of unknown cells is 2 pt of Hatch in every 8 pt at 45°, the same on the map, in the legend and on the tape's strip. | OVL-3, LOOK-3 | D8 11 |
| 12 | The two marks `′` and `″` of coordinates are drawn from Noto Sans, bundled as a face of the same family for these two characters only: Atkinson Hyperlegible Next has no glyph for them. Reported as a contradiction of the spec with the font. | LOOK-2, EARTH-5 | D8 13, D9 gap 1 |
| 13 | The calculation workers: half the cores the browser reports, 1 to 3. | SITE-3 | D8 14 |
| 14 | Texts the spec gives only by their meaning: the first-run hint is a card labelled `Getting started`; an overlay step that could not be computed shows `Sun and shade could not be computed.`; the legend is labelled `Legend`; a failed load of the licence notices shows `The licence notices could not be loaded.`; the panel is the region `Sun information`; the dialogs are titled `Select date` and `Select time`, the month buttons `Previous month` and `Next month`. | GEN-3, STATE-1 | D8 12 (each element's owner) |
| 15 | The debug box's lines, in CFG-4's groups and order: `Horizon`, `Sun periods`, `Overlay`, `Whole day` (whole ms, tenths below 10 ms); `Overlay tiles` and `Horizon tiles` as `network <n>, storage <n>, memory <n>, unavailable <n>`, `Memory: <x.x> MiB in <n> elevation tiles` (only elevation tiles held in memory count); `Steps ready` (`<n> of <n>`), `Cell and step`, `Area and zoom`, `Reused cells` (%), `Kept days`; `Agreement`. While the box is cut to fewer lines, the lines without a value yet give way first; with room, CFG-4's order holds. | CFG-4, VIEW-11 | pkgs 20, 29, 33 |
| 16 | The crosshair's altitude is fetched (its zoom-12 elevation tile) also while the details are collapsed. | INFO-1, NETW-3 | pkg 30 |
| 17 | The state badge may show `Sun` or `Shade` before the headline's periods are ready: the app first traces the horizon in the sun's direction alone. Elevation tiles are requested in the order: altitude, the state in the sun's direction, the whole horizon, the overlay. | LIGHT-1, INFO-7 | pkg 34 |
| 18 | On a day without daylight (polar night) the whole horizon is not computed; the strip and periods follow the sun, which is down all day. | SKY-4, LIGHT-2 | fix p36 |
| 19 | The time tape hides an hour label that would be cut by the tape's edge; its tick stays. | LOOK-5, VIEW-11 | pkg 31 |
| 20 | Panel at large text: the date, time and `Now` chips stay 48 pt targets whose padding does not grow with the text; the location button is 48 pt at 100 % text and 64 pt at 200 %; the headline flows after the badge and wraps under it; the panel's side margins are 12 pt at 100 % and 8 pt at 200 %. | LOOK-5, INFO-8, SITE-6 | pkg 31 |
| 21 | The slowed notice shows while a request has been held back by a 10 s or 60 min window of NETW-4 for 2 s or longer; the concurrency limits and a server's pause do not show it. | STATE-2, NETW-4 | D9 gap 6 |
| 22 | A server answering 429 or 503 with a `Retry-After` that the page can read is paused until the time it gives; a 429 without one pauses it for 5 s, a 503 without one does not pause it. A cross-origin `Retry-After` is readable only where the server exposes it, so on the web it is mostly absent. | NETW-9 | D9 gap 7 |
| 23 | A failed map tile is Fog until its retry succeeds, also where a tile of a lower zoom is loaded: no stand-in is drawn. | NETW-6, VIEW-6 | D9 gap 4 |
| 24 | Raw and decoded tiles are kept in memory while the page lives, each within a bound, the least recently used first out: raw elevation tiles up to 128 MiB, 256 map tiles beyond those the view needs, 128 decoded elevation tiles in each worker and 16 for the altitude. Across visits only the browser's HTTP cache keeps them. | NETW-5 | D9 gap 5 |
| 25 | Location switched off on the device reaches the website as "position unavailable", with its notice. | POS-2, POS-3 | D9 gap 9 |
| 26 | `robots.txt` lies in the site's folder; on a project page of GitHub Pages it is not at the host's root, so it applies only where the host serves it there. The page carries `noindex, nofollow` in any case. | SITE-1 | D7 |
| 27 | The `Start at` choices are listed as `Last view`, `My location`, `Alps overview` (CFG-1's order; VIEW-9 lists another). | CFG-1 | findings (writers) |
| 28 | A position that arrives while the location button waits makes the button ready but does not move the map. | POS-1 | findings (writers) |
| 29 | `No places found` is not shown while a request runs, nor online below 3 characters. An empty answer replaces the saved matches shown. | FIND-3, FIND-4 | findings (writers) |
| 30 | Below zoom 11 the previous overlay is removed at once. | OVL-2, OVL-6 | findings (writers) |
| 31 | `Keep screen on` holds only while the map screen is shown and visible: not while a page that replaces it (Settings, Search, Custom resolution) is open. | CFG-2 | findings (writers) |
| 32 | Each attribution line in About is one link. | CFG-3 | findings (writers) |
| 33 | The map's focus ring is drawn above the map's layers. | SITE-4 | pkg 34 |
| 34 | A search result's area is shown at the largest zoom, fractional, at which it fits the whole map view, without padding. A decimal coordinate typed with `°` is recognised. | FIND-7, FIND-6 | findings (checkers c6) |
| 35 | A stored last view at a zoom the map does not have (such as 25) is invalid: the app starts at the Alps overview. A last known position of the device from before the launch shows no dot. | VIEW-9, POS-4 | findings (writers) |
| 36 | The website writes no timing records of its own beyond the debug box: the timing records of the manual checks (BUDGET-2 to BUDGET-4, BUDGET-7) are the browser's own performance recording (Chromium's DevTools Performance panel, Safari's Web Inspector Timelines), which names the website's functions through the source maps of the build. How to run the checks: `web/README.md`, "The manual checks". | BUDGET-2, CFG-4 | review fix (R7) |
