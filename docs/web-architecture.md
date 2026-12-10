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
  geo/           sphere (DOM-3), mercator (DOM-5/6/8 pixels, tile keys, wrap, DOM-2), map-scale, visible-area
                 (DOM-13), lv95 (MAP-10, SRCH-24), coord-format (MAP-10), coord-parse (SRCH-22/23)
  time/          zone (instant ↔ wall clock in an explicit zone via Intl.formatToParts, DOM-16), day (DOM-17/19,
                 TIME-13 rounding), text (DOM-18, TIME-2, DOM-33 nearest minute)
  sun/           noaa (DOM-20, no ΔT), refraction (DOM-21/22), thresholds (DOM-23), events (SUN-4/5, roots < 1 s)
  elevation/     terrarium (DOM-8, ELEV-2), dem-heights (§2), interpolate (bilinear at pixel centres, ≤ 4 tiles),
                 elevation (ElevationService: decoded LRU, in-flight sharing, ELEV-4 parent resampling, ELEV-6)
  horizon/       height-bound (DOM-25), profile (HOR-1, DOM-25), trace (HOR-2..7: bands, exact early termination,
                 gaps and bounds; a 2-azimuth variant)
  sunshine/      state (DOM-26, PSUN-2), periods (PSUN-6/7), strip (TIME-14/15 from a profile or a day)
  overlay/       grid (SHADE-1 rotated cells, gnomonic lines), plan (bands, upwind cut, bundles), sweep (one line
                 range), night (SHADE-5), packed (2 bits), image (north-up Mercator RGBA), reuse (SHADE-14), day
  search/        normalize (SRCH-8/18), photon (SRCH-11), entries (SRCH-12..17), saved-index (SRCH-19), fit-zoom
  settings/      schema (SET-5 table, SET-19 validation), codec;  text/ numbers (DOM-32/33), panel and debug texts
src/engine/      engine.ts createEngine(deps): horizon, overlay steps, images, agreement cells; webp.ts (jsquash);
                 protocol.ts (jobs, tile RPC). In a worker in the app, in-process in tests and the case runner
src/ports/       index.ts (Ports), clock, work, transport, connectivity, visibility, geolocation, storage,
                 wake-lock, platform, horizon-override; browser/ = the real ones, the only code that may touch
                 Date.now, setTimeout, fetch, navigator.*, localStorage, indexedDB, visibilityState
src/services/    main thread, environment-free given Ports (unit-tested in Node with fakes)
  net/           network (NET-5 in progress, WEB-22 windows, NET-11 pauses, NET-6 timeouts on S, NET-9, held and
                 dropped requests, slowed signal), servers (NET-3 hosts and limits)
  tiles/         dem-bytes (DemTileSource for main and workers: in-flight sharing NET-4, held bytes, 404 records,
                 NET-10 failure memory per need epoch), map-tiles (needed set, back-off NET-10, MAP-11)
  workers/       pool (engine workers F and B, jobs, cancellation, tile RPC), engine.worker.ts
  storage/       settings-store (SET-17..19), places-db (IndexedDB, WEB-10); location (LOC-2/3, WEB-13); search (SRCH-5)
src/app/         state (signals) and controllers: altitude (ELEV-7/11), horizon (HOR-10, 4 profiles), overlay
                 (SHADE-11..15 day manager, kept days), notices, attribution, launch (UI-8, MAP-5)
src/ui/          map/ (camera, renderer, gestures, keyboard, marks), panel/ (chips, badge, headline, tape, footer,
                 details), top/, pages/, dialogs/, layout (UI-13/14/17), motion (Web Animations), icons/
src/main.ts      reads settings synchronously, builds services from `#ports`, mounts the map screen
test/cases/      the case engine (exists) and kinds/ adapters calling core/ and engine/
test/unit/       Vitest unit and property tests (fast-check)
test/world/      e2e only, trust-critical with the definitions: sim clock, servers, geolocation, fault layers,
                 install.ts (the e2e `#ports`), api.ts (§5)
test/support/    b6-terrain.ts (B.6, shared by case adapters and sim servers), webp-node.ts, serve.mjs, reporter
test/steps/      playwright-bdd step definitions (trust-critical)
```

**Rules.** `core` imports only `core`; `engine` imports `core`; `services` import `core`, `engine/protocol`
and `ports` (interfaces); `ui` and `app` never call browser APIs that `ports` covers. Enforced by
ESLint `no-restricted-imports` per folder and `no-restricted-globals`/`-properties` (Date.now,
`new Date()` without argument, local-time Date getters, setTimeout, setInterval, fetch,
navigator.geolocation/permissions/onLine/wakeLock, localStorage, indexedDB, visibilityState,
`resolvedOptions().timeZone`) outside `ports/browser/`. `requestAnimationFrame` and
`performance.now` only in `ui/motion.ts`, `ui/map/renderer.ts` and engine timing.
*Rejected:* a services-first layout where calculations read tiles or time themselves (the case
runner could not call them without the browser); one package per area (no gain at this size).

**What the case runner calls** (README section 3; "the same code the app uses"). Each adapter
builds a fresh `ElevationService` or `createEngine` per case with `ctx.tiles.source` (README 2.4),
the Node WASM decoder of §2, and for synthetic terrain `heights: b6Terrain(input.terrain)`:

| Kind | Code |
| --- | --- |
| `sun-position`, `sun-events`, `day-steps` | `core/sun` (noaa, refraction, thresholds, events) on `core/time/day.dayWindow(date, zone)` and `daySteps` |
| `sun-periods`, `point-state` | `engine.horizon` (dem or synthetic terrain) or `core/horizon/profile.uniform(horizon_deg)`, then `core/sunshine` periods or state, with `core/sun` or the synthetic sun |
| `terrarium-decode`, `height-bound` | `core/elevation/terrarium.heightOf`, `core/horizon/height-bound` |
| `elevation` | `ElevationService.heightAt` (dem; `samples` and synthetic tiles through a decoded-tile source), `tilesFor`, `interpolate.weights` |
| `horizon` | `engine.horizon(at, { azimuths })`; `eye_m` from its result (HOR-2) |
| `overlay` | `engine.overlayStep` (all lines, one thread) → cells with sample points and states; `min_point_agreement_percent` by `engine.agreementCells` (2-azimuth tracer, B.7) |
| `map-scale`, LV95 kinds, `coordinate-text`, `coordinate-search`, `distance` | `core/geo` map-scale, lv95, coord-format, coord-parse, sphere |

The engine samples ground heights through `core/ports/height-field.ts`
(`sampler(zoom).at(gx, gy)` in global pixel coordinates, `NaN` = missing); the DEM implements it
with tiles, `b6Terrain` analytically. The tracers are the same code either way (TEST-4 allows
replacing the elevation source).

## 2 WebP elevation tiles (ELEV-2, WEB-7)

**Decision.** `@jsquash/webp@1.5.0` (Apache-2.0; libwebp 1.1.0 compiled by Emscripten,
decode-only `codec/dec/webp_dec.wasm`, 137 960 bytes, 50 KB gzip). `core/ports/webp-decoder.ts`
declares `WebpDecoder = (bytes: Uint8Array) => Promise<Rgba | null>`, which `ElevationService` takes
by injection; `engine/webp.ts` `createWebpDecoder(module: WebAssembly.Module)` wraps jsquash's
`init(module)` + `decode`, for the page, the workers and Node alike. libwebp's RGBA output is the
stored samples: no colour management (it applies no ICC profile), no premultiplication (the tiles
are opaque), no resampling (the tile's own 512 px). Only the compilation differs by environment:
the page compiles `webp_dec.wasm?url` once with `WebAssembly.compile(await (await fetch(url))
.arrayBuffer())` (robust to hosts without `application/wasm`) and posts the `WebAssembly.Module` to
the workers; Node compiles `readFileSync(require.resolve(...))` (`test/support/webp-node.ts`).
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
   (DOM-7), each drawn 256 px scaled by `2^(z − (n − 1))`; a loading, not-failed tile MAY show its
   nearest loaded ancestor enlarged; a failed tile stays blank, also while retried (MAP-11).
2. `canvas#overlay-layer`: the shown overlay image(s) placed by their Mercator corners,
   `imageSmoothingEnabled = false` (nearest, SHADE-8), opacity as the element's CSS `opacity`
   (change = one composite, no recomputation, SET-9). Images are opaque Shade/Hatch on transparent.
3. `svg` marks in this order: accuracy circle `#position-accuracy`, dot `#position-dot`, sun line
   `#sun-line` (dash pattern from the crosshair's centre, UI-16), crosshair `#crosshair` (32 × 32).

Camera (`ui/map/camera.ts`): centre (lat, continuous lon), zoom z ∈ [5, 17], viewport W × H CSS px;
world 512·2^z px (the spec's convention, DOM-5, so no zoom offset); `project`/`unproject` exact
Web Mercator; centre clamped to ±85.0511287798° (DOM-2). Canvases at `devicePixelRatio`.
`text-rendering: geometricPrecision` everywhere text is measured (C.7).

**Input** (Pointer Events only; touch and mouse alike): drag pans; release velocity from the
pointer samples of the last 80 ms of real time (event timestamps) → fling when ≥ 300 pt/s and the
last move was ≤ 50 ms before release (exponential decay, real-time motion); two pointers pinch
about their midpoint; tap = down/up within 10 pt and 500 ms; double tap = second tap within 250 ms
of S and 30 pt → +1 zoom about the tapped point, animated ≤ 250 ms; a single tap/click centres
(MAP-8) when the 250 ms of S pass without a second tap; wheel: `deltaY` normalised to px, 100 px
(one notch) = 1 level about the pointer, animated ≤ 200 ms, `ctrlKey` (trackpad pinch) follows
proportionally without animation; keys on the focused `#map` (`tabindex=0`,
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
  readonly clock: Clock;                 // S: now(): epoch ms; setTimeout(fn, ms); clearTimeout(h)
  readonly work: Work;                   // begin(label) → end(); track(label, promise)
  readonly transport: HttpTransport;     // send(req, signal) → { status, headers, chunks } | network error
  readonly connectivity: Connectivity;   // online(): boolean; onChange(cb)  (DOM-29)
  readonly visibility: Visibility;       // visible(): boolean; onChange(cb)  (DOM-30, WEB-8)
  readonly geolocation: GeolocationPort; // access(): Promise<Access>; request(); watch(cb, err); clear()
  readonly storage: { kv: KeyValueStore; places: PlacesDbFactory };
  readonly wakeLock: WakeLockPort;       // available(); acquire(); release()
  readonly platform: { timeZone(): string; reducedMotion(): Signal<boolean>; versionName: string };
  readonly horizonOverride: (at: LatLon) => HorizonProfile | undefined;   // production: () => undefined
}
```

| Seam (STEPS 4.6 item 5) | Production | e2e build |
| --- | --- | --- |
| S | `Date.now`, `setTimeout` | `SimClock`: S stands still; a heap of timers by (due, seq) |
| Network, terrain | `fetch(url, FETCH_INIT)`, streamed body | `SimServers` in the page: rules of 6.2, request log, places, synthetic tiles encoded as lossless WebP, pinned files from `/__testdata/` |
| Horizon profiles | none | `horizonOverride` from the world (within 0.00001°, STEPS 4.3) |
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

**Idle (STEPS 5.2).** `Work` counts labelled tokens, held by: each worker job (until its result or
cancel acknowledgement); every awaited async browser API (`createImageBitmap`, IndexedDB,
`WebAssembly.compile`, `import()`, `document.fonts.ready`); each real-time motion (Web Animations'
`finished`, camera and tape animations); the renderer from a state change to its drawn frame (not
while hidden); sim-server synthesis. Not: a request waiting for S, a held answer (step 10), an open
permission prompt, the button's pulse. `idle()` resolves when no token and no timer due ≤ S remain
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

`web/test/world/api.ts` declares exactly this (every property `readonly` there, omitted here);
`test/world/install.ts` implements it in the e2e build. The step definitions use nothing else of
the app. Unused, it changes nothing: it adds no listener and no timer, and only answers calls.
Instants are epoch ms of S, durations ms, positions decimal degrees, points page CSS px.

```ts
export type Host = 'tile.opentopomap.org' | 'tiles.mapterhorn.com' | 'photon.komoot.io';
export interface LatLon { lat: number; lon: number }
export interface Point { x: number; y: number }
export type TileKey = string;                                           // "z/x/y"
export type Connectivity = 'online' | 'offline' | 'no-internet';       // steps 5, 7
export type Access = 'not-decided' | 'granted' | 'refused' | 'refused-for-good';  // step 26; precise = approximate
export type PromptAnswer = 'allow' | 'refuse' | 'refuse-for-good' | 'close';      // step 29 on the web

/** Fetched by the e2e entry at every page load, before the app starts, through the binding
 *  window.__sunshineWorldAtLaunch() that the definitions expose with page.exposeBinding. */
export interface WorldAtLaunch {
  launch: number;                 // 1, 2, … in the scenario (WEB-22 counts per launch)
  now: number;                    // S at this launch (step 1; S carries across launches)
  timeZone: string;               // step 2: the zone this launch keeps (DOM-15)
  connectivity: Connectivity;
  rules: AnswerRule[];            // in the order given; `next` rules with their remaining count
  tileVersions: { kind: 'map' | 'dem'; key: TileKey; version: number }[];          // step 19
  terrain: TerrainSpec;
  horizons: InjectedHorizon[];
  location: { switchedOn: boolean; access: Access;
              lastKnown: { at: LatLon; accuracyM: number; receivedAt: number } | null };  // step 28
  storage: { refused: boolean;                       // step 40
             clearBeforeLaunch: boolean;             // step 42: site data cleared while closed
             failNextRemoval: 'saved-places' | null; // step 41
             seed: StorageSeed | null };             // applied once, with the app's own codecs
  device: { insets: { top: number; bottom: number; left: number; right: number };
            wakeLockAvailable: boolean; visible: boolean };                        // steps 44, 50, 55
}
export interface StorageSeed {
  settings?: { setting: string; value: string }[];  // step 33 rows; Last view as "lat, lon, zoom";
                                                    // "unreadable" stores a value of another type
  settingsUnreadable?: true;                        // step 34
  savedAnswers?: { text: string; rounded: LatLon; receivedAgoMs: number; places: PlaceRow[] }[];  // 36
}
export interface PlaceRow {         // step 18; '' for <empty>, '  ' for <blank>
  osm: string; lat: number; lon: number; key?: string; value?: string; type?: string; name?: string;
  street?: string; housenumber?: string; city?: string; county?: string; state?: string;
  countrycode?: string; extent?: [west: number, north: number, east: number, south: number];
}
export type RequestMatch =          // STEPS 3.6
  | { every: Host } | { next: Host; count: number }
  | { mapTiles: true; zooms?: [number, number]; key?: TileKey }
  | { demTiles: true; zooms?: [number, number]; key?: TileKey }
  | { searches: true; q?: string };                                     // q decoded
export type AnswerRule = { match: RequestMatch } & (                    // one aspect each (6.2)
  | { status: number; header?: string }                                 // step 8; "Name: value"
  | { delayMs: number }                                                 // step 9
  | { hold: true } | { refuse: true } | { networkError: true }           // steps 10, 11, 12
  | { defect: 'unreadable-body' | 'undecodable-file' | { imagePx: [number, number] }
            | { topLeftHeightM: number } }                              // step 15
  | { addHeader: string } | { fileKiB: number } | { places: PlaceRow[] });  // steps 16, 17, 18
export type TerrainSpec =
  | { plain: number }                                                   // step 20, m
  | { synthetic: { anchor: LatLon; rows: TerrainRow[] } }               // step 21 (B.6)
  | { pinned: string[] };                                               // step 22, sets of B.11
export type TerrainRow =
  | { part: 'ground' | 'plain'; heightM: number }
  | { part: 'sector'; fromM: number; toM: number; azimuths: [number, number];
      height: { m: number } | { aboveEyeM: number } | { atDeg: number } }
  | { part: 'band'; northFromM: number; northToM: number; heightM: number }
  | { part: 'no-heights'; fromM: number; toM: number; azimuths: [number, number] };
export interface InjectedHorizon {                                      // steps 23, 24
  at: LatLon; rows: { azimuths: [number, number]; angleDeg: number; upperDeg: number | null }[];
}
export interface LoggedRequest {                                        // STEPS 4.2
  seq: number; launch: number;
  sentAt: number;                 // S when the app handed it to the transport (STEPS 5.4)
  host: Host | 'other'; url: string;                   // url as sent, percent-encoding included
  appHeaders: Record<string, string>;                  // headers the app set (NET-2: none)
  init: Record<string, string>;                        // mode, credentials, cache, redirect, referrerPolicy
  wire: { referer: string | null; origin: string | null; preflight: boolean };  // the model of §4
  inProgressAtSend: number;       // this host's requests in progress, this one included (NET-5)
  end: { at: number; outcome: 'answered' | 'failed' | 'cancelled' | 'offline'; status?: number } | null;
}
export type WorkName = 'sun' | 'altitude' | 'horizon' | 'sun-periods' | 'overlay'
  | 'fresh-day' | 'day-after-pan' | 'fresh-day-after-pan';             // STEPS 6.16, in its order
export interface WorkRequest {
  work: WorkName; warmups: number; repetitions: number;
  batch?: number;                 // runs per sample (sample = total / batch), for sub-ms works
  view: { widthPt: number; heightPt: number; zoom: number; centre: LatLon; at: number;
          resolution: 'Fast' | 'Normal' | 'Detailed' };                // step 194
}
export interface WorkMeasurement {
  coldTiles: TileKey[];           // distinct elevation tiles read in the cold run (step 198)
  samplesMs: number[];            // real time of the work, without waits for tiles
  medianMs: number;
}

export interface SunshineTestApi {
  contract: 1;
  ready: Promise<void>;           // the map screen is mounted and the launch's own work started
  clock: {
    now(): number;
    advance(ms: number): Promise<void>;          // STEPS 5.4; resolves with the app idle at now + ms
    advanceTo(t: number): Promise<void>;         // rejects when t < now()
    advanceToNextDue(limit: number): Promise<number | null>;  // next due instant ≤ limit, then idle
  };
  idle(realTimeLimitMs: number): Promise<void>;  // rejects with Error('busy: <labels>') at the limit
  busy(): string[];
  world: {
    snapshot(): WorldAtLaunch;                   // the world now, carried into the next launch
    setTimeZone(zone: string): void;             // the device's zone; the running app keeps its own
    setConnectivity(c: Connectivity): void;      // fires online/offline as the app sees them
    addRule(rule: AnswerRule): void;
    answerHeld(host: Host): void;                // step 13
    resetRules(match: RequestMatch): void;       // step 14
    changeTile(kind: 'map' | 'dem', key: TileKey): void;  // step 19: new content and validators
    setTerrain(t: TerrainSpec): void;
    setHorizon(h: InjectedHorizon): void;
    setLocationSwitch(on: boolean): void;
    setLocationAccess(a: Access): void;          // a change outside the app (LOC-7)
    reportPosition(at: LatLon, accuracyM: number): void;  // reaches the app only while it watches
    promptOpen(): boolean;                       // step 31
    answerPrompt(a: PromptAnswer): void;         // step 29
    receivingPositions(): boolean;               // step 32
    failNextRemoval(what: 'saved-places'): void;
    setInsets(i: WorldAtLaunch['device']['insets']): void;
    setVisible(visible: boolean): void;          // steps 55-57
    wakeLockHeld(): boolean;                     // step 161
  };
  net: {
    log(): LoggedRequest[];                      // this launch; the definitions join the launches
    violations(): string[];                      // other hosts, tiles outside the sets (STEPS 4.7)
  };
  camera: {
    get(): { lat: number; lon: number; zoom: number; bearing: 0; tilt: 0 };   // steps 141-143
    project(at: LatLon): Point;                  // where the map draws the position now
    unproject(p: Point): LatLon;
    metresPerPt(lat: number): number;            // DOM-5 at the current zoom
  };
  tape: { pointAt(t: number): Point | null };    // the strip at that instant; null outside the span
  stored: {
    savedPlaces(): Promise<{ key: string; title: string }[]>;                       // step 179
    savedAnswers(): Promise<{ text: string; rounded: LatLon; receivedAt: number }[]>;  // step 180
  };
  app: {
    versionName(): string;                       // for <version>
    errors(): string[];                          // uncaught errors and rejections (STEPS 4.7)
    openedAddresses(): string[];                 // links activated (step 111), not loaded in e2e
  };
  works: { measure(r: WorkRequest): Promise<WorkMeasurement> };   // the app's code (§6)
}
declare global { interface Window { __sunshineTest?: SunshineTestApi } }
```

**Drawn states (UI-54), in both builds as attributes of the elements with the test ids:**
`#sun-line[data-style=solid|dashed|dotted][data-azimuth=<deg>][data-length=<pt>]`;
`#sun-state[data-state=sun|shade|night|unknown|not computed]`;
`#position-dot[data-fresh=fresh|old][data-lat][data-lon]`, `#position-accuracy[data-radius-m]`;
`[data-symbol=<name>]` on `#settings-button`, `#location-button`, `#attribution-button`;
`#location-button[data-icon=pulsing|dimmed|steady]`;
`#time-tape-strip[data-steps]` = JSON `[[startEpochMs, state], …]` for every step of the selected day;
`#time-tape[data-hour-labels="0 1 … 23"]`; `#time-tape-needle[data-time=<epoch ms>]` (TIME-11).
Overlay and colour checks read screenshots (`#overlay-layer` is a canvas).

**Contract for the definitions (input and lifecycle).** Each scenario: a new browser context
(fresh storage = fresh install), `viewport` 400 × 850, `hasTouch`, `deviceScaleFactor` 1, locale
`en-US`; `context.route` refuses every host but the e2e origin (STEPS 4.7). Launch = a new page,
`exposeBinding('__sunshineWorldAtLaunch')`, `goto(origin)`, `await __sunshineTest.ready`, then σ.
Close and reload: read `net.log()` and `world.snapshot()` first. A drag without a fling holds still
≥ 100 ms of real time before release; a fling releases ≤ 16 ms after moves faster than 2000 pt/s;
taps of one step are simultaneous on S; wheel steps send `deltaY = ∓100` per notch. The date field
`#date-dialog-field` is `<input type="date">` (fill `YYYY-MM-DD`); the time field
`#time-dialog-field` is a 24-hour text field (fill `HH:MM`, §11 D1). Sliders are
`<input type="range">`: `input` events follow the drag, `change` is the let-go (SET-9).

## 6 Workers (WEB-8, PERF-2, SHADE-12)

| Thread | Runs |
| --- | --- |
| Main | UI, camera, S and every timer, all HTTP, `dem-bytes`, altitude (zoom-12 tiles decoded here, ≤ 4 per location, ≈ 7 ms each; the value is then synchronous, ELEV-7, PERF-4), sun position and events, sun periods and strip from a profile (HOR-10: no tile read on date change), the `Sun & shade` day manager and kept days (packed grids), search, storage |
| Engine worker F (foreground) | crosshair horizon (HOR-10), the overlay of the selected time, overlay images for shown steps, timing works |
| Engine worker B (background) | the other steps of the `Sun & shade` day, nearest to the selected time first, later of two equal first; the agreement check (DEBUG-7, 2-azimuth tracer) |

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
re-request a tile that failed for the same purpose and epoch (NET-10, ELEV-11). Leaving the app
(page hidden) neither stops nor discards anything; browsers may slow it (WEB-8).

**Selected time on both workers.** The sweep splits by line ranges with far-field bundles fixed by
line index (C.3), so splitting gives identical grids (a property test checks split = unsplit). The
first implementation uses F alone; the split over F and B is switched on if the device check of
PERF-7 on the Android phone needs it (§7).

**Timing works** (`works.measure`, STEPS 6.16) build a fresh engine in F (main for `sun` and
`altitude`) on the world's tiles, run once cold (distinct tiles recorded), warm up, and time each
repetition with `performance.now` where the work runs, without tile waits. Chromium coarsens
`performance.now` to 100 µs without cross-origin isolation: `altitude` uses `batch: 1000`.

## 7 Overlay algorithm and cost (3.7, PERF-7..11, C.3)

Per step (C.3's convex-hull directional sweep): plan cells rotated with the sun's azimuth at the
area's centre (SHADE-2), lines c pt apart, cells c pt along them, sample point in the middle,
gnomonic lines (great circles), exact positions every 32 samples → load the area's own z_v tiles
(z_min for the exact upwind cut) → upwind tiles band by band (z_v to 1.5 km beyond the edge, then
12, 11, 10; ELEV-4) → sweep each line from far upwind keeping the upper hull of g = h − c·s², a
cell's horizon being the tangent from its eye; per-line nearest upwind gap gives HOR-6/7 bounds →
2-bit states. Far field beyond 6 km bundled by powers of two of lines (SHADE-3's sideways
allowance). Night steps (SHADE-5): z_v ground heights only. Image per shown step: north-up in the
area's Mercator pixels, 1 px per pt, hatching phase on global Mercator pixels so stripes continue
across areas (UI-35). Kept days: packed grids per (area, date, cell, step), least recently used
out, never the shown day, ≥ 4 (PERF-11) within 64 MiB. Reuse after a pan (SHADE-14) as in C.3.

**Measured inner loop:** V8 (Node 22.23.5), bilinear sample + hull step + tangent, 24–36 ns per
sample (min–median, 7 runs of 3.15 M samples) on the VM; ≈ 50 ns planned with tiles and gaps.

| Budget (laptop; Android browser ×2, WEB-21) | Samples (C.3, zoom-14 lines, cut) | CI VM, 1 thread | Laptop (≈ 1.5× VM) | Android browser (≈ 3× slower than laptop) |
| --- | --- | --- | --- | --- |
| PERF-7 `Normal` ≤ 500 ms (≤ 1 s) | 3.9–6.8 M | 195–340 ms | 130–230 ms | 390–690 ms (split over 2 workers: ≈ 55 %) |
| PERF-7 `Detailed` ≤ 1 s (≤ 2 s) | ≈ 2× `Normal` | 390–680 ms | 260–460 ms | 0.8–1.4 s |
| PERF-7 `Fast` ≤ 250 ms (≤ 500 ms) | ≈ ½ `Normal` | 100–170 ms | 65–115 ms | 200–350 ms |
| PERF-7 night ≤ 20 ms (also CI) | 85 000 bilinear samples + image | ≈ 8–12 ms | ≈ 6–8 ms | ≈ 20 ms |
| PERF-9 day ≤ 110 s (≤ 220 s), SHOULD | ≈ 140 swept + 148 night steps | ≈ 40 s | ≈ 28 s | ≈ 85 s |
| PERF-10 pan day ≤ 70 % of fresh (ratio, CI on flat terrain) | uncovered half: 43–63 % of a sweep (C.3) | — | — | — |
| PERF-8 show a computed step ≤ 100 ms | image of 340 000 px in F, ≈ 5–15 ms, transferred as `ImageBitmap` | | | |

The cost columns are estimates from the measured inner loop and C.3's sample counts; the manual
check of PERF-7 on the phone decides whether the two-worker split is switched on. *Rejected:*
per-cell rays or profiles, GPU shadow maps, viewport-only terrain, zoom-12 samples everywhere,
images per step in kept days (C.3's table).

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
JSON parse error = unreadable answer = failed (NET-9).

**Location (WEB-13).** `navigator.permissions.query({name: 'geolocation'})` at launch, at each tap
and on return to the foreground (LOC-7): `granted` → start `watchPosition({enableHighAccuracy: true,
maximumAge: 0})` while the map is visible (positions throttled to 1 per s of S, LOC-15); `prompt` →
a tap calls `getCurrentPosition` (the browser's prompt); `denied` → refused for good. Errors:
`PERMISSION_DENIED` then `prompt` → refused, would ask again; then `denied` → refused for good;
`POSITION_UNAVAILABLE` → switched off (`Location is switched off.`); `TIMEOUT` ignored (no timeout
set). A position's age runs on S from its arrival (LOC-12: F = 30 s). Last known position: only when
granted, `getCurrentPosition({maximumAge: Infinity, timeout: 0})`, drawn old. Updates stop when the
page is hidden or a page replaces the map. Notices without `Settings` (WEB-13), `role="status"`.

## 9 Build and tests

**Toolchain (pinned exactly, each release ≥ 2 weeks old).** TypeScript 6.0.3, Vite 8.4.0, Vitest
5.1.1, fast-check 4.10.3, Preact 11.2.0 + @preact/signals 2.11.4 (JSX by `jsxImportSource`),
@jsquash/webp 1.5.0, @fontsource/atkinson-hyperlegible-next and -mono 5.3.0 (OFL-1.1),
@material-symbols/svg-400 0.49.0 (Apache-2.0), @playwright/test 1.65.1, playwright-bdd 9.2.1,
ESLint 10.15.0, typescript-eslint 8.74.0, Prettier 3.10.1. *Rejected for the UI:* plain DOM (more
code for pages and lists), Lit (shadow DOM in the way of test ids and focus), React (size).

**Vite.** `base: './'` (any static host and sub-path, WEB-2); `build.target: 'es2023'`;
`worker.format: 'es'`; `assetsInlineLimit: 0` (fonts, wasm and icons as files from the own origin,
WEB-6); `define: { __SUNSHINE_VERSION__ }` from `web/package.json` (ABOUT-2 `Sunshine <version>`);
`resolve.alias['#ports']` = `src/ports/browser/index.ts`, or `test/world/install.ts` when
`mode === 'e2e'` (`outDir: 'dist-e2e'`, source maps). A build check fails when `dist/` contains
`__sunshineTest` or `test/world`.

**Static files (9.4).** `index.html` with `<meta name="robots" content="noindex, nofollow">`,
`<meta name="color-scheme" content="light">`, `viewport-fit=cover`, and a CSP meta
(`default-src 'self'; connect-src 'self' https://tile.opentopomap.org https://tiles.mapterhorn.com
https://photon.komoot.io; img-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval';
worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'`) that enforces NET-3 and
PRIV-1 in the browser; `public/robots.txt` = `User-agent: *` / `Disallow: /` (WEB-2); hashed JS,
CSS, the wasm, the fonts (fontsource `latin` + `latin-ext` woff2 of the weights used; the latin file
holds − … · © ° ’ – ×, §11 D2) and the ≈ 12 icons inlined as SVG from
`@material-symbols/svg-400/rounded/*.svg` (`?raw`; C.6). No service worker (STORE-6).

**Playwright.** `testDir = defineBddConfig({ features: process.env.FEATURES_DIR ?? 'test/features',
steps: 'test/steps/**/*.ts', tags: '@web' })`: the directory into which `tools/generate-features.mjs`
writes the runnable copies (with `@<ID>`, `@case`, `@timing`, STEPS 2.7); `bddgen` makes them specs.
Projects `functional` (`grepInvert: /@timing/`, fully parallel) and `timing` (`grep: /@timing/`,
`workers: 1`). Browser: Playwright's Chromium headless shell 159.0.8154.6 (rev 1255) from
`npx playwright install --with-deps chromium`, never `/opt/pw-browsers/chromium-1243`.
`webServer`: `node test/support/serve.mjs` serving `dist-e2e/` and `spec/testdata/` read-only under
`/__testdata/` (`no-store`), `reuseExistingServer: false`. Each agent sets its own
`SUNSHINE_E2E_PORT`/`SUNSHINE_DEV_PORT` (46 000 + 10 × its number), `strictPort` everywhere. `@case`
scenarios call `runCase` of `test/cases/engine` with the same adapters in the worker's Node process
(no page). A reporter writes the report of `tools/report-format.md`.

**CI (proposal).** `web-unit` (lint, typecheck, unit and harness self-tests, case runner);
`web-build` (`vite build`, build checks, `web/dist` as artifact, 9.4); `web-e2e` (`vite build --mode
e2e`, `playwright test --project=functional --shard=i/4`, 4 jobs); `web-timing` (serial, PERF-1).

## 10 Risks and order of implementation

| Risk | Mitigation |
| --- | --- |
| Idle misses some async work → steps read too early | every awaited browser API through `work.track`; two-macrotask stability; a harness self-test per kind of work; busy labels in failures |
| PERF-7 on the Android browser (estimate 390–690 ms of 1 s) | line split over F and B is designed in; manual check early in `web-overlay` |
| Whole-day work in scenarios exceeds the real-time limit (STEPS 5.5) | idle limit 120 s by default, 600 s for steps that start a day; scenarios use `Fast`, night or small windows (STEPS 7.6) |
| Synthetic terrain on a plain needs ≈ 150 tiles per horizon (no early stop) | the sim servers encode tiles with jsquash's lossless encoder (e2e only) in a test worker, cached by pixel content (a plain is one encoding) |
| Modelled wire headers (NET-2) diverge from Chromium | the transport model self-test of §4 |
| Gesture recognition on real-time timestamps | the input contract of §5; recogniser unit tests |
| PERF-10's CI ratio (C.3: 43–63 % against 70 %) | reuse computes only uncovered lines; interleaved repetitions in the timing job |
| Memory (PERF-19): two decoded caches + bytes + kept days ≈ 200 MiB worst case | byte budgets per cache, halved when `navigator.deviceMemory` ≤ 4; manual check |
| libwebp 1.1.0 (CVE-2023-4863) | WASM sandbox, single trusted host, range check; rebuild later |

**Order** (rows of `docs/roadmap.md`; each step ends testable):

1. `web-calculations`: `core/` (geo, time, sun, elevation with the decoder, horizon, sunshine,
   coordinates, search parsing, map scale), `engine.horizon`, the adapters of every kind but
   `overlay` → those cases pass in `npm run test:cases`.
2. Ports, `Work`, `SimClock`, the sim servers, `test/world/api.ts`, the e2e build, `serve.mjs`, and an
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
- **D8 WEB-11, UI-52.** One wheel notch (100 px) zooms exactly 1 level, animated ≤ 200 ms; keyboard
  pans and zooms happen at once (UI-52 lists no keyboard motion).
- **D9 NET-3, PRIV-1.** A Content-Security-Policy meta limits `connect-src` to the three servers.
- **D10 LOC-12.** F = 30 s, measured on S from the position's arrival, not from the browser's
  `Position.timestamp`.
- **D11 PERF-4, PERF-1.** Sub-millisecond works are timed in batches of 1000 runs (coarsened
  `performance.now`).
- **G1 MAP-12, WEB-22.** "Its own request limits" can include NET-5's in-progress limits, under
  which a slow server alone would show `Loading slowed to spare the free map servers.` whenever 5
  elevation requests are in progress for 2 s. Met by users on slow connections in normal use.
  Reading: only WEB-22's start windows count; NET-5 queueing never shows the notice.
