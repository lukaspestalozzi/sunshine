# Website architecture (web generation 2)

The design of the website in `web/`, decided before any app code (spec 9.3) under PROJ-4 and
PROJ-13, from `spec/SPEC.md` draft 0.10, `openspec/STEPS.md` 1.0, `spec/cases/README.md` and the case
engine in `web/test/cases/`. Spike numbers: scratch spikes (not committed) on the generation's
4-core 2.1 GHz Xeon VM, taken as the class of the CI machine.

## 0 Decisions at a glance

| # | Decision | Section |
| --- | --- | --- |
| 1 | `src/core` is environment-free TypeScript (no DOM, timers, fetch, Date.now); the case runner, the unit tests and the workers call it directly | 1 |
| 2 | Elevation tiles are decoded by libwebp compiled to WASM, `@jsquash/webp` 1.5.0 (Apache-2.0), in Node, workers and the page alike | 2 |
| 3 | Own map renderer: one canvas 2D for tiles, one for the overlay, one SVG for marks; own camera and gestures; no map library | 3 |
| 4 | One app clock S (a port); the e2e build swaps every port that touches time, network, location, visibility, zone and wake lock for a simulation inside the page | 4 |
| 5 | Workers never wait and never do I/O: all timers and HTTP live on the main thread, so S needs no worker plumbing | 4, 6 |
| 6 | Test seam: `window.__sunshineTest` (contract 1), only in the `e2e` build, which a production build cannot contain (module alias, not a flag) | 5 |
| 7 | Two engine workers with fixed roles: foreground (horizon, selected-time overlay, images) and background (rest of the day, agreement check) | 6 |
| 8 | Overlay: the convex-hull directional sweep of C.3, packed 2-bit grids, north-up Mercator images at 1 px per pt | 7 |
| 9 | Settings in one `localStorage` document; saved places and answers in IndexedDB; geolocation through the Permissions API | 8 |
| 10 | Preact 11.2.0 + @preact/signals 2.11.4 for the DOM; Vite 8.4.0; Playwright 1.65.1 + playwright-bdd 9.2.1 on Chromium 159.0.8154.6 | 9 |

## 1 Module layout of `web/src/`

```
src/core/        pure: imports only core/; no globals but Math, Intl (explicit zones), typed arrays
  ports/         dem-tile-source.ts (exists), height-field.ts, webp-decoder.ts (types only)
  geo/           sphere (DOM-3: haversine distance, initial bearing, destination), line-of-sight (HOR-3: the drop
                 d²·(1 − k)/(2R), k = 0.13), mercator (DOM-6/8 pixels, tile keys, wrap, DOM-2), map-scale (DOM-5
                 metres and degrees per pt), visible-area (DOM-13), lv95 (MAP-10, SRCH-24, DOM-1 area),
                 coord-format (MAP-10), coord-parse (SRCH-22/23, SRCH-25 title)
  time/          instant (epoch ms, unit constants), zone (instant ↔ wall clock in an explicit zone via
                 Intl.formatToParts, DOM-16 gaps and repeats), day (dates, DOM-17 window, DOM-19 steps, TIME-12
                 Earlier/Later, TIME-13 rounding), text (DOM-18 offsets, DOM-33 minutes of the wall clock, TIME-2)
  sun/           noaa (DOM-20, no ΔT), refraction (DOM-21/22), thresholds (DOM-23), position (`sunPosition(at,
                 lat, lon)` → azimuth, geometric and apparent elevation, upper edge), crossings (monotonic pieces
                 cut at the extrema, roots bisected to 1 ms), events (SUN-4/5), text (SUN-8)
                 Each of geo/, time/ and sun/ has an index.ts: the API the other folders import, not the files
  elevation/     terrarium (DOM-8, ELEV-2), dem-heights (§2), tile-grid (bilinear at pixel centres over ≤ 4 tiles,
                 columns wrapped; the tiles a pixel box reads), elevation (ElevationService: decoded LRU, in-flight
                 sharing, every read reported, ELEV-4 parent resampling, ELEV-6), dem-field (one computation's
                 HeightField over the service), ground (the DOM-8 ground height through a HeightField)
  horizon/       height-bound (DOM-25), reach (the steepest slope that terrain up to H can show beyond a distance),
                 profile (HOR-1 0.25° grid; DOM-25 between grid azimuths), trace (HOR-2..7: bands, exact early
                 termination, gaps; any set of observers and azimuths, so also the 2-azimuth check of B.7),
                 sun-envelope (the sun's upper edges per 0.25° bin over all dates), horizon (a location's
                 profile: ground, eye, rays, HOR-5's early stop where the sun cannot tell)
  sunshine/      state (DOM-26, PSUN-2), periods (PSUN-6/7), strip (TIME-14/15 from a profile or a day)
  overlay/       resolution (SHADE-1 presets), frame (the sun frame of §7), grid (SHADE-1 cells per line), hull
                 (upper hull of g = h − c·s² and its tangents), step (one instant: plan, tiles, height bounds,
                 SHADE-5 night, upwind cut, bands, sweep), agreement (the SHADE-6 check by the point tracer),
                 packed (2-bit states), image (a step's north-up Mercator RGBA picture from its layers), day
                 (a day's steps and results, kept days, SHADE-14 reuse: which kept days, which layers), check
                 (DEBUG-7: the cells of a shown step to compare, at random over its area)
  search/        text (SRCH-8 normalized text, SRCH-18 folding and matching), photon (SRCH-8 request, SRCH-11
                 answer), entries (SRCH-12..17, SRCH-19, SRCH-25), saved-index (SRCH-19/21 in memory), fit-zoom (SRCH-28)
  settings/      schema (SET-5 table, SET-19 validation, DOM-14 last view), codec (the stored document), labels
                 (the Settings page's labels and values, also the seed rows of step 33)
  location/      button (LOC-2/3: the button's states and the table of a tap), freshness (LOC-12, D10: age
                 on S, standing still while hidden), throttle (LOC-15, D34)
  text/          numbers (DOM-32/33: exact rounding of the decimal a number stands for, in BigInt; SRCH-15
                 distances), panel and debug texts, attribution (ABOUT-1's lines with their links, the one
                 source of the card, the hint and the About section)
src/engine/      engine.ts createEngine({ elevation } or { heights }): horizon, overlay steps, agreement cells;
                 webp.ts (jsquash); protocol.ts (jobs, tile RPC); overlay-job.ts (the `overlay-step` job: packed
                 states, transferred). In a worker in the app, in-process in tests and the case runner
src/ports/       index.ts (Ports), clock, work, transport, device (connectivity, visibility, wake lock, platform,
                 window history), geolocation, storage, overrides (horizon, sun), probe (the e2e records);
                 places-idb.ts (the IndexedDB places store over an IDBFactory, used by both builds);
                 browser/ = the real ones, the only code that may touch Date.now, setTimeout, fetch, navigator.*,
                 localStorage, indexedDB, visibilityState, history
src/services/    main thread, environment-free given Ports (unit-tested in Node with fakes)
  net/           network (NET-5 in progress, WEB-22 windows, NET-11 pauses, NET-6 timeouts on S, NET-9, held and
                 dropped requests, slowed signal), servers (NET-3 hosts and limits), start-windows (WEB-22),
                 retry-after (NET-11), retry (NET-10 back-off and failure memory)
  tiles/         dem-bytes (DemTileSource for main and workers: in-flight sharing NET-4, held bytes, 404 records,
                 NET-10 failure memory per need epoch), map-tiles (needed set, back-off NET-10, MAP-11),
                 webp-decoder (the package's libwebp, its wasm a file of the site, decoding held as work;
                 a failed load of the module is not kept, D66)
  workers/       host (one engine worker: jobs by priority, cancellation, tile RPC; F and B are two hosts),
                 engine.worker.ts (the engine on RPC tiles; job `horizon`, with HOR-5's early stop for the
                 app's own sun and without it while a test sun is active), jobs (the job kinds and
                 their arguments), start (`new Worker` of it)
  storage/       settings-store (SET-17..19)
  overlay/       day-manager (SHADE-7, SHADE-11..15: which day, which step next on which worker, what is shown,
                 the notice), worker-env (its steps as `overlay-step` jobs on B), pictures (the shown steps'
                 pictures as `overlay-picture` jobs on B, beside its running job, D77), works (the timing
                 works of the overlay, STEPS 6.16)
  search/        saved-search (SRCH-20/21/29, WEB-10: the places store and the index in memory), search-session
                 (SRCH-5/6/17/21: one opening of the Search page, its pause, request and notices)
  debug/         records (DEBUG-3: one signal per debug value; each part records its own, the debug box reads)
src/app/         state (signals) and controllers: app.ts (the launch's state, UI-8, SET-17), start.tsx (mounts it,
                 hands the shell's handles to the probe), navigation (UI-2, WEB-9), camera (view arithmetic: pan,
                 zoom about a point, limits, projection, MAP-5 start view), map (size, rest DOM-12, user moves
                 MAP-5, overlay painter slot),
                 attribution (the top card: MAP-14, ABOUT-1, UI-50), time (the selected time: DOM-16/17,
                 TIME-4..7, TIME-12/13, every change to the probe), sun (SUN-1/4 at the crosshair, the synthetic
                 sun), point (the crosshair's altitude ELEV-7/8/11 at every move, its horizon HOR-10 at rest
                 with 16 kept complete profiles, state, headline, strip TIME-14..17; the terrain behind the
                 `PointTerrain` interface; `cameraMoving` is `!map.atRest`), point-states (SUN-6 badge, SUN-9
                 line, TIME-14 night), terrain (the adapter to the terrain core: altitude on the main thread,
                 horizon in F, an injected horizon, needs `<purpose>#<epoch>` of the host's jobs; the debug
                 lines of the horizon and the sun periods), tile-ledger (where a horizon's tiles came from,
                 DEBUG-5), tile-memory (DEBUG-5's `Memory`, summed over the parts that keep tiles),
                 works (the timing works; the overlay's from services/overlay/works), sun-shade (the
                 day manager fed by the app's signals: toggle, camera at rest, map size, selected time,
                 resolution, network; its debug values and the day under the crosshair, TIME-15),
                 agreement-check (DEBUG-7: when a shown step is checked, abandoned, reported), search (the
                 launch's saved places, sessions, choosing SRCH-27/28 by
                 `map.jumpTo`, a move by the user for MAP-5), keep-screen-on (SET-7), coordinates (SET-6
                 format of the pill), location (3.9, WEB-13: access, asking, the request for positions, the
                 fix, the notices; section 8)
src/ui/          App.tsx (map screen and page stack), scheduling (Preact effects as work), shell/ (map screen and
                 its slots, layout-controller, Settings button and map notice, top card), map/ (MapView,
                 tile-grid, renderer, gestures, interaction: wheel and keys, overlay-painter: the shown step's
                 picture, made on B, placed on the terrain), overlay/ (toggle, status card), panel/ (SunPanel: badge, headline, footer, details; panel.css), time/ (the date/time row and
                 its two dialogs; the tape: geometry, motion of the fling, strip-paint on a canvas, TimeTape),
                 sun-line/ (SunLine, a mark of the map after the position marks, and its length, UI-16),
                 pages/ (frame; re-exports the pages), search/ (pill, Search page), settings/ (Settings and
                 Custom resolution pages, choice dialog, About), debug/ (debug box), location/ (location
                 button, position marks, location notice), layout (UI-13/14/17 arithmetic), motion
                 (real-time motions on rAF), icons/,
                 styles.css (UI-33 tokens, safe-area insets)
src/main.ts      imports fonts and styles, `startApp(await createPorts())`: reads settings synchronously, builds
                 services from `#ports`, mounts the map screen
scripts/         check-build.ts (the build check of §9), third-party-licenses.ts and notices/ (the notice
                 file of the shipped packages, §9)
test/cases/      the case engine (exists) and kinds/ adapters calling core/ and engine/
test/unit/       Vitest unit and property tests (fast-check; fake-indexeddb for the places store)
src/e2e/         test-api.ts: the test seam contract (§5), types and constants only
test/world/      e2e only, trust-critical with the definitions: sim-clock, idle (work tracker, STEPS 5.2/5.4),
                 rules (6.2), sim-servers, http-cache (RFC 9111 on S), wire (the Chromium model of §4),
                 sim-transport (request log), sim-geolocation, sim-device, storage-world (fault layers, seed),
                 records (the probe), install.ts (the e2e `#ports`, implementing src/e2e/test-api.ts)
test/support/    webp-node.ts (the Node decoder of §2), b6-terrain.ts (B.6 terrain as a HeightField; trust-critical,
                 as it defines what the synthetic cases see)
test/bdd/        trust-critical: steps/ (the definitions of STEPS.md section 6, by its groups), support/ (the
                 scenario's world in Node, parameter types, page helpers, tile bodies, static server,
                 reporter), unit/ (unit tests of the helpers and of the coverage of section 6)
```

**Rules.** `core` imports only `core`; `engine` imports `core`; `services` import `core`, `engine/protocol`
and `ports` (interfaces); `ui` and `app` never call browser APIs that `ports` covers. Enforced by
ESLint `no-restricted-imports` per folder and `no-restricted-globals`/`-properties` (Date.now,
`new Date()` without argument, local-time Date getters, setTimeout, setInterval, fetch,
navigator.geolocation/permissions/onLine/wakeLock, localStorage, indexedDB, visibilityState,
`resolvedOptions().timeZone`) outside `ports/browser/`. `requestAnimationFrame` and
`performance.now` only in `ui/motion.ts`, `ui/map/renderer.ts`, `ui/time/tape-motion.ts` (the tape's
fling) and engine timing.
ESLint's own rule `layers/imports` enforces the import rules; `#ports` is imported by `main.ts`
alone. *Rejected:* a services-first layout where calculations read tiles or time themselves (the
case runner could not call them without the browser); one package per area (no gain at this size).

**Shell (UI-2, UI-8, WEB-9).** Every page load is a launch on the map screen: `navigation` replaces
the current history entry with `{ sunshine: <launch id>, stack: [] }` and pushes one entry per page
opened (`Settings` and `Search` from the map screen, `Custom resolution` from `Settings`). Back,
the page's arrow and the platform's back alike, is `history.back()`; the page closes on `popstate`,
and the arrow holds the work token `navigation: back` until then. An entry of an earlier page load
(another launch id) counts as the map screen; reached while the map screen is shown, the history
goes on back past it, and a forward move to a page is undone (D60). Escape closes the top page
unless a dialog is open. A page that opens takes the focus on its title, and a screen shown again
gives it back to the element that last had it (`ui/pages/screen-focus.ts`, D61). The map screen
stays mounted under the pages (`hidden`), so its state survives a page. Leaving the map screen for
a page, the page becoming hidden and every rest of the camera after a move store the last view
(MAP-6, D23).

**What the case runner calls** (README section 3; "the same code the app uses"). Each adapter
builds a fresh `ElevationService` or `createEngine` per case with `ctx.tiles.source` (README 2.4),
the Node WASM decoder of §2, and for synthetic terrain `heights: () => b6Field(anchor, input.terrain)`:

| Kind | Code |
| --- | --- |
| `sun-position`, `sun-events`, `day-steps` | `core/sun` `sunPosition`, `sunEvents` on `core/time` `dayWindow(date, zone)`, and `stepCount` |
| `sun-periods`, `point-state` | `engine.horizon` (dem or synthetic terrain) or `core/horizon/profile.uniform(horizon_deg)`, then `core/sunshine` periods or state, with `core/sun` or the synthetic sun |
| `terrarium-decode`, `height-bound` | `core/elevation/terrarium.heightOf`, `core/horizon/height-bound` |
| `elevation` | `ElevationService.heightAt` and `tilesFor` (dem; synthetic tiles through a decoded-tile source); `samples` by `heightsFromRgba` and `pixelHeight`; the fractions from `globalPixel` |
| `horizon` | `engine.horizon(at, { azimuths })`; `eye_m` from its result (HOR-2) |
| `overlay` | `engine.overlayStep` (all lines, one thread) → cells with sample points and states; `min_point_agreement_percent` by `engine.agreementCells` (2-azimuth tracer, B.7) |
| `map-scale`, LV95 kinds, `coordinate-text`, `coordinate-search`, `distance` | `core/geo` `metresPerPt`, `wgs84ToLv95`/`lv95ToWgs84`/`inLv95Area`, `coordinatesText`, `recogniseCoordinates`, `distanceM` |

The engine samples ground heights through `core/ports/height-field.ts`
(`sampler(zoom).at(gx, gy)` in global pixel coordinates, `NaN` = missing); the DEM implements it
with tiles, `b6Field` analytically. The tracers are the same code either way (TEST-4 allows
replacing the elevation source).

## 2 WebP elevation tiles (ELEV-2, WEB-7)

**Decision.** `@jsquash/webp@1.5.0` (Apache-2.0; libwebp 1.1.0 compiled by Emscripten,
decode-only `codec/dec/webp_dec.wasm`, 137 960 bytes, 50 KB gzip). `core/ports/webp-decoder.ts`
declares `WebpDecoder = (bytes: Uint8Array) => Promise<Rgba | null>`, which `ElevationService` takes
by injection; `engine/webp.ts` `createWebpDecoder(module: WebAssembly.Module)` wraps jsquash's
`init(module)` + `decode`, for the page, the workers and Node alike. libwebp's RGBA output is the
stored samples: no colour management (it applies no ICC profile), no premultiplication (the tiles
are opaque), no resampling (the tile's own 512 px). Only the loading differs by environment:
in the browser the page and each worker load `webp_dec.wasm` (a file of the site, emitted beside the
scripts) through the package's own loader, each once (the browser's HTTP cache usually answers all
but the first; an earlier text here said the page compiled it once for the workers, which no code
does); a load that failed is not kept, so the next tile loads the module again (D66); Node compiles
`readFileSync(require.resolve(...))` (`test/support/webp-node.ts`).
RGBA → heights in `core/elevation/terrarium.ts`: exact colour values, alpha ignored, undecodable
when not 512 × 512 or any height outside −1000 … 15 383.5 m (ELEV-2).

**Spike (all 1057 pinned tiles, `spec/testdata/mapterhorn/`).**

| Check | Result |
| --- | --- |
| Node 22.23.5, jsquash | every tile 512 × 512, alpha 255 everywhere, heights −26 … 4795 m; median 7.2 ms/tile, p95 9.1, max 16.7 |
| Second libwebp build, `@cwasm/webp@0.1.5` | byte-identical RGBA on all 1057 tiles; median 10.0 ms |
| Chromium 159.0.8154.6 (rev 1255), Vite 8.4.0, module worker, 40 tiles | median 7.2–7.4 ms/tile; compile + instantiate 10–15 ms; identical to Node |
| Browser decoder: `createImageBitmap(blob, {colorSpaceConversion:'none', premultiplyAlpha:'none'})` + OffscreenCanvas `getImageData` | identical on these tiles, 7.7–8.4 ms |
| `vite build` (dev server too) | wasm emitted once as a hashed asset, worker chunk 19 KB, works from `dist/` |
| Vitest 5.1.1 (forks), the same app module | identical checksums |
| Blue channel | zooms 10–13 in 1/4 m steps (B ∈ {0, 64, 128, 192}), zoom 14 in 1/8 m steps (B multiple of 32) |

**Storage of decoded heights** (`dem-heights.ts`): per tile, `u16` values with a per-tile `base`
and power-of-two `step` (exact: every real tile fits, 512 KiB); a tile that does not fit exactly
(synthetic test tiles with 1/256 m values) is kept as `Float32Array` (exact for every Terrarium
value, 1 MiB). Samplers read `base + step × v`. C.2's fixed 0.25 m steps would be inexact at zoom 14.

*Rejected:* the browser's canvas decoder (Node has none, so the case runner would decode with other
code; fingerprinting protection — Safari's advanced protection, Firefox `resistFingerprinting`,
Brave — adds noise to canvas readback, corrupting heights silently); `wasm-webp` 0.1.0 (482 KB with
the encoder, one release); `@cwasm/webp` (CommonJS, reads its wasm with `fs`); an own VP8L decoder
(≈ 700 lines of codec, no gain). Risk: libwebp 1.1.0 predates the fix of CVE-2023-4863 (VP8L
Huffman tables); an overflow stays in WASM memory, input comes only from `tiles.mapterhorn.com`, the
output is range-checked; a later change may rebuild the decoder from a current libwebp.

## 3 Map rendering (3.1, 4.2, WEB-11, PERF-2)

**Decision: own renderer** in `ui/map/`, three stacked layers inside `#map` (UI-11):

1. `canvas` tiles: Fog background (UI-34); OpenTopoMap tiles of tile zoom `min(17, ⌊z + 1 + 0.5⌋)`
   (DOM-7), each drawn 256 px scaled by `2^(z − (n − 1))` at device-pixel-snapped rects; only the
   tiles that intersect the map are requested (no prefetch: WEB-22's 150 starts cover a 3584 × 2410 pt
   window exactly), nearest first, and a waiting request of a tile that left the view is dropped
   unsent; a loading tile that never failed shows its nearest loaded ancestor (≤ 5 levels) enlarged;
   a failed tile stays Fog, also while retried (MAP-11, D16). `services/tiles/map-tiles.ts` keeps the
   needed set and the decoded images (LRU, needed + 192), `ui/map/renderer.ts` draws one frame per rAF
   while a work token `map: frame` is held, and records it (`map.frames`: camera, tiles with their
   bounds, colour histogram of tiles + overlay at its opacity) only when the probe is active.
2. `canvas#overlay-layer`: shown only while `Sun & shade` is selected; the overlay feature registers
   a painter in `app.map.overlayPainter` (`(ctx, view, size, pixelRatio) => void`, the canvas cleared
   and sized to the map) and calls `app.map.invalidate()` when its content changes; opacity is the
   element's CSS `opacity` (SET-9). Images are opaque Shade/Hatch on transparent, nearest (SHADE-8).
3. marks (`MapView`'s `marks` prop, `div.map-marks`), in this order: accuracy circle
   `#position-accuracy` (an SVG circle in a layer of the map's size, D37), dot `#position-dot`, sun
   line `#sun-line`, then the crosshair `#crosshair` (SVG 32 × 32, Ink 3 pt on a 6 pt Paper edge, D26).
   A focus ring (UI-38) is drawn inside the edges of the map's visible part: in the compact layout its
   bottom runs along the docked panel's top (`--map-covered-bottom`), so it shows on all four sides
   (WEB-11).
   The sun line is `ui/sun-line/SunLine.tsx`, given as a mark by the map screen: 30 % of the map's
   shorter side, shortened to end before the visible bounds of the floating elements
   (`data-visible-bounds` where given), never below 40 pt.

Camera (`app/camera.ts`, the view a signal of `app.ts`; `app/map.ts` the map's state): centre (lat,
continuous lon), zoom z ∈ [5, 17], viewport W × H CSS px; world 512·2^z px (the spec's convention,
DOM-5, so no zoom offset); exact Web Mercator; centre clamped to ±85.0511287798° (DOM-2); every view
set goes through `MapState.set`, which clamps. Other features move the map with
`app.map.jumpTo(view, byUser)` (a search result: `byUser` true, MAP-5) and the location feature with
`app.map.moveToFirstFix(position)` (once per launch, only for `Start at` = `My location` and while
the user has not moved the map); `app.map.atRest` is DOM-12's rest. Canvases at `devicePixelRatio`.
`text-rendering: geometricPrecision` everywhere text is measured (C.7).

**Frame of the map screen (UI-10 to UI-25).** `ui/shell/MapScreen.tsx` holds the map and, in
`.floating`, one absolutely placed slot per floating element (`[data-slot]` row1, toggle, status,
notice, card, debug, and the panel slot with the buttons row, `#sun-panel` and the transient
notices). `ui/layout.ts` computes the layout from the window, the safe area (measured from a probe
element at `var(--safe-*)`) and the measured heights; `ui/shell/layout-controller.ts` writes the
slots' places and the give-way heights (`max-height`; an item not shown for lack of room keeps its
state with `visibility: hidden`), re-running at once when an element of a slot comes or goes or
changes its class or `hidden` (a mutation observer; text and other attributes, such as the
coordinates at every frame of a pan, lay out nothing by themselves: review B17), on a task of its
own at resizes (which catch the sizes that a text changes) and when fonts load. It also tells the
top card whether the layout gives it room (D72) and sets `--map-covered-bottom` for the map's
focus ring. `#map-screen[data-layout=compact|wide]` tells the panel which look to take. Each feature
puts its own element, with its test ids, in its slot; the notice and status slots keep an empty
polite live region while nothing shows (UI-46, review B5: a region that arrives with its text is
often not announced), which the layout counts as no element; `#sun-panel` is a flex item of the
panel slot (`min-height: 0`) that scrolls its content below its pinned first child, or as a whole
when the panel is lower than that row (C2). Elements whose visible bounds or touch box are not their
own box use `data-visible-bounds` / `data-touch-target` (the attribution button's circle, `Got it`'s
face); a container with a test id that holds such a marked part marks itself (`#map-screen`,
`#first-run-hint`), because the definitions take the first marked descendant-or-self.

**Input** (Pointer Events only; touch and mouse alike; a non-passive `touchmove` listener on the map
makes Chromium hand each finger move to the page before it acknowledges it, instead of with the
next frame, so the camera and the coordinates follow every move, MAP-9): drag pans; release velocity
from the pointer samples of the last 80 ms of real time (event timestamps) → fling when ≥ 300 pt/s
and the last move was ≤ 50 ms before release (exponential decay, real-time motion); two pointers pinch
about their midpoint (no fling after a gesture that had two pointers); tap = down/up within 6 pt;
double tap = second tap within 250 ms of S and 30 pt → +1 zoom about the tapped point, animated
≤ 250 ms; a single tap/click centres (MAP-8) when the 250 ms of S pass without a second tap,
animated ≤ 250 ms; wheel: `deltaY` normalised to px, 100 px (one notch) = 0.5 level about the
pointer (D8), animated ≤ 150 ms, notches during an animation add to its target; `ctrlKey`
(Chromium's trackpad pinch, `deltaY` = −100 · ln scale) follows the scale exactly without
animation; only the primary mouse button drags; keys on the focused `#map` (`tabindex=0`,
`aria-keyshortcuts="+ -"`): arrows pan 25 % of W or H, `+`/`=`/`-` zoom 1 level about the centre,
both at once (not in UI-52's list of motions). Reduce motion: every animation jumps to its end.

**Camera at rest (DOM-12)** is an event: no pointer down, no fling, no camera animation, and 150 ms
of S after the last wheel event. Motions run on real time (allowed by STEPS 5.1) and hold a work
token (§4), so a σ step waits for them in real time and then advances S by 1 s; the app's clock
and the tests' clock are the same S. When the page turns hidden, running motions jump to their end
(no rAF in hidden pages).

*Rejected:* MapLibre GL JS 6.22 (its tile queue, retries, parent tiles standing in for errored
tiles, fades and animation clock run on its own real time and limits, against MAP-11, NET-5/10/11,
WEB-22 and S; keyboard and click semantics need overriding anyway; ≈ 1 MB minified; in the tests'
Chromium 159 its WebGL runs on SwiftShader, measured, i.e. every frame software-rendered); Leaflet
1.9 (256-pt zoom convention, `<img>` tiles outside our limits unless `createTile` is replaced, own
timers, fixed-px keyboard pans); OpenLayers (large, own tile queue and timers). Canvas 2D drawing
with nearest scaling is deterministic in headless Chromium; the map is ≈ 1.5 k lines, unit-tested
(camera math, tile set, gesture recognisers fed synthetic events on S).

## 4 Simulated time, idle and the seams (TEST-6, STEPS 4–5)

**Ports.** `main.ts` imports `createPorts` from the alias `#ports`: `src/ports/browser/index.ts` in
the production build, `test/world/install.ts` in the e2e build (`vite build --mode e2e`). The rest of
the app is identical in both builds.

```ts
export interface Ports {
  readonly mode: 'app' | 'works';        // `works`: only the timing works run (e2e, STEPS 6.16)
  readonly clock: Clock;                 // S: now(): epoch ms; monotonic?() (D64); setTimeout(fn, ms); clearTimeout(h)
  readonly work: Work;                   // begin(label) → end(); track(label, promise)
  readonly transport: HttpTransport;     // send(req, signal) → { status, headers, body stream } | TransportError
  readonly connectivity: Connectivity;   // online(): boolean; onChange(cb)  (DOM-29)
  readonly visibility: Visibility;       // visible(): boolean; onChange(cb)  (DOM-30, WEB-8)
  readonly geolocation: GeolocationPort; // permission(); onPermissionChange; getCurrentPosition; watchPosition;
                                         // clearWatch (no compass: LOC-11)
  readonly storage: { kv: KeyValueStore; places: PlacesStore };   // places: load, saveAnswer, clear
  readonly wakeLock: WakeLockPort;       // available(); request() → handle (release, onRelease)
  readonly platform: Platform;           // timeZone (read once at launch), reducedMotion, versionName
  readonly window: WindowPort;           // history: push, replace, back, go, state, onPop
  readonly horizonOverride: HorizonOverride; // production: none
  readonly sunOverride: SunOverride;     // step 202; production: none
  readonly probe: Probe;                 // the e2e records (frames, computations, …); production: inactive
}
```

| Seam (STEPS 4.6 item 5) | Production | e2e build |
| --- | --- | --- |
| S | `Date.now`, `setTimeout`; for durations the page's start plus `performance.now` (D64) | `SimClock`: S stands still; a heap of timers by (due, seq); it never moves back, so it is its own monotonic clock |
| Network, terrain | `fetch(url, FETCH_INIT)`, streamed body | `SimServers` in the page: rules of 6.2 on S, the browser's HTTP cache on S, request log, places; tile bodies from the definitions through the binding `__sunshineTileBody` (§5: synthetic tiles encoded as lossless WebP, pinned files of `spec/testdata/`) |
| Horizon profiles, sun | none | `horizonOverride` from the world (within 0.00015°, STEPS 4.3); the synthetic sun of step 202 |
| Location, permissions | `navigator.geolocation`, `navigator.permissions` | `SimGeolocation`: access, switch, positions, last known, prompt state |
| Storage | `localStorage`, IndexedDB | the real ones behind a fault layer (refused, next removal fails), seeded at boot with the app's own codecs |
| Time zone | `Intl.DateTimeFormat().resolvedOptions().timeZone`, read once at launch | the world's zone at launch |
| Online state, visibility | `navigator.onLine`, `visibilitychange` | world connectivity (online, offline, no internet) and visibility |
| Window, insets | viewport; CSS `env(safe-area-inset-*)` into `--safe-*` | Playwright viewport; `--safe-*` set inline on `:root` |
| Reduce motion, dark mode, text size, language | `matchMedia`, the browser's font size and locale | real: `page.emulateMedia`, CDP `Page.setFontSizes`, context `locale` |
| Wake lock | `navigator.wakeLock` | simulated availability and held state |

**Workers and S.** Workers compute only: no timers, waits or network. A worker asks the main thread
for a tile (tile RPC); `dem-bytes` fetches it through the network service on S. So every wait, age,
window and timeout, those of tile and request code included, runs on the one main-thread `Clock`,
and C.8's "Web Workers do not see Playwright's simulated clock" cannot arise. Playwright's
`page.clock` is never installed (it would freeze real-time motions and the pumps below).

**SimClock.** `setTimeout(fn, ms)` is due at `S + max(0, ms)`; timers due at or before S run at once
in (due, seq) order through a `MessageChannel` pump, so zero-delay work goes on. `advance(d)` is
STEPS 5.4: idle; while the earliest timer ≤ t + d, S = its due, run all due then, idle; then
S = t + d, idle; over 100 000 due instants fails (runaway).

**Idle (STEPS 5.2).** `Work` counts labelled tokens, held by: each worker job from its start in
the worker until its result or cancel acknowledgement (queued, it holds none: it waits for the
running job, which may wait for the network; the next job takes its token in the task in which the
previous one ends, so no idle gap opens between them); every awaited async browser API (`createImageBitmap`, IndexedDB,
`WebAssembly.compile`, `import()`, `document.fonts.ready`); each real-time motion (Web Animations'
`finished`, camera and tape animations); the renderer from a state change to its drawn frame (not
while hidden); Preact's effects (`options.requestAnimationFrame` runs them on the next task, also in
a hidden page, holding `ui: effects`); the back of §1 until `popstate`; sim-server synthesis. Not: a
request waiting for S, an answer whose body arrives on S (the network service holds no token), a
held answer (step 10), a worker job while its tile batch is out (its token returns with the tiles),
an open permission prompt, the button's pulse. `idle()` resolves when no token and no timer due ≤ S remain
across two consecutive macrotasks; at the real-time limit it rejects naming the busy labels (5.5).

**Network seam.** The boundary is `HttpTransport.send`, the one call by which the app's network
service reaches the browser; its limits, windows, pauses, timeouts, retries and caches run above it
in both builds (STEPS 4.2). The sim transport answers from `SimServers` on S (at once, after a timer,
held, refused, failed) and logs each request as handed over, with the `FETCH_INIT` the production
transport passes to `fetch` (`mode: 'cors'`, `credentials: 'omit'`, `cache: 'default'`, no headers,
no `referrerPolicy`). NET-2's wire facts (Referer, Origin, preflight) come from one documented model
of Chromium (`strict-origin-when-cross-origin`; preflight iff a non-safelisted header or method),
which a harness self-test checks once against the real wire (production transport in the e2e page,
hosts intercepted by `context.route`). *Rejected:* answering at the browser's network layer
(`context.route` or a local HTTPS server): S lives in the page and the answers in Node, so every
delay and idle check crosses processes and races, and the browser cache would answer on real time.

## 5 The test seam contract

The contract is `web/src/e2e/test-api.ts`: types and constants only, the single source of what
follows (contract 1, for STEPS.md 1.1, steps 1–250; unchanged by STEPS.md 1.2, which changes
the meanings of steps 75 and 136 only). `test/world/install.ts` implements it in the
e2e build; the step definitions in `web/test/bdd/` use nothing else of the app than it and the DOM.
Unused, it changes nothing: it adds no listener and no timer, and only answers calls. Instants are
epoch ms of S, durations ms, positions decimal degrees, points page CSS px (= pt).

| Part | What it gives | Steps |
| --- | --- | --- |
| `WorldAtLaunch` (binding `__sunshineWorldAtLaunch`) | The world of one launch, fetched by the e2e entry at every page load before the app starts: mode (`app`, or `works` for the timing steps, which run without a launch), launch number, S, zone, connectivity, answer rules (with `reset` rules for step 14 and what is left of `next` rules), tile versions, terrain, injected horizons, synthetic sun, location (switch, access, last known position, heading), storage (refused, cleared, next removal fails, a seed written with the app's own codecs over what is stored), the browser's HTTP cache, insets, wake lock, visibility | 1–2, 5–29, 33–36, 40–42, 44, 50, 55–57, 202, 203, 207 |
| `TileBody` (binding `__sunshineTileBody`) | The page's sim servers decide status, delay, hold and headers by the rules on S; the bodies of tile answers come from the definitions: elevation tiles drawn from the terrain as lossless 512 px WebP (encoded once per content and run), pinned tiles of `spec/testdata/` by `manifest.csv` (a tile outside the sets fails the scenario), map tiles as an opaque white 256 px PNG; defects and padded sizes. The page holds a work token while it waits | 15, 17, 19–22, STEPS 4.3, 4.7 |
| `clock`, `idle`, `busy` | S and idle (STEPS 5.2, 5.4); every advance and wait takes the definitions' real-time limit (STEPS 5.5) | every step |
| `world` | The live world: snapshot for the next launch, and each world step while the app runs; location prompt, positions taken, the running request's options, wake lock | 2, 5–29, 32, 41, 44, 55–57, 161, 202–206 |
| `net` | The request log of the launch (address as sent, method, body, the app's headers, the fetch options, the headers on the wire by the documented Chromium model with the preflight, requests in progress at sending, how it ended) and the violations the page saw | 163–176, 4.7 |
| `camera`, `map.frames`, `tape`, `computations` | Camera and projection; every frame drawn (S, camera, tiles with bounds, colour histogram of the map's own layers); the strip's geometry and every change of the selected time; every start, end and abandonment of a `Sun & shade` step or a crosshair horizon | 62–78, 141–143, 238–242, 247, 249 |
| `stored`, `app`, `works` | Saved places and answers; version name, page errors, the overlay opacity in effect; the works of 6.16 run by the app's code | 179, 180, 4.7, 144–146, 194–198 |

**Drawn states (UI-54), in both builds, as attributes of the elements with the test ids**
(`DRAWN_STATE`): `#sun-line[data-style=solid|dashed|dotted][data-azimuth=<deg>][data-length=<pt>]`;
`#sun-state[data-state=sun|shade|night|unknown|not computed]`;
`#position-dot[data-fresh=fresh|old][data-lat][data-lon]`;
`[data-symbol=<name>]` on `#settings-button`, `#location-button`, `#attribution-button`;
`#location-button[data-icon=pulsing|dimmed|steady]`;
`#time-tape-strip[data-steps]` = JSON `[[startEpochMs, endEpochMs, state], …]` for every step of
the selected day; `#time-tape[data-hour-labels="0 1 … 23"]`; `#time-tape-needle[data-time=<epoch
ms>]` (TIME-11); every icon (UI-37) with `data-icon-set`, `data-icon-name`, `data-icon-weight`, `data-icon-fill`,
`data-icon-grade` and `data-icon-opsz` (STEPS 4.6 item 13, step 233). Visible bounds and touch
boxes are border boxes, of a descendant marked `data-visible-bounds` or `data-touch-target` where
the element with the test id is not itself what is measured (`BOUNDS_MARKER`; UI-23, UI-45). The
debug box's tile lines read `<label> <total> (<n> network, <m> memory, <u> unavailable)` (step 225,
`DEBUG_TILE_LINE_FORMAT`). Overlay and colour checks read screenshots (`#overlay-layer` is a
canvas); step 239 reads the frames' colour histograms.

**What the definitions do themselves, not through the seam.** The browser context and its
settings (viewport, touch, density, locale, reduce motion, dark mode, text size through CDP
`Page.setFontSizes`, the user style sheet of step 217); links opened outside the app (step 111:
a popup or navigation away from the origin is recorded and not loaded); the page's requests to its
own origin (step 243); requests that bypass the transport (`context.route` refuses every host but
the e2e origin and fails the scenario); accessibility facts through CDP's accessibility tree; fonts
used through CDP `CSS.getPlatformFontsForNode`.

**Contract for the definitions (input and lifecycle).** Each scenario: a new browser context
(fresh storage = fresh install), `viewport` 400 × 850, `hasTouch`, `deviceScaleFactor` 1, locale
`en-US`; `context.route` refuses every host but the e2e origin (STEPS 4.7). Launch = a new page,
`exposeBinding` of both bindings, `goto(origin)`, `await __sunshineTest.ready`, then σ. Close,
reload and back: read `net.log()` and `world.snapshot()` first. A drag without a fling holds
still ≥ 100 ms of real time before release; a fling releases ≤ 16 ms after moves faster than
2000 pt/s (map) or 1500 pt/s (tape); taps of one step are simultaneous on S; wheel steps send
`deltaY = ∓100` per notch, and a trackpad pinch of scale s sends `ctrlKey` wheel events whose
`deltaY` add up to −100 · ln s (`INPUT`). The date field `#date-dialog-field` is `<input
type="date">` (fill `YYYY-MM-DD`); the time field `#time-dialog-field` is a 24-hour text field
(fill `HH:MM`, §11 D1). Sliders are `<input type="range">`: `input` events follow the drag,
`change` is the let-go (SET-9).

## 6 Workers (WEB-8, PERF-2, SHADE-12)

| Thread | Runs |
| --- | --- |
| Main | UI, camera, S and every timer, all HTTP, `dem-bytes`, drawing the overlay pictures (made on B, below), altitude (zoom-12 tiles decoded here, ≤ 4 per location, ≈ 7 ms each; the value is then synchronous, ELEV-7, PERF-4), sun position and events, sun periods and strip from a profile (HOR-10: no tile read on date change), the `Sun & shade` day manager and kept days (packed grids), search, storage |
| Engine worker F (foreground) | crosshair horizon (HOR-10) |
| Engine worker B (background) | the `Sun & shade` day (D55): the selected time's step first (it stops a background step in its way), then the agreement check (DEBUG-7, 2-azimuth tracer), then the other steps, night steps first, then nearest to the selected time, later of two equal first; the pictures of shown steps, in the pauses of the running job (D77) |

Both workers run `engine.worker.ts` → `createEngine({ tiles: rpcSource, decode })`: the same code that
the case runner calls in-process. Each keeps its own decoded-tile LRU (F 64, B 96 tiles; u16 ≈ 512
KiB each); the main thread keeps a held-bytes LRU of compressed tiles (48 MiB) and 404 records, so a
tile already fetched in this page load is not requested again for the other worker (NET-4).
*Rejected:* one worker (the background day would delay the selected time, PERF-7/8); a pool sharing
decoded tiles through `SharedArrayBuffer` (needs COOP/COEP headers, which "any static web host"
(WEB-2) cannot promise); decoding on one tile worker and copying to the others (a third worker
for a 7 ms saving per tile).

**Jobs.** `{ id, kind, need: { purpose: 'horizon' | 'overlay' | 'agreement', epoch }, args }`. The
worker yields to its event loop every ≈ 8 ms of compute (chunks of overlay lines, horizon azimuth
blocks) and checks its abort flag there. Cancellation: on camera move start the horizon and the
overlay jobs are aborted and their unsent tile requests dropped (DOM-12, ELEV-8, WEB-22 "no longer
needed"); a newer trigger replaces a running job (SHADE-11); switching `Off`, another date or
resolution, or rest on another area stops the day (SHADE-12) and keeps its finished steps; a camera
move pauses B (no tile requests while moving) and rest on the same area resumes it. The need epoch
increments on rest at another location/area and on "the network returns"; `dem-bytes` refuses to
re-request a tile that failed for the same purpose and epoch (NET-10, ELEV-11). A worker that finds
a file undecodable tells its host (`undecodable`, with the job's need), and `dem-bytes` drops the
file (D66). A crosshair horizon that ends incomplete or without ground, and that started before the
network returned (while it was computed, or the camera moved), is computed once more with a new
epoch as soon as the camera rests at its location (HOR-10). Leaving the app
(page hidden) neither stops nor discards anything; browsers may slow it (WEB-8).

**Overlay pictures on B, alongside.** A shown step's picture (`core/overlay/image.ts`, ≈ 15–20 ns
per pixel: frame positions exact every 8 px, linear in between) is made on worker B as an
`overlay-picture` job sent `alongside` (`services/workers/host.ts`): the host sends it at once,
beside the running job, and the worker runs it in that job's next pause (≈ 8 ms), so it never
waits for a step. It comes back as a transferred `ImageBitmap`; the main thread only draws it, at
its area's place, every frame (`ui/map/overlay-painter.ts`). One picture is made at a time; a step
shown meanwhile is asked next, and until its picture is made the latest one stays (SHADE-11,
`services/overlay/pictures.ts`, D77). An uncaught error in a worker names no job: the host fails the
running job and every job alongside. A cancel of a job that has ended, or was dropped, does nothing.

**Selected time on more workers.** The sweep splits by line ranges (each line is swept on its own;
far-field bundles, if added, are fixed by line index, C.3), so splitting gives identical grids. The
first implementation uses B alone (D55); a split over a further worker is switched on if the device
check of PERF-7 on the Android phone needs it (§7).

**Timing works** (`works.measure`, STEPS 6.16) build a fresh engine on the world's tiles, run once
cold (distinct tiles recorded), warm up, and time each repetition with `performance.now` where the
work runs (`engine/timing.ts`), without tile waits. `sun`, `altitude`, `horizon` and `sun-periods`
(`app/works.ts`) run on the main thread, each from a fresh elevation service and fresh held files
(the same engine code as F; a worker round trip per repetition would add nothing to compare); the
overlay's works are the overlay feature's. Chromium coarsens
`performance.now` to 100 µs without cross-origin isolation: `altitude` uses `batch: 1000`.

## 7 Overlay algorithm and cost (3.7, PERF-7..11, C.3)

Per step (C.3's convex-hull directional sweep, `core/overlay/step.ts`):

- **Frame and cells.** The pole Q lies 90° from the area's centre in the sun's azimuth (SHADE-2);
  the lines are the great circles through Q, c pt apart, s runs along a line towards the sun and v
  across, both in metres. Cells sit at (k·c, i·c) in (s, v), centred on the map centre; a line holds
  the cells that overlap the visible area (DOM-13); the sample point is the cell's centre.
- **Ground and bounds.** Ground heights at z_v = min(14, ⌊zoom⌋ + 2), positions exact every 32
  cells and interpolated between. H is 4810 m for the whole area when its corners, grown by a cell,
  lie in DOM-25's box, otherwise per cell.
- **Night** (SHADE-5, upper edge < −3.5°): only the area's z_v tiles; shade where the ground is
  known, unknown elsewhere.
- **Upwind cut.** Per line, d_max = (−tan E + √(tan² E + 4c(H − z_eye,min))) / (2c) beyond the most
  upwind cell: no terrain up to H beyond it can reach the sun's upper edge E (exact), and never
  beyond 150 km past the line's exit from the area (SHADE-3).
- **Bands** by distance from that exit: z_v to 1.5 km, 12 to 6 km, 11 to 25 km, 10 to 150 km
  (ELEV-4 fallback); points half a pixel of the band's zoom apart, and for each cell one point at
  exactly s_p + 5 m (HOR-4's nearest terrain). All tiles of a step are planned from the line
  segments and loaded before the sweep.
- **Sweep** from far upwind: the upper hull of g = h − c·s² over the points; a cell's horizon is
  the tangent from its eye to the hull of the points at least 5 m upwind, found by galloping from
  the nearest vertex and bisecting (on a plain every point is a vertex); the nearest gap upwind
  gives HOR-7's upper bound with the cell's H; states by DOM-26, as 1 byte per cell for now. A
  segment of 32 points whose highest ground (`HeightSampler.maxIn`, the largest pixel of 16-pixel
  blocks, NaN where a height may be missing) cannot reach the upper edge from any cell still to be
  decided is not read, and a line stops once its nearest point already shades every cell left
  (D56). The segment ends planned for the tiles are kept for the sweep.
- **Packed states and pictures.** A step's states travel and are kept as 2 bits per cell
  (`packed.ts`: 0 not computed, sun, shade, unknown). The picture of a shown step is north-up in
  its area's Mercator pixels, 1 px per pt, Shade and Hatch opaque on clear (the map applies the
  opacity, SHADE-8), the hatching phased on global Mercator pixels so that stripes continue across
  cells, layers and areas (UI-35). Each pixel takes the first layer whose own area holds it.
- **Days** (`day.ts`, `services/overlay/day-manager.ts`). A day is keyed by its visible area (DOM-13),
  date, zone, cell and step. The selected time's step runs on B first (D55); once it is shown, B
  computes the rest: the night steps first (they need only the area's own tiles, so they are ready while daytime
  steps wait for terrain, SHADE-12), then the others nearest the selected time, the later of two
  equally near first. A newer selected time replaces the selected job unless the background is
  computing that step. A camera move stops both; the shown step stays and moves with the map until its replacement is
  ready (SHADE-11). Kept days: least recently used out, never the shown day, at least 4 (PERF-11)
  within 64 MiB of packed states. A job that fails (not stopped) is not started again until the day
  is taken up anew or the network returns, so a failing step cannot loop.
- **Reuse after a pan** (SHADE-14). A new day takes, per step, the layers of kept days of the same
  date, zone, cell and step whose map zoom is the same or higher (never lower: "computed before
  zooming in") and whose area overlaps, without layers with unknown cells while online; each is
  clipped to its own area within the new one. The new step computes only the cells not wholly
  inside a reused area (its sides at the new area's edge count as open), and draws after them.
  `Reused` (DEBUG-6) is the share of the area that reused layers cover.
- **Not built yet:** far-field bundles (SHADE-3's sideways allowance; not needed for the budgets
  measured below).

The agreement check (`core/overlay/agreement.ts`, DEBUG-7, B.7) traces, per cell, the two grid
azimuths around the sun's azimuth with the point tracer and interpolates them as DOM-25 says. In
the app (`app/agreement-check.ts`) it checks each shown step once the notice is gone: 64 cells
drawn at random over the area as the picture shows it (each with its own layer's sun, SHADE-2), on
worker B ahead of the day's next step; a cell whose eye has no ground (HOR-8) is skipped. An
abandoned check (its step no longer shown, the switch off) is never reported, and the step is
checked when it is shown again.

DEBUG-4's `Grid` is the selected time's step job's own work in the worker, without the waits for
tile batches; `image` the time to make its picture on the main thread. `Day` is the real time
during which some step of the day was being computed, from its first job to its last, without the
time it was stopped (a camera move, another day).

**Measured inner loop:** V8 (Node 22.23.5), bilinear sample + hull step + tangent, 24–36 ns per
sample (min–median, 7 runs of 3.15 M samples) on the VM; ≈ 50 ns planned with tiles and gaps.

| Budget (laptop; Android browser ×2, WEB-21) | Samples (C.3, zoom-14 lines, cut) | CI VM, 1 thread | Laptop (≈ 1.5× VM) | Android browser (≈ 3× slower than laptop) |
| --- | --- | --- | --- | --- |
| PERF-7 `Normal` ≤ 500 ms (≤ 1 s) | 3.9–6.8 M | 195–340 ms | 130–230 ms | 390–690 ms (split over 2 workers: ≈ 55 %) |
| PERF-7 `Detailed` ≤ 1 s (≤ 2 s) | ≈ 2× `Normal` | 390–680 ms | 260–460 ms | 0.8–1.4 s |
| PERF-7 `Fast` ≤ 250 ms (≤ 500 ms) | ≈ ½ `Normal` | 100–170 ms | 65–115 ms | 200–350 ms |
| PERF-7 night ≤ 20 ms (also CI) | 85 000 bilinear samples + image | ≈ 8–12 ms | ≈ 6–8 ms | ≈ 20 ms |
| PERF-9 day ≤ 110 s (≤ 220 s), SHOULD | ≈ 140 swept + 148 night steps | ≈ 40 s | ≈ 28 s | ≈ 85 s |
| PERF-10 pan day ≤ 80 % of fresh (draft 0.11; 70 % before), ratio, CI on flat terrain | uncovered half: 43–63 % of a sweep (C.3) | — | — | — |
| PERF-8 show a computed step ≤ 100 ms | picture of 340 000 px made on B beside its running job (above), ≈ 15–20 ns per pixel; on the main thread only the drawing | 17–50 ms (loaded VM) | | |

The cost columns are estimates from the measured inner loop and C.3's sample counts; the manual
check of PERF-7 on the phone decides whether the two-worker split is switched on. *Rejected:*
per-cell rays or profiles, GPU shadow maps, viewport-only terrain, zoom-12 samples everywhere,
images per step in kept days (C.3's table).

**Measured** (web-calc-terrain, Node 22.23.5, one thread, on the 4-core VM while other agents
loaded it, load average 5–8; tiles from `spec/testdata/`, medians):

| Budget | Measured | Limit |
| --- | --- | --- |
| PERF-4 altitude, 4 tiles held (REF-30 corner) | 1.0 µs | < 0.1 ms |
| PERF-5 horizon, tiles held | Lauterbrunnen 126–158 ms, Interlaken 177–193 ms | ≤ 300 ms |
| PERF-5 horizon, files read and decoded (stands in for stored) | 0.4 s, 0.6 s | ≤ 2 s |
| PERF-5 offline / online (zoom 10, or zooms 10 and 11, unavailable) | 0.93–1.02 | ≤ 1.1 |
| PERF-6 sun periods of a day from a profile | 1.5–6.3 ms; with D19's exact changes, in Chromium, median of PERF-6's three dates at Lauterbrunnen and Interlaken, a 10° and a synthetic valley profile: 1.7–7.7 ms (the 20 s scan beside it: 1.9–9.0 ms) | ≤ 50 ms |
| PERF-7 `Normal`, zoom 12, 4 instants per place (12:00, 15:00, 16:15 Dec 21; 7:30 Jun 21) | Lauterbrunnen 147–253 ms, Interlaken 157–267 ms | ≤ 500 ms |
| PERF-7 `Normal`, zoom 11 (unpinned tiles count as unavailable) | 128–274 ms | ≤ 500 ms |
| PERF-7 night step | 8–11 ms alone (10–32 ms beside the case suite) | ≤ 20 ms |
| PERF-10 day after a half-screen pan east / fresh day, Lauterbrunnen Dec 21, through the day manager | flat terrain 0.39–0.62 (0.71 of the samples); real terrain 0.66–0.79; later, PERF-10's works serially on flat terrain: Node 0.68–0.76, Chromium 0.61–0.68, CI 0.71–0.72 or a pass (risks, §10) | ≤ 0.80 (draft 0.11; ≤ 0.70 before) |
| PERF-9 `Normal` day, tiles read and decoded on first use | Lauterbrunnen Dec 21 25 s (111 swept steps of 210 ms, 177 night steps), Interlaken Dec 21 28 s, Lauterbrunnen Jun 21 44 s (199 swept) | ≤ 110 s |
| PERF-18 altitude and horizon tiles, with HOR-5's early stop | Interlaken 39, Lauterbrunnen 11; every Alpine point set 11–45 (Rattenberg 45, Kleine Scheidegg 36); Rjukan 40 | ≤ 53 |
| PERF-18 overlay tiles, zoom 12, every step of both reference days | 34–65, the most in twilight | ≤ 70 |
| SHADE-6 agreement with the point tracer | 99.92–99.97 % (night 100 %); the check takes 13–20 s | ≥ 99.5 % |

The horizon tracer loads tiles as rays reach them: all rays advance until each is finished or
needs a tile that is not loaded; those tiles are loaded together and the rays resume, and a
segment of 32 points that crosses into an absent tile is walked point by point with the early
termination checked first. So no ray reads a tile beyond the point where it stops (planning by
C.2's sub-bands read 59 tiles at Interlaken in a first version of this code). The exact stop
compares the running maximum with the reach of H evaluated by the points' own operations,
(A − c·d·d) / d: rounding is monotone, so the stopped ray's maximum equals the full ray's to the bit
for terrain up to H (as A / d − c·d it fell an ulp below a point at exactly H).

**PERF-18 and HOR-5's early stop.** The exact tracer read 57 tiles at Rattenberg (T-RAT), over 53.
None of them is read for the bilinear margin alone (every tile read holds the own pixel of some
point), none after a ray's exact stop, and the bands are HOR-4's: rays along the Inn valley see
horizons of 1–2° and run to 85–150 km (azimuths 49–54° and 231–246°), and rays to the north-west
to 25–31 km. An exact tracer reads them all. HOR-5 lets a ray stop where the rest of it cannot
change whether the sun is visible (C.2's "year clamp"), and `core/horizon/horizon.ts` does so in
an exact form: a ray stops once its running maximum is above every upper edge the sun can have in
the 0.25° bins on both sides (always blocked) or nothing further can reach the lowest one (never
blocked); then each bin is checked with both of its rays, a stopped ray's angle taken as anywhere
between its running maximum and the highest terrain that could follow, and where a sun position
of the bin falls in between, the stopped rays are traced again to their exact end. So every
sunshine state of the sun is the full profile's, and no value at an angle the sun reaches at its
azimuth changes (the horizon cases are at such angles). It reads 5–48 % fewer tiles (Rattenberg
45) and takes less time. The profile marks such azimuths (`clamped`); a profile for another sun
(a synthetic or overridden one) is traced in full (`yearClamp` off), and so are the agreement
check and the overlay. `test/unit/terrain/perf18.test.ts` (in `npm run test:unit`) counts, cold,
the tiles of a location's altitude and horizon for every point set of B.11, of a new screen's
overlay at 13 instants of the reference days for both overlay sets, and REF-30's altitude.

## 8 Storage, search and location in the browser (WEB-10, WEB-13, WEB-14, 3.9, 3.10)

**Settings (SET-17..19).** One JSON document under `localStorage['sunshine.settings']`
(`{ v: 1, values: {...} }`), read synchronously before the first map frame; each change is one
read-modify-write of the whole document (C.6's quick-succession switches). Unparseable → every
default (SET-19 "as a whole"); a value of the wrong type or not allowed → that setting's default.
Failure modes: `SecurityError` on access (site data blocked), `QuotaExceededError` on write → the
app keeps values in memory, defaults at the next launch (SET-17). No `navigator.storage.persist()`
(Firefox would show a prompt).

**Saved places and answers (SRCH-20, WEB-10).** IndexedDB `sunshine`: `places` (key `N31664302`;
title, normalized title, label, place, region, country code, position, extent, received) and
`answers` (key `text|lat1|lon1`; received, place keys in Photon's order), loaded into memory once
per launch in the background (PERF-14: 20 000 places ≈ 4 MB, C.5). Failure modes: `open` errors
(storage refused, older private modes), `QuotaExceededError`, `UnknownError`/`InvalidStateError`
(Safari), `versionchange` (close, reopen): search works without saved data; with storage refused
`Clear saved places` shows `Saved places cleared`, on a failed transaction the retry text (SRCH-29).

**Search (SRCH-5..8).** The pause of SRCH-5 is 300 ms of S; each change aborts the previous request
(AbortController through the network service; a held request is dropped unsent, WEB-22). Photon's
URL is built exactly as SRCH-8; no custom headers (NET-2); answer complete within 10 s of S (NET-6);
JSON parse error = unreadable answer = failed (NET-9). A session lives as long as one opening of the
page and works on the area taken at the pill's tap (UI-4: centre, zoom and the map's size); choosing
calls `map.jumpTo(view, true)` before `history.back()`, so the map's first frame is at the result
without a motion (SRCH-27) and the jump counts as the user's move (MAP-5). The
pill's tap focuses a stand-in field so that phones open the keyboard, which the page's field then
takes over (WEB-14). The saved data are loaded once in the background; a save adds to memory only
when the store kept it (WEB-10).

**Location (WEB-13, 3.9).** `core/location` holds the pure parts: the table of LOC-3 (`tap(state,
finding)` → next state, action, dot removed), the position's age (D10) and the rate (D34);
`app/location.ts` the controller with its signals (`button`, `fix`, `notice`, `accessAllowed`, `tap()`,
`askFromSettings()`); `ui/location/` the button, the marks and the notice.

- Access: `navigator.permissions.query({name: 'geolocation'})` read at launch, at each tap, each
  time the map is shown again and each time the page turns visible (LOC-7), and followed through its
  `change` events (D39). Where the browser has no Permissions API (`unknown`), access counts as
  allowed once a position came in this launch (D40).
- Updates: one `watchPosition({enableHighAccuracy: true, maximumAge: 0})` runs while the map screen is
  visible (no page over it, the page visible) and access is allowed or being asked for; it stops when
  the page is hidden or a page replaces the map (LOC-15). Positions are taken at most one per s of S
  (D34), each recorded through `probe.positionTaken`.
- Asking: a tap without access asks by starting the watch (the browser's prompt, LOC-4); `granted`
  (change event, or a position) → the tap is handled as a tap with access (LOC-5); `PERMISSION_DENIED`
  then `prompt` → refused, nothing else; then `denied` (or `unknown`) → refused for good:
  `Location access is off for Sunshine.`, idle. A tap while `denied` shows that notice without calling
  the browser. The Settings page's `My location` calls `askFromSettings()`: a single
  `getCurrentPosition` while the permission reads `prompt` or `unknown`, whose answer moves nothing
  (LOC-6, D30).
- Switched off: what the browser reports as `POSITION_UNAVAILABLE` (D35); `TIMEOUT` is ignored.
- Fresh and old: F = 30 s on S from the arrival, not counting time while the page is hidden (D10).
  The browser's last known position, `getCurrentPosition({maximumAge: Infinity, timeout: 0})` each
  time the map is shown with access granted, is drawn old (D38).
- Drawing: `#position-accuracy` and `#position-dot` are marks of `MapView` (section 3), placed from
  the camera on every change (D37). Notices: `#location-notice` in an always present polite status
  region (`role="status"`), without `Settings` (WEB-13), 10 s of S (D36).
- Centring (LOC-13) and the first fix (MAP-5): `app.map.jumpTo` and `app.map.moveToFirstFix`; the
  start view is the `Start at` of the launch (D41).

## 9 Build and tests

**Toolchain (pinned exactly, each release ≥ 2 weeks old).** TypeScript 6.0.3, Vite 8.4.0, Vitest
5.1.1, fast-check 4.10.3, Preact 11.2.0 + @preact/signals 2.11.4 with @preact/signals-core 1.14.5
pinned (JSX by `jsxImportSource`), fake-indexeddb 6.2.8 (Apache-2.0, unit tests),
@jsquash/webp 1.5.0, @fontsource/atkinson-hyperlegible-next and -mono 5.3.0 (OFL-1.1),
@material-symbols/svg-400 0.49.0 (Apache-2.0), @playwright/test 1.65.1, playwright-bdd 9.2.1,
ESLint 10.15.0, typescript-eslint 8.74.0, Prettier 3.10.1. *Rejected for the UI:* plain DOM (more
code for pages and lists), Lit (shadow DOM in the way of test ids and focus), React (size).

**Vite.** `base: './'` (any static host and sub-path; in a sub-folder, the host's root must serve
`robots.txt`, WEB-2, docs/web-guide.md); `build.target: 'es2023'`;
`worker.format: 'es'`; `assetsInlineLimit: 0` (fonts, wasm and icons as files from the own origin,
WEB-6); `define: { __SUNSHINE_VERSION__ }`, the version name `<version of web/package.json>+<commit>`
of `scripts/version-name.ts` (ABOUT-2 `Sunshine <version>`, D63; the unit and mutation configs
define the same);
`resolve.alias['#ports']` = `src/ports/browser/index.ts`, or `test/world/install.ts` when
`mode === 'e2e'` (`outDir: 'dist-e2e'`, source maps). `npm run build` and `npm run build:e2e` end
with `scripts/check-build.ts`, which reads every built file: the robots meta on every page, the CSP
directives below, no referrer policy (NET-2), no script, style, font or image from another origin
(WEB-6), `robots.txt`; a production build must hold none of the e2e markers (`__sunshineTest`,
`__sunshineWorldAtLaunch`, `__sunshineTileBody`, `sunshine-e2e-world`, `test/world/`), an e2e build
must hold the seam. Both builds write `third-party-licenses.txt` into the build's root: a plugin of
`vite.config.ts` collects the packages whose modules the page and the workers bundle and
`scripts/third-party-licenses.ts` writes each one's licence file, with libwebp's BSD-3-Clause notice
for the decoder's WASM (`scripts/notices/`; the package does not carry it); a package without a
licence file fails the build, and `check-build.ts` requires the file with every shipped package
(Preact, @preact/signals and -core, @jsquash/webp with libwebp, Material Symbols, both fonts with the
OFL). `wasm-feature-detect`, a dependency of @jsquash/webp, is not listed: only its encoder imports
it, and the build bundles no module of it.

**Lint and format.** ESLint with typescript-eslint's type-checked rules and the layer rules of §1;
the trust-critical harness folders `test/cases/` and `test/bdd/` get the rules without type
information (their owners decide their code). Prettier: `printWidth` 120, single quotes.

**Static files (9.4).** `index.html` with `<meta name="robots" content="noindex, nofollow">`,
`<meta name="color-scheme" content="light">`, `viewport-fit=cover`, and a CSP meta
(`default-src 'self'; connect-src 'self' https://tile.opentopomap.org https://tiles.mapterhorn.com
https://photon.komoot.io; img-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval';
worker-src 'self'; style-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self';
form-action 'none'`) that enforces NET-3 and PRIV-1 in the browser (D9); `<link rel="icon"
href="data:,">`, so the browser asks for no `favicon.ico`; `public/robots.txt` = `User-agent: *` / `Disallow: /` (WEB-2); hashed JS,
CSS, the wasm, the fonts (fontsource `latin` + `latin-ext` woff2 of the weights used; the latin file
holds − … · © ° ’ – ×, §11 D2) and the ≈ 12 icons inlined as SVG from
`@material-symbols/svg-400/rounded/*.svg` (`?raw`; C.6). No service worker (STORE-6).

**Playwright (`web/playwright.config.ts`).** `npm run bdd:gen` writes the runnable copies with
`tools/generate-features.mjs` into `build/features/` (never committed; `SUNSHINE_FEATURES_DIR`
overrides) and runs `bddgen` (`defineBddConfig`: `tags: '@web'`, `missingSteps: 'fail-on-gen'`,
steps `test/bdd/support/fixtures.ts` and `test/bdd/steps/*.steps.ts`, specs in `web/.features-gen/`).
Projects `functional` (`grepInvert: /@timing/`, fully parallel, shardable) and `timing`
(`grep: /@timing/`, `workers: 1`); `npm run test:scenarios`, `npm run test:timing`, and
`npm run test:scenarios:list`, which writes `build/playwright-list.json` for
`node tools/scenario-check.mjs --platform web --list build/playwright-list.json build/features`.
`webServer`: `node test/bdd/support/serve.mjs` serving `dist-e2e/` (`SUNSHINE_E2E_ROOT`) read-only
on 127.0.0.1 at `SUNSHINE_E2E_PORT` (default 47000), `no-store`, `reuseExistingServer: false`; it
holds no test data: tile bodies come from the definitions through `__sunshineTileBody` (§5); each
worker keeps the bodies it made by their request (up to 64 MiB), since most scenarios ask for the
same tiles of the same plain.
Browsers: the builds that Playwright 1.65.1 pins, installed with `PLAYWRIGHT_BROWSERS_PATH=
/root/.cache/ms-playwright npx playwright install chromium firefox webkit` (Chromium headless shell
159.0.8154.6, Firefox 159.0, WebKit 27.2; `npx playwright install-deps webkit` for WebKit's system
libraries), never `/opt/pw-browsers`. Chromium is the default (4.1); step 216 runs a scenario in
Firefox or WebKit, where touch, text size, accessibility and listener checks that need the Chromium
debugger are not available (the definitions say so when a step needs them). `@case` scenarios call
`runCase` of `test/cases/engine` with the same adapters in the worker's Node process (no page). The
reporter `test/bdd/support/shard.ts` deals the tests of a `--shard=i/n` run out in turn (test k of the
full list runs in shard k mod n + 1), so that slow features spread over the shards. The
reporter `test/bdd/support/reporter.ts` writes `test-results/scenarios/<projects>-<shard>.json` per
run part and merges the parts of one run (`SUNSHINE_RUN_ID`) into `test-results/scenarios-report.json`
(`tools/report-format.md`; skipped, fixme or not run is never passed). Unit tests of the definitions'
helpers and the check that they cover STEPS.md section 6: `npm run test:bdd-support`.

**CI.** As built, the website's jobs are `web` (format, lint, typecheck, unit and harness
self-tests, step-definition self-tests, `vite build` with its checks, `web/dist` as the artifact
`sunshine-web-static`, 9.4), `cases` (case runner, B.9, report check of the cases), `scenarios`
(`vite build --mode e2e`, `playwright test --project=functional --shard=i/4`, 4 jobs), `timing`
(serial, PERF-1, then REF-60 in the headline) and `report` (the complete report check); the last
three run on pull requests and on `main`, not on pushes to other branches;
[`web-guide.md`](web-guide.md) describes them.

## 10 Risks and order of implementation

| Risk | Mitigation |
| --- | --- |
| Idle misses some async work → steps read too early | every awaited browser API through `work.track`; two-macrotask stability; a harness self-test per kind of work; busy labels in failures |
| PERF-7 on the Android browser (estimate 390–690 ms of 1 s) | line split over F and B is designed in; manual check early in `web-overlay` |
| Whole-day work in scenarios exceeds the real-time limit (STEPS 5.5) | idle limit 120 s by default, 600 s for steps that start a day; scenarios use `Fast`, night or small windows (STEPS 7.6) |
| Synthetic terrain on a plain needs ≈ 150 tiles per horizon (no early stop) | the sim servers encode tiles with jsquash's lossless encoder (e2e only) in a test worker, cached by pixel content (a plain is one encoding) |
| Modelled wire headers (NET-2) diverge from Chromium | the transport model self-test of §4 |
| Gesture recognition on real-time timestamps | the input contract of §5; recogniser unit tests |
| PERF-10's CI ratio (C.3: 43–63 % against 70 %; draft 0.11 sets 80 %). Measured: it comes and goes on the same timed code (CI 0.71–0.72 or a pass; locally 0.68–0.76 in Node, 0.61–0.68 in Chromium), as a reused step does about 0.70 of a fresh step's work on the timed view: its cells 0.50, but 0.78 of its lines and 0.70 of their zoom-14 samples, as the afternoon's lines cross the covered half at z_v (SHADE-3 for the computed area, DOM-13). C.3's 43–63 % computed the uncovered part as an area of its own, which these rules exclude for new cells (web-findings.md, web-calc-terrain Part B) | reuse computes only uncovered lines; interleaved repetitions in the timing job; for the product owner (PROJ-6): the method C.3's figure assumes, or the check on this view |
| Memory (PERF-19): two decoded caches + bytes + kept days ≈ 200 MiB worst case | fixed budgets per cache (D67, D70); manual check |
| libwebp 1.1.0 (CVE-2023-4863) | WASM sandbox, single trusted host, range check; rebuild later |

**Order** (rows of `docs/roadmap.md`; each step ends testable):

1. `web-calculations`: `core/` (geo, time, sun, elevation with the decoder, horizon, sunshine,
   coordinates, search parsing, map scale), `engine.horizon`, the adapters of every kind but
   `overlay` → those cases pass in `npm run test:cases`.
2. Ports, `Work`, `SimClock`, the sim servers, `test/world/install.ts` (implementing `src/e2e/test-api.ts`), the e2e build, and an
   app shell that renders every test id of UI-49 with the attributes of §5 → `web-step-definitions`
   runs each step against it (9.3); the network service with its unit tests on S.
3. `web-map-and-time`: renderer, camera, gestures, panel, tape, worker F (horizon), altitude, strip →
   map, time and sun scenarios.
4. `web-overlay`: `core/overlay`, the `overlay` case adapter (cases pass), worker B, day manager,
   images, reuse → overlay scenarios and the CI timing tests.
5. `web-location-search-settings`: location, search, storage, settings pages, About, debug.
6. Review and documents (PROJ-12), stability runs.

## 11 Findings on the spec (PROJ-6; C contradiction, G everyday gap, D decision of the agent)

- **D1 TIME-7, UI-38, WEB-11.** `<input type="time">` shows a 12-hour clock in 12-hour locales such
  as en-US (the tests' default, STEPS 4.1); the clock dialog is a native `<dialog>` with a native
  24-hour text field `HH:MM` (`#time-dialog-field`).
- **D2 UI-36.** Atkinson Hyperlegible Next and Mono, upstream and fontsource 5.3.0, have no glyphs
  for ′ U+2032 and ″ U+2033 (DMS texts, MAP-10); the browser's fallback font draws them, as UI-36
  allows. The shipped latin file has every character UI-36 lists.
- **D3 ELEV-2, C.2.** Mapterhorn's zoom-14 tiles use 1/8 m steps (zooms 10–13: 1/4 m); C.2's
  "16 bits in 0.25 m steps" would move zoom-14 heights by up to 0.125 m. Heights are kept exactly
  (§2). Suggestion for Appendix C.
- **D4 WEB-7.** Decoding with libwebp in WASM rather than canvas, because fingerprinting protection
  in some browsers adds noise to canvas readback (§2).
- **D5 STORE-6, DOM-10.** Reading: compressed tile bytes kept in memory for the page load are
  "held" tiles (DOM-10), not website storage; nothing is persisted and the HTTP cache is not
  bypassed.
- **D6 MAP-8, WEB-11.** A single tap or click centres after 250 ms of S without a second tap.
- **D7 DOM-12.** After wheel zoom the camera is at rest 150 ms of S after the last wheel event and
  the end of its motion.
- **D8 WEB-11, UI-52.** One wheel notch (100 px) zooms half a level, animated ≤ 150 ms (WEB-11 allows
  at most one; a whole level per notch would put two notches from 12 at exactly 13, where the
  scenario's 12.505 ± 0.495 leaves no room for floating-point error); keyboard pans and zooms
  happen at once (UI-52 lists no keyboard motion). Test: `test/unit/map/map-state.test.ts`.
- **D9 NET-3, PRIV-1.** A Content-Security-Policy meta limits `connect-src` to the three servers. It
  allows no inline style (`style-src 'self'`): the app sets styles only through the CSSOM (Preact's
  `style` objects, `style.cssText`), which a policy does not restrict, and the icons' SVGs carry no
  `style` attribute. The built scripts hold no other way to an inline style (no `<style>` element,
  no `style` attribute set or parsed), and 270 web scenarios run on a build whose every
  `securitypolicyviolation` became a page error (the scenarios of the rules of review A's and B's
  fixes, every screen and dialog among them) found none. `frame-ancestors` cannot be set in a meta
  element; the guide names it as a header of the host. Only the dev server's page allows inline
  styles (D78). Test: `test/unit/build/version-name.test.ts`.
- **D10 LOC-12.** F = 30 s, measured on S from the position's arrival, not from the browser's
  `Position.timestamp`; time while the page is hidden (the background, the screen off) does not
  count, time on a page over the map does (it is not the background). A position held back by the
  rate (D34) ages from its arrival. Tests: `test/unit/location/core.test.ts`, `controller.test.ts`.
- **D11 PERF-4, PERF-1.** Sub-millisecond works are timed in batches of 1000 runs (coarsened
  `performance.now`).
- **D73 MAP-12, WEB-22 (was G1).** MAP-12's web notice `Loading slowed to spare the free map
  servers.` shows while "its own request limits" have held a needed request back for 2 s, citing
  WEB-22. WEB-22 applies "on top of NET-5" and its limits are those of its own table, so only
  WEB-22's start windows count; NET-5's limit on requests in progress (5 elevation requests for 2 s
  on a slow connection) and a server's pause never show the notice. Logged as a gap at first; the
  rules' own words settle it. Test: `test/unit/net/network.test.ts` ("… not for NET-5 or a pause").
- **D12 DOM-17, DOM-16, TIME-5.** A date that the zone skips entirely (Pacific/Apia 2011-12-30) has an
  empty selected day (start = end, no step); a selected time on it moves forward by the gap (DOM-16),
  so it never becomes the selected date. Rare, no contradiction in normal use. Test:
  `test/unit/time/time.test.ts` "a date that the zone skips entirely".
- **D13 SUN-4.** An event is the first whole millisecond on the new side of its threshold, found per
  monotonic piece of the elevation (cut at its extrema, sampled every 20 min) and bisected; events
  that the sun only grazes are found too. Tests: `test/unit/sun/events.test.ts`.
- **D14 MAP-10, SRCH-24, C.1.** swisstopo's two approximate formulas are not exact inverses: a round
  trip moves a point by up to 4.4 m at the north-west corner of LV95's area of use (< 1 m within 0.3°
  of Interlaken), more than C.1's "about 0.6 m". Nothing depends on it (SRCH-25 writes the typed
  values). Test: `test/unit/geo/geo.test.ts` "a round trip through LV95".
- **D15 SRCH-22.** Only the listed spellings are recognised ("other spellings MAY"): no leading or
  trailing decimal point, no `−` (U+2212), no `″` written as two apostrophes. Tests:
  `test/unit/geo/geo.test.ts` "coordinates as search text".

- **D16 NET-10.** A failed map tile that is still needed is requested again 1 s after the failure,
  each further failure in a row doubling the back-off up to 64 s; when NET-5, WEB-22 or NET-11 delay
  a retry, the next one also waits at least as long after it as it waited after its predecessor,
  so the gaps between sendings never shrink either.
- **D17 NET-11.** A `Retry-After` the app cannot parse counts as missing (429: 5 s; 503: a failed
  request, no pause); a date at or before the answer's arrival pauses nothing.
- **D18 MAP-14, ABOUT-1.** The attribution card is expanded at every launch and collapses by
  ABOUT-1's rule (5 s of S, the first map gesture or tap) also while the first-run hint holds its
  lines; while `Sun & shade` hides the hint, the card is shown if it is still expanded, else the
  button (MAP-14's example: a pan, then `Sun & shade`, shows the button). `Got it` collapses it.
  Test: `test/unit/app/shell.test.ts`.
- **D19 PSUN-6, PSUN-7.** Every change of the sunshine state is found, however short the shade,
  sun or unknown interval it bounds. Between two neighbouring grid azimuths the horizon is fixed
  (DOM-25: a lower bound linear in the azimuth, one completeness, one upper bound U), so the state
  changes only where e − lower, e − U or e changes sign (e the upper edge). The day is sampled
  every minute with a midpoint; the parabola through the three samples bounds e and the azimuth,
  and a minute whose sun lies clear above every bound of the bins it passes (sun) or at or below
  every lower bound (shade) needs nothing more. In the other minutes the instants at which the
  azimuth crosses a grid azimuth are solved for, and in each piece between them the sign changes
  of the three functions, by false position (Illinois) to about 1 ms; where the parabola says a
  function turns within a piece and comes within 0.001° of 0 (the sun grazing a slope of the
  profile), it is evaluated at the turn and both halves are solved. Over 300 random rugged
  profiles a day took 2 900–3 400 sun positions, fewer than the 4 333 of the earlier scan every
  20 s, which missed an interval shorter than 20 s between two scans. Rejected: a finer scan (the
  cost grows, and some interval is always shorter). On 40 random rugged profiles at 35–72° N, 30
  at 25° S–25° N and 66–80° N and 8 near a zenith passage, the periods agree with a brute force
  every 50 ms, except one day near the zenith where the brute force stepped over an unknown
  interval that a 5 ms scan confirms. Tests: `test/unit/terrain/periods.test.ts` (a 15 s gap of
  shade behind a narrow peak and where the sun only grazes the horizon between two grid azimuths,
  and a 15 s window of unknown state, each wherever it falls against the samples).
- **D20 SHADE-3, HOR-4.** Each cell's line gets one terrain point at exactly 5 m upwind of its
  sample point, the point tracer's first point; with only the line's regular points, steep ground
  at the sample point disagreed with the point state (§7). Test: `test/unit/terrain/overlay.test.ts`
  "SHADE-6".
- **D21 B.7, README 3.10.** `min_point_agreement_percent` traces the two grid azimuths around the
  sun's azimuth (README allows it) and is computed on pinned tiles only: no case asks for it on B.6
  terrain, where rays over plains do not stop early and the check would take minutes per case.
- **D22 HOR-5, PERF-18.** Every point set of B.11 in the Alps counts for PERF-18 (B.11: "the point
  and overlay sets also serve the tile counts of PERF-18"; an earlier reading here, G2, is
  withdrawn). The app's horizon of the crosshair stops rays early where the sun's visibility
  cannot depend on the rest (§7), in the exact form that keeps every sunshine state of the app's
  sun; its yearly envelope takes declinations within ±23.5°. Tests:
  `test/unit/terrain/year-clamp.test.ts`, `test/unit/terrain/perf18.test.ts`.
- **D23 MAP-6, DOM-14.** The last view is stored at every rest of the camera after a move (and when
  a page opens or the page turns hidden): a reload or a closed tab need not fire a hidden event.
- **D24 MAP-1, MAP-8.** Gestures: a tap moves at most 6 pt; a fling needs ≥ 300 pt/s over the last
  80 ms of real time with its last move ≤ 50 ms before the release and glides with a 250 ms time
  constant; a gesture that had two pointers does not fling; only the primary mouse button drags
  (the secondary one rotates in map libraries: here it does nothing, MAP-4). Tests:
  `test/unit/map/gestures.test.ts`.
- **D25 NET-10, MAP-11, MAP-12.** A failed map tile that left the view and is needed again, and every
  needed failed tile when the network returns, is requested at once ("needed again"); an
  unpublished (404) map tile is not requested again in the page load; a tile that failed in this
  page load gets no stand-in until it loads. Tests: `test/unit/map/map-tiles.test.ts`.
- **D26 UI-15, C.7.** The crosshair's Ink stroke is 3 pt (C.7: 2 pt) on a 6 pt Paper edge, so that
  the window's centre pixel is Ink also where the centre falls on a pixel boundary.
- **D27 UI-14, UI-17.** "One line of its content" of a card that gives way is its first text line
  with the card's own bottom padding; the panel's minimum is its pinned first row plus 24 pt.
  Tests: `test/unit/map/layout.test.ts` (C.7's reference layout).
- **D28 SRCH-16, SRCH-20.** Merge radius 250 m (C.5). Results that SRCH-11 leaves out (no name and
  no street, beyond the latitude limit) are not saved: "every result" read as every result the
  search uses. Tests: `test/unit/search/entries.test.ts`, `search-session.test.ts`.
- **D29 DEBUG-3, DEBUG-5, DEBUG-6.** Durations below 10 ms with one decimal (rounded down), below
  1 s in whole ms (down), from 1 s in s with one decimal (half up); memory in whole MiB (half up);
  `Cache <n> day(s)[, <m> MiB]`. Test: `test/unit/debug/debug-lines.test.ts`.
- **D30 SET-8, WEB-13.** The note shows while `My location` is selected and the permission reads
  `prompt` or `denied`; where the browser cannot tell (`unknown`) no note is shown. Selecting `My
  location` calls the location feature's `askFromSettings()` (section 8): a single
  `getCurrentPosition` while the permission reads `prompt` or `unknown`, nothing while it reads
  `granted` or `denied`; its answer is not used (the map does not move, LOC-6).
- **D31 SET-3, WEB-11.** In a choice dialog a tap applies at once; with the keyboard the arrow keys
  only move the mark (browsers click radios on arrow keys) and Enter or Space applies.
- **D32 UI-36, STEPS step 136.** The text roles of the pages: headings 20 pt bold, body text
  (labels, About lines, result titles, the search field, dialog texts) 18 pt, secondary text
  (values, notes, second lines, distances, notices) 17 pt in Slate, on lines of 24 pt; sizes that
  also suit reading outdoors. Step 136 takes the most frequent colour of an element's
  non-background pixels as its foreground; with `text-rendering: geometricPrecision` (C.7)
  antialiased text of 14 to 16 pt often has more pixels of one lighter shade than of its own colour
  (measured in Chromium 1255: Slate won for 6 to 8 of 13 sample texts at 14 pt and 11 to 13 at
  16 pt; on the Search page `Eiger` in Ink at 16 pt lost 25 to 26 and 6 of 7 distances at 16 pt
  lost), and from 17 pt it won for every text measured. Whole-pt line heights keep glyphs on whole
  pixels vertically. Other secondary texts of the website (the panel's values, the progress) need
  17 pt too for step 136, and keep each role one size (UI-36).
  Since 798eb03 the definition of step 136 reads the colour in which the text is drawn, not the
  most frequent one, and STEPS.md 1.2 words step 136 so; the sizes were kept.
- **D33 UI-38, UI-45.** The settings switch is the native checkbox with the role `switch`, drawn by
  its own `appearance: none` box in a 56 × 48 pt touch box: an input made transparent over drawn
  parts has no rendered control for the definitions to operate. The pages' controls have a
  `scroll-margin` of 24 pt, so that a control focused at the edge of a scrolling page is scrolled
  into view with its touch box and focus ring, not only its own box (`focus()` scrolls just far
  enough to show the element).
- **D34 LOC-15.** At most one position per 1 s of S: a position is taken at once when the last one
  taken is at least 1 s old; one that comes sooner waits, and the latest of those is taken 1 s after
  the last (the others are dropped unused, step 206). A position taken at once drops the one that
  waits, whose timer may not have run yet (review of pull request #39). Browsers offer no rate for
  `watchPosition`. Tests: `test/unit/location/core.test.ts`, `controller.test.ts`.
- **D35 LOC-3, LOC-10, WEB-13.** A tap finds location switched off when the browser answers
  `POSITION_UNAVAILABLE`: a tap with access acts at once on what is known, and an "unavailable" of the
  running request within 500 ms of S after it (or after the prompt's grant) makes it the switched-off
  tap (notice, idle). When the running request's last word was "unavailable", the tap first asks the
  browser once more and waits up to 500 ms of S for its answer, so that a tap after location was
  switched on again (the browser reports nothing then) starts waiting. An "unavailable" without a
  tap changes nothing (LOC-3 has no such row). Test: `controller.test.ts`.
- **D36 LOC-8.** A notice stays 10 s of S unless another replaces it; the website cannot tell a
  screen reader (LOC-8 "where the platform can tell"). Its polite status region is always in the
  DOM, so that a new text is announced; it is as large as the notice, so it blocks nothing else.
- **D37 LOC-11, UI-34.** The dot is 20 pt: a 14 pt Here (Stale) disc in a 3 pt Paper ring; the
  accuracy circle is filled at 12 % with a 1 pt outline at 40 %, its outer edge the accuracy's
  radius. Marks outside the window stay placed at their positions, out of view (step 100's "shown").
  The circle is an SVG `<circle>` in an SVG layer of the map's size that clips it: as an element of
  its own (a CSS box of 2r), a coarse accuracy at zoom 17 made a box of tens of thousands of pt,
  beyond the largest layer some browsers draw (WebKit). The circle element keeps its whole geometry
  for the tests' bounds (`#position-accuracy`).
- **D38 LOC-12, WEB-13.** The browser's last known position (`maximumAge: Infinity, timeout: 0`) is
  asked for each time the map is shown with access granted; it is drawn old, never in place of a
  fresh position, and only when newer than the position the app holds. Test: `controller.test.ts`.
- **D39 LOC-3, LOC-7.** Besides the reads at each tap and each return, a change the browser reports
  (the permission's `change` event, a `PERMISSION_DENIED` of the running request) is applied when it
  comes: withdrawn access removes the dot and leaves the button idle without a notice; a grant
  starts the updates while the map is shown. A request refused while access reads allowed (the
  system refusing the browser) answers a tap within D35's 500 ms with `Location access is off for
  Sunshine.`.
- **D40 WEB-13.** Where the browser has no Permissions API (`unknown`), nothing starts at launch
  ("it waits for the first tap"); a tap asks, and access counts as allowed once a position came in
  this launch.
- **D41 MAP-5, LOC-6, LOC-13.** The start view follows the `Start at` of the launch: choosing `My
  location` later does not move the map in this launch. A centring tap of the location button
  counts as a move by the user (it needs a fresh position, so the first fix has come anyway).
- **C1 LOC-15 against two scenarios (PROJ-2).** LOC-15: "The app MUST receive position updates …
  at most one per second". The scenarios `A fresh position turns a waiting button ready and keeps a
  ready button ready` (LOC-3) and `The dot and its accuracy circle show the latest position` (LOC-11)
  report a second position at the same instant of S as the first (step 27 takes no S) and expect it
  drawn at once; LOC-15's own scenario `The app takes at most one position per second` reports three
  at one instant and allows at most one taken then. The website follows LOC-15 (D34): it draws the
  second position 1 s later. Computed at 2 s: the dot at 46.6900° N, 7.8700° E; expected
  46.6830° N, 7.8580° E. Both scenarios fail on every platform that keeps LOC-15.
- **D42 TIME-9, UI-47.** The tape (strip, ticks, hour labels) is drawn on one canvas; the labels are
  no DOM text, because a label scrolled to the tape's edge is text cut by its box. The labels are
  `0.75 rem` and grow with the text size, the 70 pt per hour do not; `#time-tape[data-hour-labels]`
  gives them to the tests.
- **D43 TIME-10.** A tap is a touch within 10 pt and 500 ms of real time. A fling starts at a
  release of ≥ 300 pt/s (velocity of the last 80 ms, last move ≤ 50 ms before release), carries
  v × 0.325 s, slows with a cubic ease-out (150 ms to 1.2 s), never turns back and stops on a step;
  a touch on a flinging tape stops it. The tape cancels the browser's own touch gestures
  (`touchstart` default prevented): Chromium otherwise makes a scroll fling of a fast release, and
  the next tap anywhere only stops that fling and makes no click.
- **D44 PSUN-9, PSUN-10, SUN-6, SUN-9.** As soon as a gesture, fling or animation moves the
  crosshair (DOM-11), the state, the headline and the line show `…` and dotted (the scenario "The
  badge shows … while the map moves" expects it at the first touch, whose first move is 10 pt). A
  zoom about the crosshair (keys, a pinch or wheel that leaves the centre in place) keeps them: the
  crosshair has not moved, and no horizon is being computed (HOR-10, PSUN-9: `…` only while it is).
  An earlier reading here showed `…` for any moving camera; review A found it against PSUN-9. Once
  the camera rests at a location whose complete profile is kept, the values show again without a
  computation. Tests: `test/unit/app/point-moving.test.ts`, `point.test.ts`.
- **D45 UI-18, UI-46.** Each detail cell is one element for assistive technology (`role=group`,
  named `<label> <value>`); the details toggle is a button named `Show details`/`Hide details` with
  the visible text `Details`.
- **D46 TIME-5.** The date field offers 1900-01-01 to 2199-12-31 (TIME-5: at least 2000–2100).
- **D47 TIME-12, UI-46.** The tape's control is a read-only text field with the role `slider`, its
  value `HH:mm` (also `aria-valuetext`), laid over the tape without taking touches; the tape around
  it draws the focus ring. Chromium's accessibility tree takes a slider's value text only from a
  field's value, so a `div` slider with `aria-valuetext` reads as its number there.
- **D48 UI-51.** A badge without an outline paints its fill 1 pt beyond its box (a box shadow of its
  background colour). The badge sits wherever the panel's text puts it, often at a fraction of a
  pixel; a whole edge row would otherwise be one blend of the fill and Paper, and outnumber the few
  pixels of `…`.
- **D49 DEBUG-4, DEBUG-5, WEB-20.** `Horizon` is the worker's real time of the job, `tiles` the
  time during which any of its tile loads (request and decoding) was under way. A horizon's tile
  counts as `memory` when the worker still had it decoded or the page held its file (or 404) before
  the horizon began; a file a request brought while it ran counts as `network`, also when the
  altitude asked for it first (the page cannot tell the browser's cache); a 404, a failure or a tile
  not requested again for the need (NET-10) is `unavailable`. `Memory` is the sum of what the kept
  elevation tiles take now (`app/tile-memory.ts`): the held files and 404s
  (`services/tiles/dem-bytes.ts`), the altitude's decoded tiles, and each worker's decoded tiles,
  which a worker reports to its host in a `memory` message whenever its cache changes (worker B
  adds its own part through its host's `onMemory`). `Sun periods` times `sunPeriods` on the main
  thread. Tests: `test/unit/app/tile-ledger.test.ts`, `tile-memory.test.ts`, `terrain.test.ts`.
- **D50 UI-38, C.7.** `Now` has 10 pt corners (C.7), not a pill's: Chromium drew the arc at the
  middle of a pill's end one pixel lighter or darker from one focusing to the next, and the
  definitions' focus ring check needs the same pixels each time the focus is given.
- **D51 SHADE-12, SHADE-5.** Once the selected time's step is shown, the background day computes
  its night steps first (nearest the selected time first), then the others nearest first, the later
  of two equally near first: a night step needs only the area's own tiles, so it is "ready at once"
  also while daytime steps wait for terrain. Test: `test/unit/overlay/day-manager.test.ts`.
- **D52 SHADE-14.** A new day reuses, per step, every kept day of the same date, zone, cell and step
  whose area overlaps the new one and whose map zoom is the same or higher (never lower), each layer
  clipped to its own area, the first that holds a pixel showing it; while online none with unknown
  cells. The new step computes the cells not wholly inside a reused area. No minimum share and no
  rectangles of the uncovered part (C.3's shipped version): the new cells stay cells of the new area
  with its own sun and data zooms (SHADE-2, SHADE-3 "for the new area"). Through the timing works
  (`services/overlay/works.ts`), the day after a half-screen pan east at Lauterbrunnen on 21 Dec
  takes 0.61 of a fresh day in the browser on flat terrain (PERF-10's CI scenario: 3.05 s of 5.02 s
  and 2.71 s of 4.43 s, medians of 15 runs, on the VM) and 0.74 in Node: lines whose new cells lie
  downwind of reused ones still sweep the reused part's terrain (0.74 of a fresh day's points over
  the day), and each step's layout costs the same in both. Far-field bundling (C.3) would lower
  both days alike. Tests:
  `test/unit/terrain/overlay-day.test.ts`, `day-manager.test.ts`.
- **D53 DEBUG-4, DEBUG-6.** `Grid` is the selected time's step job's own work in the worker without
  the time during which it awaits tile batches (batches awaited side by side count once; summed,
  they once made a night step's `Grid` read 0.0 ms), `image` the time to make its picture; `Day` the real time during which
  some step of the day was being computed (not while it was stopped); `Reused` the mean, over the
  day's ready steps, of the share of the area that reused layers cover. Tests:
  `day-manager.test.ts`, `sun-shade.test.ts`, `overlay-job.test.ts`.
- **D54 DEBUG-7.** A check compares 64 different cells drawn at random over the step's area as the
  picture shows it (the draw is fixed by the step's instant), each with its own layer's sun; cells
  whose eye has no ground height are skipped. A step whose check was abandoned is checked when it
  is shown again; switched off and on, the shown step is checked again. Test:
  `test/unit/overlay/agreement-check.test.ts`.
- **D55 SHADE-12, PERF-7, architecture §6.** Every `Sun & shade` job runs on worker B, the selected
  time's step at the highest priority; when it starts, a background step that B is computing is
  stopped and computed again later (an abandoned computation is no computation, STEPS step 242).
  On F the selected step waited behind the crosshair's horizon, which may wait for a tile without
  end (`the elevation tile … is not answered`): the night step of the selected time was then not
  "ready at once". F and B now compute the horizon and the overlay side by side. Tests:
  `day-manager.test.ts`, the SHADE-11/12 scenarios.
- **D56 SHADE-4, C.3, PERF-9, PERF-10.** Three exact speed-ups of the sweep. (1) The tangent search
  gallops and bisects instead of walking vertex by vertex: on a plain every point is a hull vertex
  and the tangent lies about 5 km away, so a `Normal` day of 400 × 850 pt took 47 s on flat terrain
  and the PERF-10 works ran past STEPS 5.5's 660 s. (2) A segment of 32 points is not read when the
  highest ground in its box (block maxima of the decoded tiles) cannot reach the upper
  edge from the lowest eye still to be decided at the least demanding distance: SHADE-4 compares
  the horizon only with the upper edge, so no state changes (a box with a possible gap is read).
  (3) A line stops once its nearest point reaches the upper edge from the highest eye left at both
  ends of their distances: nearer terrain only raises horizons. A `Normal` day of 400 × 850 pt on
  flat terrain now takes 4.4–5.0 s in the browser on the VM. A reused day finds the cells it must
  compute by segments of 32 cells in z_v's pixels, not cell by cell. Tests: `test/unit/terrain/overlay.test.ts` (the same states with and without
  `maxIn` from high sun to twilight, with a gap; the hull against a brute force on a plain),
  `elevation.test.ts` (`maxIn` bounds every sample).
- **D57 UI-35, step 230.** The legend's swatches have square corners, not C.7's 4 pt ones (corner
  radii are the agent's design, section 4). The browser paints a box snapped to device pixels, so on
  a card at a fractional place a rounded corner's pixel was the card's Paper where step 230, which
  cuts the rounded corners from the unsnapped box, expected Hatch or Fog. Test: the UI-35 scenarios
  of visual-style.
- **G3 STEPS.md 4.3, HOR-8, TIME-15.** An injected horizon "reads no terrain", yet the scenario
  "With the ground height unknown every step that is not night is unknown" injects one and expects
  unknown when every tile fails. Reading: the injected profile replaces the tracing; its ground is
  the altitude's (zoom 12, which the altitude reads anyway), so HOR-8 still applies and no tile is
  read for that horizon. Test: `test/unit/app/terrain.test.ts` "takes an injected profile".

- **D58 TIME-15, TIME-16, TIME-17.** While the camera moves, the strip keeps the states and the
  progress it showed when the camera last rested, whatever the overlay's day does meanwhile (below
  zoom 11 the day manager drops its day at once, SHADE-7). A new date or step during the move shows
  the new day's steps at once: night where it is night, every other step not computed yet, and
  `0 %` while the strip's source is a `Sun & shade` day (it has computed none of them). At rest
  the overlay's day always belongs to the selected date and step. Tests:
  `test/unit/app/point-moving.test.ts`.
- **D59 TIME-7, UI-43.** `OK` in the clock dialog keeps the selected instant when the field holds
  the hour and minute it opened with, however written (`2:30` for `02:30`), so the second
  occurrence of a repeated time stays. A text that is no time keeps the dialog open, marks the field
  invalid and shows under it the inline error `Enter a time from 00:00 to 23:59.` (linked with
  `aria-describedby`; the field keeps the focus). The spec gives no text for it. The dialogs close
  with the native `close()`, which gives the focus back to the chip that opened them, and unmount
  after their `close` event. Tests: `test/unit/time/clock-dialog.test.ts`.
- **D60 UI-2, WEB-9.** The browser moves through the history in two ways UI-2 does not list. (1)
  Forward to an entry of this launch would open a page again without its opening (the Search page
  without its area or keyboard): the history goes straight back by as many entries. (2) An entry of
  an earlier launch (after a reload on a page) shows the map screen; reached while the map screen is
  shown it changes nothing, so the history moves on back, until an entry of this launch or another
  page of the browser. The browser's back on the map screen thus always leaves the website or shows
  a change. The browser's forward button stays enabled and does nothing visible. Test:
  `test/unit/app/navigation-history.test.ts`.
- **D61 WEB-11, UI-38, UI-2.** A page that opens takes the keyboard focus on its title (an `h1` with
  `tabindex=-1`, so a screen reader names the page and the next Tab goes into the page); the Search
  page focuses its field (SRCH-4). A screen shown again gives the focus back to the element of it
  that last had it, without scrolling (the Settings button, the search pill, the `Custom` entry),
  else a page's title. Without this the focus fell on the page's body, as the screen that gave way
  is hidden.
- **D62 TIME-12, WEB-11, UI-46.** On the focused tape, Left and Right act as `Earlier` and `Later`
  (WEB-11), and so do Down and Up, Page Down and Page Up, the keys of a browser's own slider, which
  screen readers send for a slider's adjustments. Home and End do nothing (TIME-12 has no such
  adjustment). The field's text is selected when it takes the focus; its selection is transparent.
  Test: `test/unit/time/tape-keys.test.ts`.
- **D63 ABOUT-2, WEB-2.** The version name is `<version of web/package.json>+<commit>`, semantic
  versioning's build metadata, e.g. `Sunshine 0.2.0+83d240b`: the build reads the checkout's
  abbreviated commit (`git rev-parse --short=7 HEAD`), so each build of another commit reads
  differently. The package version is 0.2.0 for web generation 2; version 1.0.0 is the product
  owner's (as on Android, AND-2). Outside a git checkout the build writes the version alone. Test:
  `test/unit/build/version-name.test.ts`.
- **D64 WEB-22, NET-10, NET-11, LOC-12 (review B10).** The windows of WEB-22, the pauses of NET-11,
  the back-offs of NET-10 and the ages of positions (D10) run on a monotonic clock: in production
  the page's start on the device's clock plus `performance.now()` (`Clock.monotonic`,
  `elapsedClock` in `ports/clock.ts`), so that setting the device's clock neither holds requests
  back, nor shortens a pause, nor ages a position. A `Retry-After` date is read against the device's
  clock and becomes a duration. The device's clock stays for what names a time or outlasts the page
  load: the selected time and `Now`, the age of saved answers (SRCH-21), the launch. The e2e
  build's S never moves back and is its own monotonic clock, so the tests' world is unchanged.
  Tests: `test/unit/net/monotonic-clock.test.ts`.
- **D65 WEB-10, SRCH-29 (review B11; revised after the review of pull request #39).** The search and
  `Clear saved places` wait at most 3 s for the browser to open the places database: another tab
  can hold the open back, and some browsers leave it pending. Then the search goes on without saved
  places and saves none, and `Clear saved places` shows `Saved places could not be cleared. Try
  again.`, its button enabled. A slow open is not the refusal of WEB-10: the places may still be
  there, and SRCH-29 shows `Saved places cleared` only once they are removed. An open that succeeds
  later is used from then on, so the next tap clears them. A browser that refuses the open with an
  error still shows `Saved places cleared` (WEB-10). *Withdrawn:* the first reading, a slow open as
  refused storage; it showed `Saved places cleared` while the places stayed, and they came back
  with the next open. The e2e build's store has no such limit. Test:
  `test/unit/search/places-open-timeout.test.ts`.
- **D66 NET-9, NET-10, ELEV-2 (reviews B8, B12).** A held elevation file that proves undecodable
  (the decoder reads it and it is no tile of ELEV-2) is a failed tile: the page drops it, does not
  request it again for the need that found it, and requests it at the next need. The workers report
  it to the page (`undecodable` in `engine/protocol.ts`), the altitude reports it itself. A decoder
  whose module failed to load is no fault of the file: the tile is unavailable, the file stays held,
  and the next tile loads the module again. Tests: `test/unit/net/tile-memory-bounds.test.ts`.
- **D67 DOM-10, NET-10, MAP-11 (review B24).** What a page load remembers is bounded: at most 4096
  held elevation files and 404s besides the 48 MiB of files (the least recently used leave first,
  and a forgotten 404 is requested again at its next need); the failed elevation tiles of the latest
  4 epochs of each need, 4096 at most; 2048 failed map tiles (a tile that failed longer ago than
  that may show an enlarged parent while it loads again, unlike D25). Tests:
  `test/unit/net/tile-memory-bounds.test.ts`.
- **D68 SET-7 (review B25).** A wake lock that the browser releases while it is still wanted is asked
  for once more, and then not again until it is wanted anew (the page visible again, the map screen
  back, the switch on again), so a browser that releases at once is not asked in a loop. A release
  that fails is ignored. Test: `test/unit/app/keep-screen-on.test.ts`.
- **D69 UI-46, UI-38, WEB-11 (review B14).** The overlay toggle is WAI-ARIA's radio group: one stop
  of the Tab key, the selected segment; the arrow keys (right and down, left and up) move to the
  other segment, round, and select it; Enter and Space select the focused segment. A segment's focus
  ring lies inside the segment, as the toggle clips what lies outside it (review B4). Tests:
  `test/unit/overlay/toggle-keys.test.ts`; the WEB-11 and UI-38 scenarios.
- **D70 PERF-19 (review B26).** The cache budgets are fixed, not halved by `navigator.deviceMemory`
  as §10 once said: held files 48 MiB (and D67), the altitude's 16 decoded tiles, worker F's 64 and
  worker B's 96 (512 KiB to 1 MiB each), the kept days at least 4 within 64 MiB (PERF-11): about
  200 MiB in the worst case. PERF-19's web check runs on the reference laptop (PERF-1);
  `deviceMemory` exists in Chromium only, not in Safari, the other reference browser; and decoded
  caches smaller than a horizon's 18–53 tiles would decode tiles again within one horizon, and fewer
  kept days would break PERF-11's recall.
- **D71 ABOUT-1, UI-50, WEB-11, UI-38 (review B3).** A first-run hint or an attribution card that
  leaves the screen while it holds the keyboard focus (after `Got it`, or at the end of the 5 s)
  hands the focus to the attribution button that takes its place, so that the keyboard does not
  start over at the page's top. The 5 s of ABOUT-1 run as written, also while the focus or a pointer
  is in the card. Suggestion for the product owner: WCAG 2.2.1 (Timing Adjustable), which the spec
  does not adopt, would have the 5 s stand still while a keyboard, screen-reader or mouse user is in
  the card; ABOUT-1 would need a sentence for it. Tests: `test/unit/app/top-card.test.ts` (D71); the
  focus move checked in the e2e build (`Got it` and the 5 s with the focus in the card).
- **C2 UI-18 against UI-14 and UI-47 (was G5, review B6).** At very large text sizes in a low
  window, such as 400 % zoom on 1280 × 800 (320 × 200 CSS px), row 1, row 2 and the buttons keep
  their size (UI-14) and leave the compact panel 24 pt, less than its 48 pt date/time row. Then
  UI-18 ("The row MUST stay at the top of the panel while the rest of the content scrolls"), UI-14
  (room for the buttons) and UI-47 ("No text is cut off") cannot all hold. Met rarely: by users of
  large zoom levels in small windows. Reading: only while the room inside the panel is lower than
  the row, the panel scrolls as a whole, the row included (`data-unpinned`, set by the layout
  controller with `panelUnpinsRow` of `ui/layout.ts`); whenever the row fits it stays pinned, also
  with almost no room below it, as UI-18 has it. At 320 × 256 the panel holds 60 pt inside its
  padding: a one-line row (57 pt, `11:00`) stays pinned with 3 pt to scroll below it; a row whose
  chips wrap to two lines (113 pt, `12:00` is wider) scrolls with the panel. The spec does not adopt
  WCAG 1.4.10 (Reflow). Tests: `test/unit/map/panel-unpin.test.ts`; both cases measured in the
  production build.
- **D72 UI-50, UI-14, UI-17, MAP-14, ABOUT-1 (review B13; spec draft 0.11).** While the layout
  does not show the top card, the first-run hint or the attribution card, for lack of room (UI-14,
  UI-17), the attribution button shows at once, as UI-50 says since draft 0.11, so that ABOUT-1's
  example holds: the attribution is never off the screen. The layout controller tells the top card
  at each layout whether it has room (`setTopCardRoom`). The hidden card keeps its state: it still
  collapses after its 5 s or at the first map gesture or tap, and the button stays. When the top
  card has room again, the hint or the still expanded card shows and the button leaves. A tap on
  the button while the top card has no room expands the card, which stays hidden, and its 5 s count
  from the tap; while the hint holds the top card, it shows nothing more. Before draft 0.11 the
  button showed only after the hidden card's 5 s, and for a hidden hint only after the card's 5 s
  from the launch (G6 of the generation); in those 5 s no attribution was on the screen. Tests:
  `test/unit/app/top-card.test.ts` (block "UI-50 (draft 0.11), D72", with a property test that
  exactly one of the hint, the card and the button is visible); UI-14's scenarios of low windows.
- **D74 TIME-5, TIME-7, UI-46.** Names the spec does not give, for assistive technology: the date
  dialog is named `Choose the date` (TIME-5's title) and its field `Date`; the clock dialog is named
  `Choose the time` and its field `Time, 24-hour clock, HH:MM`, so that a screen reader says which
  form the text takes (D1). In `ui/time/DateTimeRow.tsx`.
- **D75 UI-46, SRCH-3, MAP-14.** Region names for assistive technology: the search results list is
  `Results` (`ui/search/SearchPage.tsx`), the first-run hint `First-run hint` (MAP-14's and UI-20's
  title, `ui/shell/TopCard.tsx`), and the map `Map` (role `application`, described as `map`,
  `ui/map/MapView.tsx`).
- **D76 UI-46, SRCH-3.** The count of the search results is announced for screen readers as
  `1 result` or `<n> results` when it changes (`ui/search/SearchPage.tsx`); nothing is announced for
  no result, which shows its own text.
- **D77 PERF-2, PERF-8, SHADE-8 (review B16).** The pictures of shown steps are made on worker B and the main
  thread only draws them. Made on the main thread, a picture took one long task per shown step
  (review B16: 155–213 ms at the first rest, 58–98 ms per step while the tape was dragged over a
  computed `Fast` day, worst frame gap 83 ms). A job sent `alongside` runs in the running job's
  pauses, so a picture does not wait for a step (the reason the pictures were on the main thread);
  it first takes the worker's messages, so a cancelled one is skipped, and a step job leaves the
  time of pictures made in its pauses out of its own (DEBUG-4 `Grid`; `image` is now the worker's
  time to make the picture). One picture at a time, the step shown last asked next, three kept.
  Measured in Chromium, a drag simulated as one new step per frame for 60 frames, on the 4-core VM
  at load 24: main-thread time per frame 27 / 92 / 166 ms before and 0.0 / 0.1 / 0.6 ms after for
  400 × 850, 1280 × 720 and 1920 × 1080 pt; long tasks 4 / 60 / 60 before and 0 / 1 / 4 after; worst
  frame gap 100 / 217 / 333 ms before and 17 / 50 / 100 ms after. The strip's lookup of the
  crosshair's cell (TIME-15, once per step result, cached) built the whole cell layout of the
  step, one pass over the area's outline (256 points) per line: `layoutCells` now gathers every
  line's range in one pass over the outline, to the same values (`stripRanges`), and 144 lookups
  take 7.6 ms instead of 81 ms (Node); the worker's steps and the pictures lay out faster too.
  *Rejected:* a third worker for pictures (more memory and start-up for what B's pauses give);
  cancelling a picture half made for a newer step (during a drag none was ever finished).
  Tests: `test/unit/workers/host.test.ts`, `test/unit/overlay/overlay-job.test.ts`,
  `test/unit/overlay/pictures.test.ts`, `test/unit/terrain/overlay.test.ts` (the layout to the
  bit), the SHADE-8 and SHADE-11 scenarios.
- **D78 D9, WEB-6 (review of pull request #39).** Vite's dev server (`npx vite`, which the guide
  names for running the app from the source) injects each imported style sheet as an inline
  `<style>` element, and D9's `style-src 'self'` blocks them: from the source, the app ran
  unstyled (Chromium 159: 12 blocked `<style>` elements, no style sheet applied, the body in Times
  New Roman). A plugin of `vite.config.ts` that applies to the dev server alone (`apply: 'serve'`)
  adds `'unsafe-inline'` to `style-src` in the page the dev server serves, and fails loudly when
  `index.html` no longer has `style-src 'self';`. `index.html`, both builds and `vite preview` keep
  the policy as written: the built policy is the source's, byte for byte. *Rejected:* a nonce
  (`html.cspNonce` for the dev server, with the same transform of the policy to name it), more
  parts for no gain on a local server; hashes, which change with every edited style. Tests:
  `test/unit/build/dev-server-csp.test.ts`; `test/unit/build/version-name.test.ts` (D9).
- **C3 PERF-10 against SHADE-3 with DOM-13.** PERF-10's 70 % rests on C.3's pan spike (the uncovered
  half: 43–63 % of a sweep). That spike computed the uncovered part as an area of its own, with z_v
  only within it and 1.5 km beyond. For new cells, DOM-13 makes the computed area the whole new
  visible area, and SHADE-3 then asks for z_v across it, the covered part included. Built that way,
  a reused step does about 0.70 of a fresh step's work on PERF-10's view: its cells 0.50, but 0.78
  of its lines and 0.70 of their zoom-14 samples, as the afternoon's lines cross the covered half;
  far bands about 0.9, the per-step work around the cells about 1, night steps 0.71.
  - So the CI check comes and goes on the same code: 0.71–0.72 or a pass. Locally: 0.68–0.76 in
    Node and 0.61–0.68 in Chromium (web-findings.md).
  - No change within the rules gives the check a margin. Without far bands at all it would be 0.66;
    with every per-step cost proportional to the cells, about 0.63.
  - Classified C: the requirement's figure was measured with a method that the rules binding the
    method exclude.
  - For the product owner (PROJ-6): allow a reused day's new cells the bands of the uncovered part,
    as C.3 measured, or set PERF-10's ratio or its CI view by what the rules allow. The test is
    unchanged (TEST-7).
  - Decided in draft 0.11 (0fb9b3f): PERF-10 is at most 80 %, and its scenarios check 0.8
    (change `follow-spec-0-11`). The measured 0.61–0.76 is within it.
