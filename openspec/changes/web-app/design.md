# Design: the website of Sunshine

This document and `spec/SPEC.md` are all that the implementers of the work packages share. Each
package brief in `packages/` refers to sections of this document by their number (D1 to D10).
Where this document and the spec disagree, the spec applies and the disagreement is reported
(GEN-1). Where a package finds that an interface of D4 or D5 cannot work, it keeps the interface,
adds what it needs as an optional member, and reports the change in its delivery; it never changes
an existing member on its own, because the other packages of its wave build against it.

## Context

- The website is generated from the spec alone (GEN-7). No earlier implementation is read.
- 1143 web scenarios exist: 921 behaviour scenarios, 185 case scenarios over 96 cases, 37 manual
  checks. They use 193 of the 212 steps that exist on the web. A behaviour scenario has 6.9 steps
  on average and 18 at most. The most used steps are 102 (644 times), 52 (586), 79 (581),
  100 (401) and 51 (333).
- The work is done by helper agents, each in its own worktree and with a fresh context, who do
  not talk to each other (GEN-13). Their only shared sources are the spec, `openspec/STEPS.md`,
  this document and their brief.
- The machine: Node 22, pnpm 10.28.0, 4 cores, 15 GB. Playwright's Chromium is preinstalled
  under `/opt/pw-browsers`; **no agent runs `playwright install` locally**. CI (GitHub Actions,
  4-core Ubuntu runners) installs its own pinned Chromium, Firefox and WebKit.
- Spikes that back the decisions below were run on 2026-12-15 with the pinned versions of D1:
  a Vite build with Preact, signals, a module worker, the bundled fonts and the WebP decoder;
  the type check; `node --test` on `.ts` files; a page served only by Playwright routes from a
  fixed HTTPS origin, with requests of the page to the three servers intercepted; the seed read
  by a synchronous request in an init script; CDP time zone, font size, safe-area insets, device
  metrics and two-finger touch; bit-exact decoding of a pinned tile in Node (5.9 ms a tile).

## Goals / Non-Goals

**Goals**

- Every web scenario and case passes as written, in a report that the report check accepts
  (QA-3, GEN-15).
- One build: the files that the tests run are the files that are published (4.6: the hook changes
  no behaviour).
- Calculations exist once, as pure code, and run unchanged in workers, in the case runner and in
  the timing job (QA-4, 4.6 item 6).
- Every wait, age, window and timeout of the app runs on one clock that the tests own (QA-6).
- Packages of one wave own disjoint files and meet only at the interfaces of D4 and D5.
- Few dependencies; each pinned exactly; each licence fits the notice list of CFG-3.

**Non-Goals**

- Nothing of the apps: no kept tiles, no regions, no `Offline maps` (SITE-2).
- No service worker and no offline use beyond the browser's HTTP cache (SITE-2, NETW-5).
- No server-side code, no analytics, no account (SITE-1, PRIVACY-1).
- No map library, no UI component library, no date library (D1).
- No screenshot comparison against stored images: checks read colours and geometry (6.11).

## Decisions

### D1 Stack

`web/` is **its own pnpm project** (`web/package.json`, `web/pnpm-lock.yaml`,
`"packageManager": "pnpm@10.28.0"`, `"engines": { "node": ">=22.20.0" }`). There is no workspace
file at the root: the root `pnpm install --frozen-lockfile` keeps installing only the shared
tools, so CI's fast shared jobs stay as fast as they are. Alternative considered: a pnpm workspace
with `web` as a member; rejected because every root install would then install the website's
toolchain, and the root lockfile, which the shared checks pin, would change with every web
dependency.

Every version below was read from the npm registry on 2026-12-15 and installed in a spike.
Versions are pinned exactly (no `^`), and the lockfile is committed.

| Purpose | Choice | Version | Licence | Why, and what was rejected |
| --- | --- | --- | --- | --- |
| Language | TypeScript, `strict`, type check only (`tsc --noEmit`) | `typescript` 7.0.2 | Apache-2.0 | Types carry the interfaces of D4 between packages. `erasableSyntaxOnly` and `verbatimModuleSyntax` are on and imports name the `.ts` file, so Node 22 runs the same sources without a compile step (unit tests, case runner). |
| Build | Vite, `base: './'` | `vite` 8.4.3 | MIT | Static files for any path on GitHub Pages (SITE-1); module workers and wasm assets without plugins. No plugin is used: JSX comes from `tsconfig.json` (`"jsx": "react-jsx"`, `"jsxImportSource": "preact"`). Fallback if a later Vite needs it: `@preact/preset-vite` 2.10.6. |
| UI | Preact with signals; logic in plain TypeScript controllers, views as components | `preact` 11.3.0, `@preact/signals` 2.12.0 | MIT | Small, the matching HTML elements stay under our control (SITE-4), signals give fine updates while the map moves (BUDGET-3). React rejected for size; a framework-less DOM rejected because 137 test ids over 5 pages are easier to keep right as components; Svelte and Solid rejected for their compilers (one more tool between the source and the tested build). |
| Map | **Our own renderer on Canvas 2D**: raster tiles on a `<canvas>`, the overlay on a second `<canvas>`, the crosshair, sun line, sun symbol and position dot as SVG/DOM above them | none | | See "Why no map library" below. |
| Workers | Module workers started with `new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })`, a pool of `clamp(floor(hardwareConcurrency / 2), 1, 3)` | none | | SITE-3, BUDGET-3. Workers compute only; they never fetch, never read a clock and never set a timer (D5). No `SharedArrayBuffer`: GitHub Pages cannot send the headers it needs. |
| WebP decoding | libwebp compiled to WebAssembly, decoder only, the same module in workers and in Node | `@jsquash/webp` 1.5.0 (import `@jsquash/webp/decode.js` only) | Apache-2.0 (libwebp: BSD-3-Clause) | TERR-1 needs the exact bytes. A browser's own decoder (`createImageBitmap`, canvas) may apply colour management or premultiplied alpha and differs between engines; Node has none. One decoder everywhere makes cases, timing and app agree bit for bit. Spike: pinned tile `12/2137/1445`, pixels equal to case `ref-42-interlaken`. The wasm file (138 KB) is an asset of our own origin (SITE-1). |
| Storage | Settings and small flags in `localStorage`; saved places and answers in IndexedDB, through our own thin wrapper | none | | Settings must be read before the first map frame (VIEW-9), which only a synchronous store gives. 20 000 places and answers (step 258) do not fit `localStorage`. `idb-keyval` rejected: two object stores with an index are 150 lines of our own. |
| Font | Atkinson Hyperlegible Next and Mono, variable, WOFF2, bundled | `@fontsource-variable/atkinson-hyperlegible-next` 5.3.1, `@fontsource-variable/atkinson-hyperlegible-mono` 5.3.1 | OFL-1.1 | LOOK-2. Served from our origin (SITE-1). |
| Font, two glyphs | `′` (U+2032) and `″` (U+2033) from Noto Sans, declared as a face of the family `Atkinson Hyperlegible Next` with `unicode-range: U+2032-2033` | `@fontsource/noto-sans` 5.3.1 (`noto-sans-latin-400-normal.woff2`, 13 KB) | OFL-1.1 | Atkinson Hyperlegible Next has no glyph for the two marks that EARTH-5 writes; see D9 gap 1. |
| Icons | Material Symbols Rounded as SVG files, inlined at build time | `@material-symbols/svg-500` 0.51.0 | Apache-2.0 | LOOK-2. SVG, not the icon font: no ligature text for a screen reader, exact names for the readable states `symbol` and `symbol-set` (10.3). |
| Time zones | Our own code over `Intl.DateTimeFormat` with an explicit `timeZone` | none | | CLOCK-1 to CLOCK-4. Every calculation takes the zone's rules as an argument, so a case's device zone needs no global state. `Temporal` is not in every browser of SITE-1; a date library would bring its own zone data. |
| Sun | Our own implementation of the formulas that SKY-1 names | none | | QA-4: the cases are the oracle. `astronomy-engine` rejected: SKY-1 names its formulas. |
| Unit tests | `node --test` on `.ts` files (Node 22 strips the types); `node:assert/strict` | none; `fast-check` 4.11.0 for properties | MIT | No test framework to install or configure; the same runner as `tools/`. Vitest rejected as one more toolchain beside Playwright. |
| Cases | Our own runner in Node, TOML read with `smol-toml` | `smol-toml` 1.9.1 | BSD-3-Clause | D6.1. |
| Scenarios | Playwright Test with **our own thin Gherkin runner** on the generated feature files | `@playwright/test` 1.63.0 | Apache-2.0 | D6.2. 1.63.0 is the version whose Chromium (revision 1243, 153.0.8010.12) is the one preinstalled here; CI installs the browsers of the same version. `playwright-bdd` and Cucumber rejected: both match steps by their own expressions, while the vocabulary already has a matcher that the lint uses (`tools/spec/lib/steps-doc.mjs`); using it makes "the step that ran is the step of STEPS.md" true by construction, and the report writer needs the feature's own names anyway. |
| Lint and format | Biome | `@biomejs/biome` 2.6.11 | MIT OR Apache-2.0 | One fast tool. ESLint rejected: `typescript-eslint` 8.76 does not accept TypeScript 7. |
| Boundaries | `web/scripts/check-boundaries.mjs`, no dependency | none | | Enforces the import rules of D3 and the seam of D5 by reading the sources. |
| Node types | | `@types/node` 22.20.8 | MIT | Tests and scripts. |

Runtime dependencies in the published files: Preact, signals, the WebP decoder, the three font
packages and the icons. Everything else is a development dependency. `web/scripts/notices.mjs`
writes the list of CFG-3 (`Open-source licences`) at build time from the lockfile's production
dependencies and their licence files; a dependency without a licence file fails the build.

**Why no map library.** MapLibre GL 6.22.0 (BSD-3-Clause) was the candidate. It is rejected
because the scenarios read what a library hides or decides for itself:

- every frame the map draws, with its camera, its tile keys and their bounds on the screen
  (steps 238 to 240, 4.6 item 9), and pixels of the frame (steps 135, 146, 239);
- a failed map tile stays blank in Fog, also where a tile of a lower zoom is loaded, and is
  requested again by the app's own growing waits (NETW-6, NETW-8, step 169), so tile loading,
  retries and timeouts must be the app's and run on S (5.1: "a map library's retry does not run
  on S");
- request limits and windows per server (NETW-4) count every map tile request;
- gesture timing (tap against double tap, the rest of VIEW-8, flings) must run on S;
- WebGL adds an engine difference (SITE-1) and a context loss to handle, for a map that is
  north-up, flat, raster only (EARTH-4, VIEW-6).

What we need is small: Web Mercator with 512 pt tiles (EARTH-4), a tile pyramid on a canvas,
pointer gestures. It is package 21.

### D2 Project layout and commands

```
web/
  package.json  pnpm-lock.yaml  tsconfig.json  vite.config.ts  biome.json  index.html  README.md
  public/robots.txt                      SITE-1
  src/
    main.ts                              entry: builds the platform (D5), starts the app or the works mode
    worker.ts                            entry of the compute workers
    core/                                pure calculations (D3)
    platform/                            the seam: the only code that touches clocks, timers, the network, workers, storage, browser state
    testhook/                            the hook's contract and its installation (D5.3)
    data/                                request scheduler, elevation store, map tile loader, Photon client, saved places, settings store
    engine/                              compute protocol, point service, overlay engine, works
    state/                               the app's state and controllers
    ui/                                  components: shell, map, panel, chrome, pages, look
  scripts/                               check-boundaries.mjs, notices.mjs, scenarios.mjs, cases.mjs, timing.mjs, shards.mjs, verify-report.mjs
  tests/
    .features/                           generated by tools/spec/generate.mjs at each run, not committed
    selftest/                            features of the harness's own steps (never in the report)
    stub/                                the stub page of the self-test (D6.2)
    harness/                             world, servers, HTTP cache, idle, runner, reporter (D5, D6)
    steps/                               step definitions, one file per group of D6.2
    cases/                               case runner and one file per case kind
    proof/                               the harness proof (D6.5)
    weights.json                         measured scenario durations for sharding
    .cache/  ../reports/  ../test-results/   written by runs, not committed
```

Unit tests stand beside their module as `<name>.test.ts`.

`web/package.json` scripts (each is the one command of DX-1 or a step of the local check). All
are run as `pnpm --dir web <script>` from the repository root.

| Script | Command | Rule |
| --- | --- | --- |
| `setup` (CI and a developer's machine; **never run in the generation's container**) | `playwright install --with-deps chromium firefox webkit` | DX-1 install, with `pnpm --dir web install --frozen-lockfile` before it |
| `build` | `node scripts/notices.mjs && vite build` | DX-1 build |
| `dev` | `vite` (a local server) | DX-1 run |
| `preview` | `vite preview` (the built files) | DX-1 run |
| `lint` | `biome ci . && node scripts/check-boundaries.mjs` | fast job |
| `typecheck` | `tsc --noEmit -p tsconfig.json` | fast job |
| `test:unit` | `node --test "src/**/*.test.ts" "tests/**/*.test.ts" "scripts/**/*.test.mjs"` | fast job |
| `test:cases` | `node scripts/cases.mjs` (options `--case <name>`, `--failed`) | QA-4, DX-2 |
| `test:scenarios` | `node scripts/scenarios.mjs` (options `--name`, `--rule`, `--capability`, `--failed`, `--shard n/m`, `--project`, `--headed`) | DX-2 |
| `test:selftest` | `node scripts/scenarios.mjs --selftest` | D6.2 |
| `test:timing` | `node scripts/timing.mjs` | BUDGET-2 |
| `test` | unit tests, cases, self-test, scenarios, timing, in that order | DX-1 tests |

`./scripts/verify-local.sh` at the root stays the one command for every CI check (GEN-9, D7).

### D3 Module map

Layers, from the bottom. A module imports only from its own layer's allowed list; the boundary
check (`web/scripts/check-boundaries.mjs`) fails the lint on any other import and on any use of
a forbidden global.

| Layer | May import | Must not import or use |
| --- | --- | --- |
| `core/` | `core/` only | Everything else. No DOM, no `window`, `document`, `navigator`, `fetch`, `Worker`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date.now`, `new Date()` without an argument, `performance`, `localStorage`, `indexedDB`, `Math.random`, no `Intl` outside `core/time.ts`. |
| `platform/` | `core/types.ts` | `data/`, `engine/`, `state/`, `ui/`. It is the only layer that may use the globals above. |
| `testhook/` | `core/`, `platform/`, type-only imports of `engine/` and `state/` | `ui/` |
| `data/` | `core/`, `platform/` (types and the `Platform` object it is given) | `engine/`, `state/`, `ui/`, every global above |
| `engine/` | `core/`, `platform/` types, `data/` | `state/`, `ui/`, every global above |
| `state/` | `core/`, `platform/` types, `data/`, `engine/` | `ui/`, every global above |
| `ui/` | everything above it | every global above except the DOM itself (`document`, elements, events); time, timers, frames, storage, network and workers come from `Platform` |
| `worker.ts` | `core/`, `engine/compute-worker.ts` | everything else |
| `tests/` | `core/types.ts`, `data/*-format.ts`, `testhook/contract.ts`, `tools/spec/lib/`; the case runner and the proof also `core/` as `ctx.calc`; the tile maker's round-trip test also `core/webp.ts` and `core/terrarium.ts` | the rest of `src/` (the harness drives the built files, not the sources). The scenario harness does its own arithmetic (`tests/harness/geo.ts`): a check never computes its expected value with the app's code. |

The modules. "Owner" is the package that writes the module's real code (`packages/`); package 04
creates every file marked 04 as a typed stub first. Tests: every module has unit tests beside it;
the rules and scenarios it serves are in its owner's brief.

| Path | Responsibility | Interface | Owner |
| --- | --- | --- | --- |
| `src/core/types.ts` | Shared value types | D4.1 | 01 |
| `src/core/earth.ts` | Web Mercator at 512 pt, limits, distances, map scale, LV95 (EARTH-1 to 4, EARTH-6) | D4.1 | 14 |
| `src/core/coords.ts` | Coordinate formats and the parsing of FIND-6 (EARTH-5, FIND-6) | D4.1 | 14 (format), 16 (parse) in two files: `coords.ts`, `coords-parse.ts` |
| `src/core/time.ts` | Zone rules, selected day, steps, wall-clock formats (CLOCK-1 to 4) | D4.1 | 14 |
| `src/core/sun.ts` | Sun position, apparent elevation, events, day length (SKY-1 to 4) | D4.1 | 14 |
| `src/core/terrarium.ts`, `src/core/webp.ts` | Terrarium decoding, the WebP decoder's wrapper (TERR-1) | D4.2 | 03 |
| `src/core/terrain.ts` | Decoded tiles, TERR-2 fallbacks, altitude (TERR-2, TERR-3), tile read counting (BUDGET-5) | D4.2 | 15 |
| `src/core/horizon.ts` | Horizon of a point (TERR-4, TERR-5) | D4.2 | 15 |
| `src/core/sunshine.ts` | State of a point, sun periods, day steps (LIGHT-1 to 3, INFO-6) | D4.3 | 19 |
| `src/core/overlay.ts` | Overlay grid and the cells of one step (OVL-3, OVL-4) | D4.3 | 19 |
| `src/core/search.ts` | Query normalisation, results, merging, saved matches, distance text (FIND-4, FIND-5, NETW-7) | D4.4 | 16 |
| `src/platform/*` | Clock, busy tracker, network, workers, storage, browser environment | D5.1 | 01 |
| `src/testhook/contract.ts`, `install.ts` | The hook | D5.3 | 01 |
| `src/app/context.ts`, `compose.ts` | The app's services and the order in which they are built | D4.5 | 04 |
| `src/data/settings-format.ts`, `settings.ts` | Stored settings and kept state: format, store (CFG-1, STATE-3, STATE-4) | D4.6 | 04 (format), 22 (store) |
| `src/data/places-format.ts`, `places.ts` | Saved places and answers in IndexedDB (FIND-5, CFG-2) | D4.6 | 04 (format), 24 (store) |
| `src/data/scheduler.ts` | Per-server limits, windows, timeouts, retries' waits, pauses (NETW-4, 6, 8, 9), slowed state (STATE-2) | D4.7 | 17 |
| `src/data/connectivity.ts` | Online and offline as the app sees it (STATE-2) | D4.7 | 17 |
| `src/data/elevation.ts` | Raw elevation tiles by need, requested once (NETW-3, NETW-8, TERR-2) | D4.7 | 17 |
| `src/data/maptiles.ts` | Map tiles for the view: loading, blank tiles, retries (NETW-6, NETW-8, VIEW-6) | D4.7 | 17 |
| `src/data/photon.ts` | The search request (NETW-7, FIND-2) | D4.7 | 17 |
| `src/engine/compute-api.ts`, `compute-worker.ts`, `compute-client.ts` | The jobs of the workers and their protocol (SITE-3) | D4.8 | 20 |
| `src/engine/stats.ts` | Computations, timings and tile counts for the debug box and the hook (CFG-4, 4.6 item 11) | D4.8 | 20 |
| `src/engine/works.ts`, `works-periods.ts`, `works-overlay.ts` | The works of 6.16, through the app's code (4.6 item 6) | D4.8 | 20 (`works.ts`: sun, altitude, horizon), 26 (`works-periods.ts`), 27 (`works-overlay.ts`: the overlay and the days) |
| `src/engine/point.ts` | Altitude, horizon, periods and strip of the crosshair (INFO-1, INFO-2, INFO-6 to 8) | D4.9 | 20 (altitude), 26 (the rest) in two files: `point-altitude.ts`, `point.ts` |
| `src/engine/overlay-engine.ts` | The overlay's days, steps, kept days, reuse (OVL-2, OVL-6 to 9) | D4.9 | 27 |
| `src/state/router.ts` | Pages, dialogs, history, back, Escape (VIEW-1 to 5, SITE-3) | D4.10 | 18 |
| `src/state/camera.ts` | Camera, its rest, its motions, start view, last view (VIEW-6 to 9, EARTH-2, EARTH-4) | D4.10 | 21 |
| `src/state/selection.ts` | Selected time and day, `Now`, the zone (CLOCK-1 to 4, INFO-4, INFO-11) | D4.10 | 23 |
| `src/state/location.ts` | Location button, permission, positions, notices (POS-1 to 5, SITE-5) | D4.10 | 28 |
| `src/state/search.ts` | Typing, pause, saved matches, answers, choosing (FIND-1 to 7) | D4.10 | 24 |
| `src/state/wake-lock.ts` | `Keep screen on` (CFG-2) | D4.10 | 22 |
| `src/ui/look/*` | Tokens, type, fonts, icons, primitives: button, icon button, dialog, switch, slider, page frame, focus ring (LOOK-1 to 6, SITE-4) | D4.11 | 18 |
| `src/ui/App.tsx` | The shell: the map screen and the open page (VIEW-1) | D4.11 | 04, then 18 |
| `src/ui/map/MapView.tsx`, `tiles-canvas.ts`, `gestures.ts`, `keys.ts`, `Crosshair.tsx` | The map, its gestures and keys, the crosshair (VIEW-6, VIEW-7, SITE-4, EARTH-4) | D4.11 | 21 |
| `src/ui/map/OverlayLayer.tsx`, `overlay-paint.ts` | Drawing the overlay (OVL-3, OVL-5, LOOK-3) | D4.11 | 27 |
| `src/ui/map/SunLine.tsx` | Sun line and sun symbol (INFO-10) | D4.11 | 26 |
| `src/ui/map/PositionDot.tsx` | Position dot and accuracy circle (POS-4) | D4.11 | 28 |
| `src/ui/chrome/MapScreen.tsx`, `layout.ts` | The floating elements' layout and giving way (VIEW-10, VIEW-11) | D4.11 | 25 |
| `src/ui/chrome/SearchPill.tsx`, `SettingsButton.tsx`, `FirstRunHint.tsx`, `Attribution.tsx`, `OfflineNotice.tsx`, `SlowedNotice.tsx` | Those elements (VIEW-10, VIEW-12, VIEW-13, STATE-2, SRC-2) | D4.11 | 25 |
| `src/ui/chrome/LocationButton.tsx`, `LocationNotice.tsx` | Location button and notices (POS-1 to 3) | D4.11 | 28 |
| `src/ui/chrome/OverlayToggle.tsx`, `StatusCard.tsx` | Toggle, status card, notice, legend (OVL-1, OVL-2, OVL-5, OVL-6) | D4.11 | 27 |
| `src/ui/chrome/DebugBox.tsx` | Debug box (CFG-4) | D4.11 | 29 |
| `src/ui/panel/SunPanel.tsx`, `DateChip.tsx`, `TimeChip.tsx`, `NowButton.tsx`, `DateDialog.tsx`, `TimeDialog.tsx`, `TimeTape.tsx`, `tape-gestures.ts`, `Details.tsx` | Panel frame, chips, dialogs, tape mechanics and labels, details (INFO-3 to 5, INFO-9, INFO-11) | D4.11 | 23 |
| `src/ui/panel/StateBadge.tsx`, `Headline.tsx`, `TapeStrip.tsx`, `TapeProgress.tsx` | Badge, headline, strip colours, progress (INFO-6 to 8) | D4.11 | 26 |
| `src/ui/pages/SettingsPage.tsx`, `CustomResolutionPage.tsx`, `ChoiceDialog.tsx`, `About.tsx`, `LicencesDialog.tsx` | Settings (CFG-1 to 3, OVL-9) | D4.11 | 22 |
| `src/ui/pages/SearchPage.tsx` | Search page (FIND-1, FIND-3, FIND-4) | D4.11 | 24 |

Accessibility (LOOK-5) is not a module: each component's owner gives it its role, name, value,
focus order and touch target, with the forms of D8; package 34 closes what the scenarios of
`look-and-accessibility` still find.

### D4 Interfaces

The signatures below are binding. Package 04 copies them into the files named in D3 (types and
function signatures exactly; bodies that throw `new Error('not implemented: <name>')` for
functions, inert objects for services). Doc comments name the rule that defines the meaning; the
rule's text decides every detail that a signature leaves open. Angles are degrees, azimuths
clockwise from north, heights metres, instants milliseconds since the Unix epoch.
`ReadonlySignal` and `Signal` are those of `@preact/signals` (only `data/`, `engine/`, `state/`
and `ui/` use them; `core/` never does).

#### D4.1 Core: types, earth, time, sun

```ts
// core/types.ts
export interface LatLon { readonly lat: number; readonly lon: number }
/** A point of the Web Mercator plane in pt at a map zoom: the world is 512 * 2^zoom pt wide (EARTH-4). */
export interface WorldPoint { readonly x: number; readonly y: number }
export interface TileKey { readonly z: number; readonly x: number; readonly y: number }
export type Instant = number;
export interface LocalDate { readonly y: number; readonly m: number; readonly d: number }
export interface LocalTime extends LocalDate { readonly h: number; readonly min: number; readonly s: number }
export type SunState = 'sun' | 'shade' | 'night' | 'unknown';
export type StepState = SunState | 'not computed';
export interface ViewArea { readonly centre: LatLon; readonly zoom: number; readonly widthPt: number; readonly heightPt: number }
export const tileId = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

// core/earth.ts
export const MAX_LATITUDE = 85.0511287798;                       // EARTH-2, the literal of the spec
export const MIN_ZOOM: number; export const MAX_ZOOM: number;     // EARTH-4
export function clampLatitude(lat: number): number;
export function wrapLongitude(lon: number): number;
export function worldSize(zoom: number): number;
export function project(p: LatLon, zoom: number): WorldPoint;
export function unproject(w: WorldPoint, zoom: number): LatLon;
export function metresPerPt(lat: number, zoom: number): number;  // case kind map-scale
export function distanceMetres(a: LatLon, b: LatLon): number;    // EARTH-6, case kind distance
export function wgs84ToLv95(p: LatLon): { e: number; n: number };
export function lv95ToWgs84(e: number, n: number): LatLon;
/** The tile that holds a world point at the tile's own zoom, and the pixel in it (TERR-1: 512 px tiles). */
export function tileAt(p: LatLon, z: number): { key: TileKey; px: number; py: number };

// core/coords.ts (EARTH-5)
export type CoordinateFormat = 'decimal' | 'dms' | 'lv95';
export function formatCoordinates(p: LatLon, format: CoordinateFormat): string;
// core/coords-parse.ts (FIND-6)
export function parseCoordinates(text: string): LatLon | null;

// core/time.ts
export interface ZoneRules { readonly id: string; /** minutes east of UTC at t */ offsetAt(t: Instant): number }
export function zoneRules(id: string): ZoneRules;                 // the only user of Intl in core
export function toLocal(t: Instant, z: ZoneRules): LocalTime;
/** CLOCK-2: a skipped wall-clock time moves forward by the gap; a repeated one is its first occurrence. */
export function fromLocal(l: LocalTime, z: ZoneRules): Instant;
export function dayWindow(date: LocalDate, z: ZoneRules): { start: Instant; end: Instant };   // CLOCK-3
export function daySteps(date: LocalDate, z: ZoneRules, stepMin: number): Instant[];           // CLOCK-4
export function nearestStep(t: Instant, steps: readonly Instant[], stepMin: number): number;   // CLOCK-4, index
export function addDays(date: LocalDate, n: number): LocalDate;
export function formatClock(t: Instant, z: ZoneRules, opts?: { seconds?: boolean }): string;   // "HH:mm"
export function formatDate(d: LocalDate, opts: { year: boolean }): string;                     // INFO-4
export function formatOffset(t: Instant, z: ZoneRules): string;                                // "UTC+1", "UTC+5:30"
export function formatDuration(ms: number): string;                                            // "8 h 12 min"

// core/sun.ts
export interface SunPosition { readonly azimuth: number; /** geometric, of the centre */ readonly elevation: number }
export function sunPosition(t: Instant, p: LatLon): SunPosition;                                // SKY-1
/** SKY-2: the apparent elevation of the sun's upper edge for a geometric elevation of its centre. */
export function upperEdge(geometricElevation: number): number;
export interface SunEvents {
  readonly sunrise: Instant | null; readonly sunset: Instant | null;
  readonly civilDawn: Instant | null; readonly civilDusk: Instant | null;
  readonly dayLengthMs: number; readonly wholeDay: 'above' | 'below' | null;
}
export function sunEvents(date: LocalDate, p: LatLon, z: ZoneRules): SunEvents;                 // SKY-3
```

#### D4.2 Core: terrain and horizon

```ts
// core/terrarium.ts
export const TILE_PX = 512;
export function terrariumHeight(r: number, g: number, b: number): number;                      // TERR-1
/** RGBA of 512 x 512 px to heights; throws on another size (NETW-6: an unreadable answer). */
export function decodeTerrarium(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Float32Array;
// core/webp.ts
export interface WebpDecoder { decode(bytes: Uint8Array): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }> }
/** `wasm` is the decoder's module: a URL's bytes in the browser, the file's bytes in Node. */
export function createWebpDecoder(wasm: BufferSource | WebAssembly.Module): Promise<WebpDecoder>;

// core/terrain.ts
export type RawTile =
  | { readonly kind: 'bytes'; readonly bytes: Uint8Array }
  | { readonly kind: 'not-published' }      // a 404 (TERR-2)
  | { readonly kind: 'failed' };            // NETW-6
/** Resolves with one entry per key, in order. May be called again for a key that failed. */
export interface RawTileSource { get(keys: readonly TileKey[]): Promise<RawTile[]> }
export interface Terrain {
  /** Makes the tiles available; never rejects. A tile that failed stays unavailable in this Terrain. */
  ensure(keys: readonly TileKey[]): Promise<void>;
  /** The height at a world position, in tile pixels of zoom z, by the rules of TERR-1 to TERR-3
   *  (TERR-2's fallbacks included). NaN where it is unknown. Throws if a needed tile was never ensured. */
  heightAt(z: number, px: number, py: number): number;
  /** The ids of the different tiles read so far (BUDGET-5, step 198). */
  readonly tilesRead: ReadonlySet<string>;
}
export class TileTerrain implements Terrain {
  constructor(source: RawTileSource, decoder: WebpDecoder, opts?: { maxDecodedTiles?: number });
  ensure(keys: readonly TileKey[]): Promise<void>;
  heightAt(z: number, px: number, py: number): number;
  readonly tilesRead: ReadonlySet<string>;
  /** Forgets failed tiles so that they are asked for again (NETW-8: the need changed or the network returned). */
  forgetFailures(): void;
}
export function altitudeTiles(p: LatLon): TileKey[];                                            // at most 4 of zoom 12
export function altitude(terrain: Terrain, p: LatLon): number;                                  // TERR-3; NaN unknown

// core/horizon.ts
export const HORIZON_AZIMUTHS = 1440;
/** angles[i] is the horizon at azimuth i * 0.25 degrees; NaN where TERR-5 leaves it unknown. */
export interface Horizon { readonly angles: Float32Array }
export interface HorizonOptions {
  /** Only these indices of the grid are traced (the case kind horizon with single azimuths); default all. */
  readonly azimuthIndices?: readonly number[];
  readonly signal?: AbortSignal;
}
export function computeHorizon(terrain: Terrain, p: LatLon, opts?: HorizonOptions): Promise<Horizon>;
export function horizonAt(h: Horizon, azimuth: number): number;                                 // TERR-4 between grid azimuths
export function completeHorizon(angle: number): Horizon;                                         // step 23
export function horizonFromTable(rows: readonly { azimuth: number; angle: number }[]): Horizon;  // step 24, case inputs
```

#### D4.3 Core: sunshine and overlay

```ts
// core/sunshine.ts
/** LIGHT-1. `horizon` null means not known; `sun` replaces the computed position (step 202, cases). */
export function pointState(t: Instant, p: LatLon, horizon: Horizon | null, sun?: SunPosition): SunState;
export interface Period { readonly start: Instant; readonly end: Instant }
export interface SunPeriods { readonly periods: readonly Period[]; readonly totalMs: number; readonly complete: boolean }
export function sunPeriods(date: LocalDate, p: LatLon, z: ZoneRules, horizon: Horizon): SunPeriods;   // LIGHT-2
export function stepStates(steps: readonly Instant[], p: LatLon, horizon: Horizon | null, sun?: SunPosition): SunState[];  // INFO-6

// core/overlay.ts
/** Cells are squares of cellPt on a lattice fixed to the world at `zoom`: cell (c, r) covers the world pt
 *  [c * cellPt, (c + 1) * cellPt) x [r * cellPt, (r + 1) * cellPt). The lattice does not move with the view,
 *  so cells of two views of one zoom and cell size coincide (OVL-8). */
export interface OverlayGrid { readonly zoom: number; readonly cellPt: number; readonly c0: number; readonly r0: number; readonly cols: number; readonly rows: number }
/** The cells that the resting view shows, with at most the cells that its edge cuts (OVL-3). */
export function overlayGrid(view: ViewArea, cellPt: number): OverlayGrid;
export const CELL_SUN = 0, CELL_SHADE = 1, CELL_UNKNOWN = 2, CELL_NIGHT = 3;
/** One byte per cell, row by row from the north-west. At night every cell is CELL_NIGHT and no tile is read (SKY-4). */
export function computeOverlayStep(
  terrain: Terrain, grid: OverlayGrid, t: Instant,
  opts?: { sun?: SunPosition; signal?: AbortSignal },
): Promise<Uint8Array>;
/** The hatching of LOOK-3 in world pt, fixed to the terrain: true where a Hatch stripe lies. */
export function hatchAt(worldXPt: number, worldYPt: number): boolean;
```

#### D4.4 Core: search

```ts
// core/search.ts
export interface Place {
  readonly id: string;            // the map object: "<osm_type><osm_id>" (FIND-5 "once per map object")
  readonly title: string; readonly line: string;    // FIND-4
  readonly position: LatLon;
  readonly extent: readonly [west: number, north: number, east: number, south: number] | null;   // FIND-7
}
export function normaliseQuery(text: string): string;                              // NETW-7
export function searchBias(centre: LatLon): LatLon;                                // NETW-7: rounded half up to 0.1 degree
export function searchUrl(query: string, bias: LatLon): string;                    // the whole address, NETW-7
/** FIND-4: drops, titles, second lines; never throws on a readable GeoJSON; throws on an unreadable one. */
export function placesOfAnswer(body: unknown): Place[];
export function mergeEntries(places: readonly Place[]): Place[];                   // FIND-4, D8
export function matchesTyped(place: Place, typed: string): boolean;                // FIND-5
export function distanceText(metres: number): string;                              // FIND-4
export const MIN_SEARCH_CHARS = 3;
```

#### D4.5 The app's services

```ts
// app/context.ts
export interface AppContext {
  // in the order in which compose.ts builds them; a factory reads only what stands above it while it is
  // constructed, and may read anything below it later, when it is called
  readonly platform: Platform;            // D5.1
  readonly stats: EngineStats;            // D4.8
  readonly settings: SettingsStore;       // D4.6
  readonly router: Router;                // D4.10
  readonly connectivity: Connectivity;    // D4.7
  readonly scheduler: RequestScheduler;   // D4.7
  readonly mapTiles: MapTileLoader;       // D4.7
  readonly elevation: ElevationStore;     // D4.7
  readonly compute: ComputeClient;        // D4.8
  readonly places: PlaceStore;            // D4.6
  readonly camera: CameraController;      // D4.10
  readonly selection: TimeSelection;      // D4.10
  readonly point: PointService;           // D4.9
  readonly overlay: OverlayEngine;        // D4.9
  readonly location: LocationController;  // D4.10
  readonly search: SearchController;      // D4.10
  readonly wakeLock: WakeLockController;  // D4.10
  readonly works: Works;                  // D4.8
}
// Every service file exports `export function create<Name>(ctx: AppContext): <Name>`.
// app/compose.ts
export function composeApp(platform: Platform): AppContext;
```

`compose.ts` belongs to package 04 and does not change afterwards. A package that needs another
wiring does it inside its own factory. Components reach the context through
`useApp(): AppContext` (`src/ui/look/context.ts`).

#### D4.6 Settings and saved places

```ts
// data/settings-format.ts  (pure; also imported by the harness)
export interface Settings {
  coordinates: CoordinateFormat;
  keepScreenOn: boolean;
  startAt: 'last-view' | 'my-location' | 'alps-overview';
  overlayOpacity: 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90;
  shadeResolution: 'fast' | 'normal' | 'detailed' | 'custom';
  customCellPt: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  customStepMin: 5 | 10 | 15 | 20 | 30;
  reuseSearches: '1-hour' | '1-day' | '7-days' | '30-days' | '365-days';
  debugTimings: boolean; debugTiles: boolean; debugDayState: boolean; debugAgreement: boolean;
}
export interface Kept {                                     // STATE-4, beside the settings
  detailsExpanded: boolean;
  hintDismissed: boolean;
  lastView: { lat: number; lon: number; zoom: number } | null;
}
export const DEFAULT_SETTINGS: Settings; export const DEFAULT_KEPT: Kept;
/** One localStorage entry per value, so that each falls back on its own (STATE-4). */
export const STORAGE_PREFIX = 'sunshine.';
export function toEntries(s: Partial<Settings>, k: Partial<Kept>): Record<string, string>;
export function fromEntries(entries: Record<string, string | null>): { settings: Settings; kept: Kept };
/** Steps 33 and 35: the rows of a scenario's table, by the entries' labels and values as the spec writes them
 *  (`Coordinates`, `Swiss grid LV95`; `Details`, `expanded`; `Last view`, a position and a zoom; ...). */
export function entriesFromLabels(rows: readonly { setting: string; value: string }[]): Record<string, string>;
export function label(key: keyof Settings, value: Settings[keyof Settings]): string;   // CFG-1's texts

// data/settings.ts
export interface SettingsStore {
  readonly values: ReadonlySignal<Settings>;
  readonly kept: ReadonlySignal<Kept>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  keep<K extends keyof Kept>(key: K, value: Kept[K]): void;
  /** True where the browser refuses storage: everything works, nothing is saved (STATE-4). */
  readonly unsaved: boolean;
}

// data/places-format.ts  (pure; also imported by the harness)
export interface SavedPlace extends Place { readonly savedAt: Instant; /** words of the title, folded (FIND-5) */ readonly words: readonly string[] }
export interface SavedAnswer { readonly key: string; readonly receivedAt: Instant; readonly placeIds: readonly string[] }
export function answerKey(normalisedQuery: string, bias: LatLon): string;
/** The database as data, read by the app's wrapper and by the harness's writer alike. */
export const PLACE_DB: {
  readonly name: 'sunshine'; readonly version: 1;
  readonly stores: readonly { readonly name: 'places' | 'answers'; readonly keyPath: string; readonly indexes: readonly { name: string; keyPath: string; multiEntry?: boolean }[] }[];
};
export function fold(text: string): string;                                       // case and accents (FIND-4, FIND-5)

// data/places.ts
export interface PlaceStore {
  matching(typed: string, limit: number): Promise<SavedPlace[]>;                  // FIND-5, by the index on words
  answer(key: string): Promise<{ answer: SavedAnswer; places: SavedPlace[] } | null>;
  saveAnswer(key: string, places: readonly Place[], receivedAt: Instant): Promise<void>;
  clear(): Promise<{ ok: boolean }>;                                              // CFG-2, step 41
  counts(): Promise<{ places: number; answers: number }>;
}
```

#### D4.7 Network

```ts
// data/connectivity.ts
export interface Connectivity {
  /** What the browser reports (`navigator.onLine` and its events), through Platform.env. */
  readonly online: ReadonlySignal<boolean>;
  /** Bumps each time the network returns (NETW-8, FIND-2). */
  readonly returned: ReadonlySignal<number>;
}

// data/scheduler.ts
export type Server = 'map' | 'elevation' | 'search';
export const SERVER_HOSTS: Record<Server, string>;          // SRC-1
export type Outcome =
  | { readonly kind: 'ok'; readonly bytes: Uint8Array; header(name: string): string | null }
  | { readonly kind: 'not-published' }                      // 404 of a tile
  | { readonly kind: 'failed'; readonly why: 'status' | 'timeout' | 'network' | 'offline'; readonly status?: number }
  | { readonly kind: 'dropped' };                           // cancelled, or no longer needed while it waited
export interface Ticket { readonly outcome: Promise<Outcome>; cancel(): void }
export interface RequestScheduler {
  /** Starts the request when the server's limits, windows and pause allow (NETW-4, NETW-9); the timeouts of
   *  NETW-6 run from its sending, on Platform.clock. `needed` is asked when the request could start; false drops it. */
  request(r: { server: Server; url: string; needed?: () => boolean; priority?: number }): Ticket;
  /** True while a request has been held by a 10 s or 60 min window for 2 s or longer (STATE-2, D9 gap 6). */
  readonly slowed: ReadonlySignal<boolean>;
  pausedUntil(server: Server): Instant | null;
}

// data/elevation.ts
export type Purpose = 'altitude' | 'horizon' | 'overlay';
export interface ElevationStore {
  /** Raw tiles for a need. A tile is requested once however many needs ask (NETW-3). A tile that failed is
   *  not requested again until `renew()` (NETW-8). Raw bytes are kept in memory, least recently used first out. */
  get(keys: readonly TileKey[], purpose: Purpose): Promise<RawTile[]>;
  /** The need changed (the camera rests elsewhere) or the network returned: failed tiles may be asked again. */
  renew(): void;
  /** Requests still waiting for `purpose` that nobody needs any more are dropped (VIEW-8, NETW-9). */
  cancel(purpose: Purpose): void;
}

// data/maptiles.ts
export type MapTile = { readonly status: 'loading' } | { readonly status: 'ready'; readonly image: ImageBitmap } | { readonly status: 'blank' };
export interface MapTileLoader {
  /** The tiles that the view needs now; requests for others are cancelled or dropped. */
  want(keys: readonly TileKey[]): void;
  get(key: TileKey): MapTile;
  /** Bumps when a wanted tile changes its status. */
  readonly version: ReadonlySignal<number>;
}

// data/photon.ts
export interface PhotonClient {
  /** One request at a time (NETW-4): a new call cancels the one before (FIND-2). Never retried. */
  search(query: string, bias: LatLon): { result: Promise<{ ok: true; places: Place[] } | { ok: false }>; cancel(): void };
}
```

#### D4.8 Workers, statistics and works

```ts
// engine/compute-api.ts
export interface Jobs {
  altitude:    { in: { p: LatLon };                                               out: number };
  horizon:     { in: { p: LatLon };                                               out: Horizon };
  overlayStep: { in: { grid: OverlayGrid; t: Instant; sun?: SunPosition };        out: Uint8Array };
}
export type JobName = keyof Jobs;
/** Main to worker. */
export type ToWorker =
  | { type: 'init'; wasm: WebAssembly.Module }
  | { type: 'run'; id: number; job: JobName; input: Jobs[JobName]['in'] }
  | { type: 'tiles'; id: number; tiles: RawTile[] }                     // the answer to 'need'; bytes are transferred
  | { type: 'cancel'; id: number }
  | { type: 'renew' };                                                    // TileTerrain.forgetFailures()
/** Worker to main. Between two of its messages a worker is working; after 'need' it waits. */
export type FromWorker =
  | { type: 'need'; id: number; keys: TileKey[] }
  | { type: 'done'; id: number; output: Jobs[JobName]['out']; tilesRead: string[]; workMs: number }
  | { type: 'failed'; id: number; message: string };

// engine/compute-client.ts
export interface ComputeClient {
  run<J extends JobName>(job: J, input: Jobs[J]['in'], opts: { purpose: Purpose; signal?: AbortSignal; priority?: number }): Promise<Jobs[J]['out']>;
  renew(): void;
}

// engine/stats.ts
export type Computation = 'horizon' | 'Sun & shade';
export interface ComputationRecord {
  readonly seq: number; readonly kind: Computation;
  readonly startedAt: Instant; endedAt: Instant | null;                  // instants of S
  /** For a Sun & shade step: its day and its step (step 241, 242). */
  readonly day?: { readonly area: ViewArea; readonly date: LocalDate; readonly cellPt: number; readonly stepMin: number };
  readonly step?: Instant;
}
export interface TileCounts { network: number; storage: number; memory: number; unavailable: number }   // CFG-4 `Tiles`, step 225
export interface FrameRecord {                               // 4.6 item 9: one per frame that the map draws
  readonly seq: number; readonly at: Instant; readonly camera: { readonly centre: LatLon; readonly zoom: number };
  readonly tiles: readonly { readonly key: TileKey; readonly status: MapTile['status']; readonly box: readonly [x: number, y: number, w: number, h: number] }[];
  /** Colours of the overlay canvas in this frame, `#RRGGBB` to pixel count; filled only when the seed asks (D5.3). */
  readonly overlayColours: Readonly<Record<string, number>> | null;
}
/** The app's record of what it did, for the debug box and for the hook; `composeApp` gives the hook its sources from here. */
export interface EngineStats {
  begin(kind: Computation, detail?: Pick<ComputationRecord, 'day' | 'step'>): (/* end */) => void;
  readonly computations: readonly ComputationRecord[];
  recordFrame(frame: Omit<FrameRecord, 'seq'>): void;                    // by ui/map/tiles-canvas.ts; a ring of 2000
  framesFrom(seq: number): FrameRecord[];
  recordPositionRequest(options: PositionOptions): void;                 // by state/location.ts (4.6 item 8)
  recordPosition(at: Instant, position: LatLon): void;
  readonly positions: { readonly options: PositionOptions | null; readonly taken: readonly { readonly at: Instant; readonly position: LatLon }[] };
  /** The latest value since launch of each debug line (CFG-4), by the line's label. */
  readonly lines: ReadonlySignal<ReadonlyMap<string, string>>;
  setLine(group: 'timings' | 'tiles' | 'day-state' | 'agreement', label: string, value: string): void;
  countTiles(purpose: 'overlay' | 'horizon', counts: TileCounts): void;
}

// engine/works.ts  (4.6 item 6; D6.3)
export type Work =                                                         // 3.3's {work}, in STEPS.md's order
  | 'sun' | 'altitude' | 'horizon' | 'periods' | 'overlay' | 'fresh-day' | 'day-after-pan' | 'fresh-day-after-pan';
export interface TimedView { readonly view: ViewArea; readonly at: Instant; readonly zone: string; readonly resolution: Settings['shadeResolution']; readonly offline: boolean }
export interface WorkResult { readonly ms: number; readonly tilesRead: readonly string[] }
export interface Works { run(work: Work, view: TimedView): Promise<WorkResult> }
// engine/works-periods.ts and engine/works-overlay.ts each export
//   export function runWork(ctx: AppContext, work: Work, view: TimedView): Promise<WorkResult> | null   (null: not mine)
```

#### D4.9 Point service and overlay engine

```ts
// engine/point.ts
export type Loadable<T> = { readonly is: 'pending' } | { readonly is: 'ready'; readonly value: T } | { readonly is: 'unknown' };
export interface StripStep { readonly start: Instant; readonly state: StepState }
export interface PointService {
  /** Follows the camera every frame (VIEW-8). */
  readonly location: ReadonlySignal<LatLon>;
  readonly sun: ReadonlySignal<SunPosition>;                // the stated sun of step 202 where one applies
  readonly events: ReadonlySignal<SunEvents>;
  readonly altitude: ReadonlySignal<Loadable<number>>;      // INFO-1
  /** Of the resting crosshair (INFO-2); a stated horizon of 4.3 replaces the computed one. */
  readonly horizon: ReadonlySignal<Loadable<Horizon>>;
  readonly periods: ReadonlySignal<Loadable<SunPeriods>>;   // INFO-8
  readonly state: ReadonlySignal<StepState>;                // INFO-7, of the selected time
  readonly strip: ReadonlySignal<readonly StripStep[]>;     // INFO-6, of the selected day
  readonly progress: ReadonlySignal<{ done: number; total: number } | null>;   // INFO-6
  /** The hook's world steps (D5.3): stated horizons and a stated sun for the crosshair. */
  setStatedHorizons(horizons: HarnessSeed['horizons']): void;
  setStatedSun(sun: SunPosition | null): void;
}
// engine/point-altitude.ts
export function createAltitudeSignal(ctx: AppContext): ReadonlySignal<Loadable<number>>;   // INFO-1, follows the camera

// engine/overlay-engine.ts
export interface OverlayImage { readonly grid: OverlayGrid; readonly step: Instant; readonly cells: Uint8Array }
export type OverlayNotice = 'zoom-in' | 'computing' | 'unavailable' | null;     // the texts are OVL-2's and OVL-6's
export interface OverlayEngine {
  readonly on: ReadonlySignal<boolean>;                     // OVL-1; off at every launch (STATE-3)
  setOn(on: boolean): void;
  /** What the map draws now: the step of the selected time, or the old overlay until the new one is ready (OVL-6, OVL-9). */
  readonly image: ReadonlySignal<OverlayImage | null>;
  readonly notice: ReadonlySignal<OverlayNotice>;
  /** The states of the selected day's steps for the footer's progress (OVL-7). */
  readonly dayProgress: ReadonlySignal<{ done: number; total: number } | null>;
}
```

#### D4.10 State

```ts
// state/router.ts
export type PageId = 'map' | 'settings' | 'custom-resolution' | 'search';
export interface Router {
  readonly page: ReadonlySignal<PageId>;
  open(page: Exclude<PageId, 'map'>): void;                 // adds a history entry (SITE-3)
  /** One level back: the open dialog, else the page (VIEW-2, SITE-4). The browser's back and Escape call it. */
  back(): void;
  backToMap(): void;                                        // VIEW-3
  /** At most one dialog; `id` is its test id. Opening adds a history entry; closing takes it away. */
  readonly dialog: ReadonlySignal<string | null>;
  openDialog(id: string): void;
  closeDialog(): void;
  onLeave(page: PageId, fn: () => void): () => void;        // CFG-1: `Custom resolution` applies when its page is left
}

// state/camera.ts
export interface Camera { readonly centre: LatLon; readonly zoom: number }
export interface CameraController {
  readonly camera: ReadonlySignal<Camera>;                  // every change
  readonly resting: ReadonlySignal<Camera | null>;          // VIEW-8: null while it moves
  readonly viewSize: ReadonlySignal<{ widthPt: number; heightPt: number }>;
  setViewSize(widthPt: number, heightPt: number): void;
  jumpTo(to: Partial<Camera>): void;                        // no motion
  /** With the motion of LOOK-4, or at once with reduced motion. `aboutPt` keeps that screen point fixed. */
  moveTo(to: Partial<Camera>, opts?: { aboutPt?: { x: number; y: number } }): void;
  fit(extent: readonly [west: number, north: number, east: number, south: number]): void;       // FIND-7
  /** Gestures: the camera moves from the first call to `gestureEnd`; a fling goes on after it. */
  gestureMove(to: Camera): void;
  gestureEnd(fling?: { vxPtPerS: number; vyPtPerS: number }): void;
  screenToLatLon(xPt: number, yPt: number): LatLon;
  latLonToScreen(p: LatLon): { x: number; y: number };
  metresPerPt(): number;
}

// state/selection.ts
export interface TimeSelection {
  readonly zone: ReadonlySignal<ZoneRules>;                 // CLOCK-1: read at launch and at each return to the front
  readonly time: ReadonlySignal<Instant>;                   // CLOCK-2
  readonly date: ReadonlySignal<LocalDate>;                 // CLOCK-3
  readonly followsNow: ReadonlySignal<boolean>;             // INFO-4 `Now`
  readonly stepMin: ReadonlySignal<number>;                 // OVL-9, from the settings
  readonly steps: ReadonlySignal<readonly Instant[]>;       // CLOCK-4
  setTime(t: Instant): void;
  setDate(d: LocalDate): void;
  setNow(): void;
}

// state/location.ts
export interface Fix { readonly position: LatLon; readonly accuracyM: number | null; readonly receivedAt: Instant; readonly fresh: boolean }
export type LocationNoticeKind = string;                    // one per notice of POS-2 and POS-3; the owner lists them
export interface LocationController {
  readonly button: ReadonlySignal<'idle' | 'waiting' | 'ready'>;    // POS-1
  readonly fix: ReadonlySignal<Fix | null>;                          // POS-4
  readonly notice: ReadonlySignal<{ kind: LocationNoticeKind; text: string } | null>;
  readonly accessMissing: ReadonlySignal<boolean>;                   // `#setting-start-at-note` (POS-2)
  tap(): void;
}

// state/search.ts
export interface SearchEntry { readonly title: string; readonly line: string; readonly distance: string; readonly place: Place }
export interface SearchController {
  readonly text: ReadonlySignal<string>;
  readonly entries: ReadonlySignal<readonly SearchEntry[]>;
  readonly notice: ReadonlySignal<string | null>;           // FIND-3
  readonly noneFound: ReadonlySignal<boolean>;
  setText(text: string): void;
  choose(index: number): void;                              // FIND-7
}

// state/wake-lock.ts
export interface WakeLockController { readonly supported: boolean; readonly held: ReadonlySignal<boolean> }
```

#### D4.11 User interface

Every component file exports one component of the same name without props, unless said here; it
reads the context with `useApp()`. `#overlay-layer` is a `<canvas>` over the map: its backing
pixels hold the colours of OVL-5 at full strength, one canvas pixel per pt of its box times the
pixel ratio, and the layer's CSS `opacity` is the setting `Overlay opacity`; steps 135, 144, 145
and 230 read the screenshot (144 and 145 first read the canvas's own pixels, which a covered or
hidden overlay passed: review finding R3). `#map` contains the tile canvas and has
no CSS transition or animation. A component renders its elements with the test ids of 10.2
(`data-testid`) and the readable states of 10.3 (`data-<state>`).

```ts
// ui/look/tokens.ts and tokens.css: the colours of LOOK-1 as CSS custom properties `--c-<name>` and as numbers
/** One entry per colour name of LOOK-1, in lower case, as `#RRGGBB`. */
export const COLOURS: Readonly<Record<string, string>>;
// ui/look/Icon.tsx: renders the SVG with data-symbol="<name>" data-symbol-set="Material Symbols Rounded" aria-hidden="true"
export function Icon(props: { name: IconName; filled?: boolean; size?: number }): JSX.Element;
export type IconName = string;   // the owner narrows it to the symbols in use
// ui/look/controls.tsx
export function Button(props: { testId: string; label: string; onClick(): void; disabled?: boolean; kind?: 'text' | 'filled' }): JSX.Element;
export function IconButton(props: { testId: string; icon: IconName; name: string; onClick(): void; states?: Record<string, string> }): JSX.Element;
export function Switch(props: { testId: string; label: string; on: boolean; onChange(on: boolean): void }): JSX.Element;       // <button role="switch">
export function Slider(props: { testId: string; valueTestId: string; label: string; values: readonly number[]; value: number;
  valueText(v: number): string; onInput?(v: number): void; onCommit(v: number): void }): JSX.Element;                              // <input type="range">
export function Dialog(props: { testId: string; title: string; children: ComponentChildren;
  ok?: { testId: string; onClick(): void }; cancel?: { testId: string } }): JSX.Element;                                          // <dialog>, modal
export function Page(props: { testId: string; backTestId: string; titleTestId?: string; title: string; children: ComponentChildren }): JSX.Element;
// ui/chrome/layout.ts  (used by MapScreen.tsx only)
export type LayoutKind = 'compact' | 'wide';
export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export interface LayoutInput {
  readonly window: { readonly w: number; readonly h: number };
  readonly insets: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** The size each floating element wants, by its test id, at the width the layout offers it. */
  readonly wanted: (testId: string, offeredWidth: number) => { readonly w: number; readonly h: number } | null;
}
export interface LayoutResult {
  readonly kind: LayoutKind;
  readonly boxes: Readonly<Record<string, Box>>;            // by test id
  readonly scrolling: readonly string[];                    // the cards that scroll (VIEW-11)
  readonly hidden: readonly string[];                       // what gave way entirely
}
/** Pure (VIEW-10, VIEW-11, D8 decision 2). */
export function layout(input: LayoutInput): LayoutResult;
```

### D5 The time and world seam

QA-6 and sections 4 and 5 of `openspec/STEPS.md` are met by three decisions:

1. **One object, `Platform`, is the app's only door to the outside**: time, timers, frames,
   network, workers, storage, the browser's state. The boundary check forbids every other door
   (D3). So the question "does this wait run on S?" has one answer for the whole app.
2. **The network is used on the main thread only.** Workers compute; they never fetch, never
   read a clock and never set a timer. So "S in every thread and worker" (4.6 item 1) holds
   because no worker has a clock at all, and every request passes one place that the harness sees.
3. **The world is simulated outside the app**: the servers in Playwright's route handlers, the
   browser's interfaces (geolocation, permissions, visibility, online state, wake lock, storage
   faults) by an init script that the harness injects. The app's code for them is the code that
   runs in use (4.2: "the simulation replaces the three servers, not the app's network code").

#### D5.1 `Platform`

```ts
// platform/types.ts
export type TimerId = number;
export interface Clock {
  /** The device's clock: the system clock, or S (5.1). */
  now(): Instant;
  /** The only timer of the app. `label` names it in the harness's "still doing" message (5.5). */
  setTimeout(fn: () => void, ms: number, label?: string): TimerId;
  clearTimeout(id: TimerId): void;
  /** For motions (LOOK-4, flings): calls `tick(now)` again and again while it returns true. Under the system
   *  clock once per display frame; under S every 16 ms of S. Returns a function that stops it. */
  animate(tick: (now: Instant) => boolean, label?: string): () => void;
  /** Real milliseconds since the call, for the duration of the app's own work only (CFG-4 `Timings`, 6.16).
   *  Never for a wait, an age, a window or a timeout. */
  stopwatch(): () => number;
}
/** What the app is doing that needs no S and no server: 5.2's computation, decoding, parsing, storage, drawing. */
export interface Busy {
  begin(label: string): () => void;
  during<T>(label: string, work: Promise<T>): Promise<T>;
  count(): number;
  labels(): string[];
}
export interface Frames { /** Runs `draw` in the next display frame; busy until it has run. Calls made before it runs are one frame. */ request(draw: () => void): void }
export class NetError extends Error { readonly kind: 'network' | 'aborted' }
export interface NetResponse { readonly status: number; header(name: string): string | null; readonly bytes: Uint8Array }
export interface Net {
  /** A GET with `fetch`, mode `cors`, no header of its own, no credentials, the cache mode given (default
   *  `default`; NETW-5). Resolves when the whole body has arrived, whatever the status; rejects with NetError.
   *  `onProgress` is called for each part that arrives (NETW-6's timeout without progress). */
  get(url: string, opts?: { signal?: AbortSignal; cache?: RequestCache; onProgress?(): void }): Promise<NetResponse>;
}
export interface PlatformWorker { post(message: unknown, transfer?: Transferable[]): void; onMessage(fn: (message: unknown) => void): void; terminate(): void }
export interface Workers { readonly cores: number; spawn(): PlatformWorker }
export interface KeyValue {                      // localStorage; every call is safe where storage is refused
  readonly available: boolean;
  get(key: string): string | null;
  set(key: string, value: string): boolean;
  remove(key: string): boolean;
}
export interface Database {                      // IndexedDB; every promise is tracked by Busy; null where refused
  open(schema: { name: string; version: number; stores: readonly { name: string; keyPath: string; indexes: readonly { name: string; keyPath: string; multiEntry?: boolean }[] }[] }): Promise<Db | null>;
}
export interface Db {
  get<T>(store: string, key: string): Promise<T | undefined>;
  byIndex<T>(store: string, index: string, prefix: string, limit: number): Promise<T[]>;
  put(store: string, values: readonly unknown[]): Promise<boolean>;
  clear(stores: readonly string[]): Promise<boolean>;      // one transaction: all or nothing
  count(store: string): Promise<number>;
}
export interface PositionWatch { stop(): void }
export interface Env {
  online(): boolean;            onOnline(fn: (online: boolean) => void): void;
  visible(): boolean;           onVisible(fn: (visible: boolean) => void): void;     // SITE-3: hidden is the background
  zone(): string;                                                                     // CLOCK-1: the browser's zone, read when asked
  reducedMotion(): boolean;     onReducedMotion(fn: (on: boolean) => void): void;
  /** navigator.geolocation.watchPosition and navigator.permissions.query, as they are. */
  watchPosition(options: PositionOptions, onFix: (p: GeolocationPosition) => void, onError: (e: GeolocationPositionError) => void): PositionWatch;
  locationPermission(): Promise<PermissionState | 'unsupported'>;
  onLocationPermission(fn: (state: PermissionState) => void): void;
  wakeLock: { readonly supported: boolean; request(): Promise<{ release(): Promise<void>; onRelease(fn: () => void): void } | null> };
  history: { push(): void; back(): void; onPop(fn: () => void): void };              // entries without an address (SITE-3)
  decodeImage(bytes: Uint8Array, type: string): Promise<ImageBitmap>;                 // map tiles; busy; rejects on a broken image
  wasm(url: string): Promise<WebAssembly.Module>;                                     // the decoder, from our origin
}
export interface Platform {
  readonly clock: Clock; readonly busy: Busy; readonly frames: Frames; readonly net: Net;
  readonly workers: Workers; readonly kv: KeyValue; readonly db: Database; readonly env: Env;
  /** Null in use. The harness's seed while a test runs (D5.3). */
  readonly seed: HarnessSeed | null;
  /** The single counter that orders timers and requests among each other (5.4). */
  nextOrder(): number;
}
// platform/index.ts
export function createPlatform(): Platform;      // reads window.__sunshineHarness once
```

Rules for the users of `Platform`:

- A promise that stands for the app's own work is wrapped in `busy.during` by the module that
  starts it, unless `Platform` already tracks it (database calls, image decoding, frames, wasm).
  Waiting for a timer, for an answer or for a worker that waits for tiles is **not** busy.
- A worker job is busy from the message that starts or feeds it until the worker's next message
  (`need`, `done`, `failed`); `engine/compute-client.ts` holds the token (D4.8). While a worker
  waits for tiles that a server holds, the app is idle, as 5.2 says.
- The request scheduler hands a request to `net.get` first and sets its timeout timer after it,
  so an answer due at the very instant of the timeout arrives before the timeout (5.4's order).
- Nothing in the app polls. A state that changes with time (the freshness of a position, the
  year of the date chip, `Now`) sets a timer for the instant at which it changes.
- `Now` follows the clock by a timer for the next full minute, not by a ticker (5.4 would
  otherwise pass 60 due instants per minute of S for nothing).

#### D5.2 The two clocks

`platform/clock-system.ts` implements `Clock` with `Date.now`, `window.setTimeout` and
`requestAnimationFrame`. `platform/clock-sim.ts` implements it for S:

- `now()` returns S, which starts at `seed.start` and changes only when the hook sets it.
- A timer is an entry `{ due, order, fn, label }`. Nothing fires by itself in the future. A timer
  whose `due` is at or before S is fired by the clock itself, in a task of its own, in the order
  (`due`, `order`); the clock holds a busy token while such a timer waits (5.4: "work which
  yields with a zero delay goes on").
- `animate` is a timer every 16 ms of S that goes on while `tick` returns true. A motion also
  ends by S: its end is a due instant, so an advance never jumps over it, and its end state is
  the same in every run. Frames between two due instants are not drawn, because S does not
  stand between them.
- `stopwatch` uses `performance.now()` in both clocks: real time, for durations only.

Both classes are in the one build. `createPlatform` chooses the simulated clock when, and only
when, the seed exists. Nothing else of the app differs between a test and use.

#### D5.3 The hook

The harness adds one init script to the browser context. It runs before any script of the page
and does two things: it installs the stand-ins of D5.5 for the browser's interfaces, and it
stores the seed as `window.__sunshineHarness`. The stand-ins' states and the seed are written
into the script's text: the harness replaces the script before every page load of the app.
(First built as a synchronous request to `/__harness/seed.json`, which Playwright's WebKit does
not route: review finding R1.) In use that global does not exist:
`Platform.seed` is null, `testhook/install.ts` does nothing, `window.__sunshine` is undefined,
and no readable state is rendered. A visitor who defines the global by hand changes his own tab
only.

```ts
// testhook/contract.ts  (types only; imported by the app and by the harness)
export interface HarnessSeed {
  readonly version: 1;
  readonly start: Instant;                                   // S at this page load
  /** 'app': the website. 'works': no user interface; only `TestHook.works` (D6.3). */
  readonly mode: 'app' | 'works';
  readonly horizons: readonly { readonly at: LatLon; readonly angles: readonly number[] }[];   // 4.3: 1440 angles each
  readonly sun: SunPosition | null;                          // step 202
  /** Record the overlay's colours of every frame (steps 239); off by default because it costs time. */
  readonly recordOverlayColours: boolean;
}
export interface NetLogEntry {
  readonly order: number;                                    // Platform.nextOrder() at the sending
  readonly url: string; readonly method: 'GET';
  readonly cache: RequestCache;                              // the mode the website asked for (4.6 item 14)
  readonly headers: Readonly<Record<string, string>>;        // those the page itself set (step 173): always empty
  readonly sentAt: Instant;
  /** How it ended for the page, and when; null while in progress. */
  end: { readonly kind: 'answer' | 'failure' | 'cancellation'; readonly at: Instant; readonly status?: number } | null;
}
export interface IdleSnapshot {
  readonly idle: boolean;                                    // busy count 0, no timer due at or before S, no frame waiting
  readonly doing: readonly string[];                         // labels of what is still going on (5.5)
  readonly now: Instant; readonly nextDue: Instant | null; readonly nextDueOrder: number | null;
  readonly requestsStarted: number;                          // length of the net log
}
export type AdvanceStop =
  | { readonly why: 'target' | 'server' | 'requests' | 'runaway'; readonly snapshot: IdleSnapshot; readonly instants: number };
export interface TestHook {
  readonly version: 1;
  /** Resolves when the app is quiet (busy 0, due timers fired, the frame after them drawn) or after limitMs
   *  of real time, whichever is first. It never moves S. */
  settle(limitMs: number): Promise<IdleSnapshot>;
  /** 5.4 inside the page: moves S from due instant to due instant up to `to`, firing what is due in order and
   *  settling after each instant. It stops early, with S at the instant reached, when the app has started a
   *  request ('requests': the harness must serve it before S moves on), when S reaches `serverDue`, the
   *  harness's next own due instant ('server'), or after 100 000 instants ('runaway'). */
  advance(to: Instant, serverDue: Instant | null): Promise<AdvanceStop>;
  /** Fires the timers due at S whose order is below `belowOrder` (all when null), then settles: lets the
   *  harness put an answer due at the same instant at its place among the timers. */
  fireDue(belowOrder: number | null, limitMs: number): Promise<IdleSnapshot>;
  netLog(from: number): NetLogEntry[];
  /** Resolves when the page has taken the end of request `order` and is quiet again. */
  netSettled(order: number, limitMs: number): Promise<IdleSnapshot>;
  camera(): { readonly centre: LatLon; readonly zoom: number; readonly bearing: 0; readonly tilt: 0 };   // 4.6 item 3
  frames(fromSeq: number): FrameRecord[];                    // 4.6 item 9; a ring of the last 2000 frames
  computations(): ComputationRecord[];                       // 4.6 item 11
  positions(): { readonly options: PositionOptions | null; readonly taken: readonly { readonly at: Instant; readonly position: LatLon }[] };   // item 8
  /** World steps after the launch (4: "a world step later in a scenario changes it at that moment"). */
  setHorizons(horizons: HarnessSeed['horizons']): void;
  setSun(sun: SunPosition | null): void;
  works: Works;                                              // 4.6 item 6
}
declare global { interface Window { __sunshineHarness?: HarnessSeed; __sunshine?: TestHook } }

// testhook/install.ts
/** What the app's services give the hook; `composeApp` provides them. */
export interface HookSources {
  camera: TestHook['camera']; frames: TestHook['frames']; computations: TestHook['computations'];
  positions: TestHook['positions']; setHorizons: TestHook['setHorizons']; setSun: TestHook['setSun']; works: Works;
}
/** Null in use: nothing is installed. */
export function installHook(platform: Platform): { provide(sources: Partial<HookSources>): void } | null;
```

How the items of 4.6 are met on the web:

| 4.6 | How |
| --- | --- |
| 1 S | `Clock` (D5.1, D5.2). No worker has a clock. No library has a timer: there is no HTTP or map library; `fetch` has no timeout of its own. |
| 2 Idle | `TestHook.settle` with the harness's view of the requests (D5.4). |
| 3 Camera | `TestHook.camera()`; bearing and tilt are the constants 0 because the renderer has neither. Steps 69 and 220 try the gestures and compare frames (step 143 reads the constants and the frame log). |
| 4 Readable states | `data-<state>` attributes on the element with the test id, rendered only while `Platform.seed` is set; `steps` and `hour-labels` as JSON; instants as ISO 8601 in UTC with seconds (`2025-12-21T11:00:00Z`). Helper: `testStates(states)` in `ui/look/context.ts` returns the attributes or nothing. |
| 5 Seams | D5.5. |
| 6 Works | `TestHook.works`, which is `AppContext.works` (D6.3). |
| 7 Sun, heading | `seed.sun` and `setSun`; `PointService` uses it for the crosshair in place of `sunPosition`. The heading of step 203 goes through the geolocation stand-in (`coords.heading`). |
| 8 Positions | `TestHook.positions()`, recorded by `state/location.ts` into `EngineStats`. |
| 9 Frames | `TestHook.frames()`, recorded by `ui/map/tiles-canvas.ts` into `EngineStats`; pixels of the current frame by screenshot (D5.5), of earlier frames by `overlayColours`. |
| 10, 12, 16, 17 | Apps only. |
| 11 Computations | `TestHook.computations()`, from `EngineStats`. |
| 13 Icons | `data-symbol` and `data-symbol-set` on every icon (`ui/look/Icon.tsx`), under the same switch as item 4. |
| 14 HTTP cache | The harness's own cache below the routes (D5.4). The page's cache mode reaches it through `NetLogEntry.cache`. Playwright switches the browser's own cache off while routes are set, so only one cache answers. |
| 15 UI toolkit's clock | None exists: gestures, motions and notice durations are the app's own and run on `Clock`. The double-tap window is an app timer. |

#### D5.4 Idle, advancing S and the servers

The harness (`web/tests/harness/`) runs in Node. Per scenario it owns a **world**: the rules of
the three servers, the terrain, the HTTP cache, the request log, the location state, the storage
state, S. The page's files are served from `web/dist` by a route on the fixed origin
`https://sunshine.test` (no port, a secure context, so `Referer` and `Origin` are the same in
every run). Requests to the three hosts of SRC-1 are answered by the world. A request to any
other host is aborted and fails the scenario (4.7).

**A request's life.** The page calls `net.get`; the app's log gets an entry with the next
`order`. The route handler in Node receives the request. The harness pairs the two by address:
the k-th route event for an address is the k-th log entry for it. Then, in the order of `order`:

1. Offline (step 5): the route is aborted at once; the log says `offline`.
2. The page's cache mode and the harness's HTTP cache decide whether the cache answers (RFC 9111:
   freshness from `Cache-Control: max-age`, `Expires`, `Age`; validators `ETag` and
   `Last-Modified`; `no-store`, `no-cache`, `reload`, `force-cache`). A cache answer reaches no
   server and is not in the request log; a stale entry with a validator becomes a conditional
   request to the server, which is logged with the headers the cache added.
3. Otherwise the server's rules answer (6.2), else the defaults (4.1): at once, after a
   duration of S (a due instant of the harness), never (held, step 10), not accepted, a network
   error, a status, a defect.
4. The harness fulfils the route with the whole answer, then awaits `netSettled(order)` before
   it fulfils the next one: "each is complete before the next arrives" (5.4).

The request log of 4.2 is the harness's: instant of S (`sentAt`), server, address as sent,
method, the headers of the route's request (with `Referer` and `Origin` as the browser set
them), the headers the page set (from `NetLogEntry.headers`), the end and its instant. A request
that the app aborts ends as `cancellation`. Step 173 holds when every request of the server is
a GET without page-set headers in mode `cors` (a "simple request"), and no `OPTIONS` reached the
route. The page's requests to its own origin are logged apart (step 243).

**Waiting for idle** (after every step's action, 5.2), in Node:

```
loop:
  snap = await hook.settle(limit)
  wait until the routes have seen snap.requestsStarted requests        (a few ms; they are on their way)
  serve every request not yet served whose answer is due at S, in order, each followed by netSettled
  if nothing was served and snap.idle and the count is unchanged: idle; stop
  if the real-time limit of the step has passed: fail, naming snap.doing and the requests in progress
```

A request that a rule holds or delays is in progress and does not stand in the way of idle. The
real-time limit (5.5) is 60 s per step, and 300 s for the steps of the scenarios of
`sun-and-shade-overlay` and of `performance`; the runner prints which limit applied.

**Advancing S** from t to t + d (5.4), in Node:

```
loop:
  serverDue = the harness's earliest due instant in (S, t + d]: a delayed answer
  stop = await hook.advance(t + d, serverDue)
  'requests': wait for idle as above (it serves them); continue
  'server':   at this instant, in ascending order: fire the app's timers below the answer's order
              (hook.fireDue), deliver the answer, wait for idle; then the next; continue
  'target':   wait for idle; done
  'runaway':  fail (5.4)
```

The ends of a server's pause (NETW-9), of a request window (NETW-4), of a retry's wait (NETW-8)
and of a timeout (NETW-6) are timers of the app, so `hook.advance` reaches them exactly and a
request that they release is sent at that instant (5.4 "when a request counts as sent"). A σ
step is its action, idle, then an advance of exactly 1 s.

**Cost.** `advance` loops inside the page: an instant without a request costs no round trip.
A σ second with no motion passes in a few milliseconds; with a motion it fires about 62 ticks,
each with a frame, about 1 s of real time.

#### D5.5 The simulated world in Playwright

"Stand-in" means: the init script replaces the browser's interface in the page, before the
app's code runs, with an object that the harness drives through `window.__sunshineWorld`. The
stand-ins are harness code (`web/tests/harness/page/`), bundled by the harness into the init
script; they are not part of the build.

| Part of the world | Mechanism | Engines |
| --- | --- | --- |
| The app's files | `context.route('https://sunshine.test/**')` from `web/dist`; `/__harness/blank` (an empty page of the origin, for storage work before a launch); the seed in the init script's text (D5.3) | all |
| Three servers, held, failed, slow answers, 404, headers, defects (steps 5 to 19) | `context.route` per host, answered by the world (D5.4). Map tiles: a white PNG made once. Elevation tiles: D6.2 "terrain". | all |
| Offline (step 5) | Stand-in for `navigator.onLine` plus the `online` and `offline` events; routes abort. `context.setOffline` is not used: it would also cut the app's own files. | all |
| No internet access (step 7) | `navigator.onLine` stays true; every request to the three servers fails with a network error | all |
| Clock (steps 1, 3, 4) | The seed's `start` and the hook (D5.3). The browser's own `Date` is left alone; the app never reads it. | all |
| Time zone (step 2) | Chromium: one CDP session, `Emulation.setTimezoneOverride`, at the start and on a change (the context sets no `timezoneId`, which would block the override). Firefox, WebKit: the context's `timezoneId`; a change after the launch is not available there. | Chromium (changes), all (start) |
| Location and permissions (steps 25 to 32, 203, 205, 206) | Stand-ins for `navigator.geolocation` and `navigator.permissions` (4.4): the prompt counts as open from the first `watchPosition` or `getCurrentPosition` while access is not decided; answers arrive as positions or as `PERMISSION_DENIED`; `location switched off` gives `POSITION_UNAVAILABLE`; a remembered answer persists over reloads of the scenario | all |
| Storage before a launch (steps 33 to 36, 258) | On `/__harness/blank`: `localStorage` entries from `data/settings-format.ts`; IndexedDB records by `PLACE_DB` from `data/places-format.ts` | all |
| Storage refused (step 40) | Stand-ins: reading `localStorage` throws `SecurityError`, `indexedDB.open` fails | all |
| Removing fails (step 41) | Stand-in: `IDBObjectStore.prototype.clear` and `delete` raise an error on the transaction | all |
| Cleared data (step 42) | CDP `Storage.clearDataForOrigin` (Chromium); else `localStorage.clear()` and `indexedDB.deleteDatabase` on `/__harness/blank` | all |
| HTTP cache (step 207) | The harness's cache (D5.4), filled before the launch, kept over the scenario's page loads | all |
| Window, insets, rotation (steps 44, 45) | `page.setViewportSize`; insets: CDP `Emulation.setSafeAreaInsetsOverride`, which the app reads as `env(safe-area-inset-*)` | Chromium |
| Pixels per pt (step 210) | A new context with `deviceScaleFactor` | all |
| Text size (step 46, SITE-6) | CDP `Page.setFontSizes` (`standard` = 16 × percent / 100), the browser's own font size setting; the app sizes its text in `rem` | Chromium |
| Reduced motion, dark mode (step 48) | `page.emulateMedia({ reducedMotion, colorScheme })` | all |
| Mouse and keyboard (step 47) | A context with `hasTouch: false`; default `hasTouch: true` | all |
| Language, 12-hour clock (steps 48, 49) | The context's `locale` (default `en-US`). A browser has no clock setting apart from its locale, and `en-US` already formats with 12 hours; the step leaves the locale as it is, and the scenario shows that the app's times stay 24-hour (SITE-4). | all |
| No wake lock (step 50), keeping the screen on (step 161) | Stand-in for `navigator.wakeLock`, which records requests and releases; step 50 removes it | all |
| Launch, reload, close (steps 51 to 54) | A new page of the same context and `goto`; `page.reload()`; `page.close()`. Each load gets a new seed with the current S. | all |
| Background, foreground, screen off (steps 55 to 57, 162) | Stand-in for `document.visibilityState` and `hidden` plus the `visibilitychange` event; a held wake lock is released when hidden, as browsers do | all |
| Touch gestures (6.7, 6.8) | Chromium: CDP `Input.dispatchTouchEvent` with one or two touch points, moved in steps of at most 20 pt; the app listens to pointer events. Taps: `page.touchscreen.tap`. | Chromium |
| Mouse, wheel, keys (steps 73, 86, 220) | `page.mouse`, `page.keyboard` | all |
| Links opened outside (steps 111, 112) | The context's `page` event: the new tab's address is recorded and the tab closed before it loads; its request is aborted | all |
| Pixels (steps 135, 146, 230) | `page.screenshot` of the clip, decoded on `/__harness/blank` with `createImageBitmap` and a canvas | all |
| Accessibility (6.15) | Roles, names and values from the DOM by the rules of the accessible-name computation that Playwright's `getByRole` and `ariaSnapshot` use; announcements from `aria-live` | all |
| Browser engine (step 216) | The Playwright project (D6.2) | per tag |

Steps available in Firefox and WebKit: everything marked "all". The two scenarios tagged for
them use steps 33, 52, 100, 102, 216 and 237 only.

Verified in the spike with Chromium 153: the route-served origin with a module worker, the seed
by synchronous request, `Emulation.setTimezoneOverride` twice in one page,
`Page.setFontSizes` (1 rem from 16 px to 32 px), `Emulation.setSafeAreaInsetsOverride`
(`env(safe-area-inset-top)` 47 px), `Emulation.setDeviceMetricsOverride`, two touch points
arriving as two `pointerType: "touch"` pointers. Not verified here, because the engines are not
installed: the route-served origin and the stand-ins in Firefox and WebKit (risk R6).

### D6 Test harness

#### D6.1 Case runner (QA-4)

- `pnpm --dir web test:cases` runs `web/tests/cases/run.ts` in Node. It reads every folder of
  `spec/cases/` and `spec/extra-cases/` whose `platforms` include `web`.
- A case kind is one file `web/tests/cases/kinds/<kind>.ts`, found by its name; a case whose kind
  has no file fails (QA-4). Each exports
  `check(c: CaseFile, ctx: CaseContext): Promise<Finding[]>` with
  `Finding = { value: string; expected: unknown; actual: unknown; tolerance: unknown; ok: boolean }`.
  The comparisons of `spec/cases/README.md` section 2 are in `tests/cases/compare.ts`, once.
- `ctx.calc` is the namespace of the app's calculations (every export of `web/src/core/*.ts`).
  A kind calls calculations only through `ctx.calc`, never by an import of its own. So the
  proof (D6.5) can pass the runner a namespace with one function replaced, and nothing else of
  the path differs.
- Terrain: `ctx.terrain(c.dem)` gives a new `TileTerrain` (empty caches, QA-4) over
  `PinnedSource`, a `RawTileSource` that answers exactly the rows of
  `spec/testdata/manifest.csv` whose sets the case names: status 200 with the file's bytes, 404
  as `not-published`; a read outside the sets fails the case. Synthetic terrain, a synthetic
  sun and a synthetic horizon of a case are passed as `SyntheticTerrain implements Terrain`
  (in `tests/cases/`), as the `sun` argument and as `horizonFromTable`, and replace nothing
  else. The decoder is `createWebpDecoder` with the wasm file's bytes, the module that the
  workers use.
- A case's device zone is `zoneRules(zone)`: no global state changes.
- Cases run in a pool of `node:worker_threads`, one per core, longest first by
  `web/tests/cases/weights.json` (measured milliseconds, written with `--weights`).
- **Duration.** A probe's runner took about 15 min for the 96 cases and 6 min for `ref-65`;
  DX-3 gives the fast jobs 5 min. The plan: four parallel workers; `ref-65` (85 000 cells
  against point sunshine) traces, for each sample point, only the two grid azimuths around the
  sun (`HorizonOptions.azimuthIndices`), through the same ray function as a full horizon, in
  batches of rows so that memory stays flat; the overlay itself is computed by the sweep of
  package 19. Target: all cases in 3 min on 4 cores, `ref-65` in 60 s. The cases are a CI job of
  their own (`web-cases`), beside `web-checks`, so that each stays under 5 min. If the target is
  missed after package 19, the first measure is profiling the ray loop, the second is a matrix
  of two case jobs whose parts a third step merges before the report check; no case is ever
  left out or shortened.
- Output: the report part `web/reports/cases.json` (`docs/test-report.md`): one entry per case
  and one per case scenario (the 185 scenarios of step 199 take their case's result). A failed
  case names each failed value with expected, actual and tolerance (DX-5).
- DX-2: `--case <folder name>`, `--failed` (the failed cases of the last part).

#### D6.2 Scenario runner (QA-1, QA-3, QA-6)

- **Features.** `scripts/scenarios.mjs` first runs
  `node tools/spec/generate.mjs --platform web --out web/tests/.features` (not committed), so
  the runnable copies are always those of the specs. It then starts Playwright Test with
  `web/tests/harness/playwright.config.ts`.
- **One spec file, `tests/harness/runner.spec.ts`,** reads every feature file with a small
  parser for exactly what the generator writes (`Feature:`, a tag line, `Scenario:`, step
  lines, data table lines) and declares one Playwright test per scenario, titled with the
  scenario's name inside a `describe` titled with the feature's name.
- **Matching.** Each step's text is matched with `matchStep(loadVocabulary(root), text)` of
  `tools/spec/lib/steps-doc.mjs`, the matcher of the lint. It gives the step's number and its
  captures. No match, or more than one, fails the scenario.
- **Definitions** are registered by number:

  ```ts
  // tests/harness/registry.ts
  export interface StepCall { readonly number: number; readonly text: string; readonly captures: readonly Capture[]; readonly table: readonly (readonly string[])[] | null }
  export type StepImpl = (world: World, call: StepCall) => Promise<void>;
  export function defineStep(number: number, impl: StepImpl, opts?: { engines?: readonly ('chromium' | 'firefox' | 'webkit')[] }): void;
  ```

  A step number without a definition fails the scenario with "step <n> has no web definition";
  nothing is skipped or pending. `tests/harness/params.ts` parses the parameter types of 3.2 to
  3.8 once (`position` with the named positions, `point`, `duration`, `instant`, `datetime`,
  `zone`, `colour`, `tolerance`, `count`, `requests`, `request`, `target`), so two definitions
  never read a type differently.
- **Around each step** the runner does what section 5 says: the definition's action, wait for
  idle (D5.4), and for a σ step while the app runs, an advance of 1 s. Whether a step settles
  comes from the vocabulary (`settle`: `always`, `never`, or `conditional` for steps 79, 86
  and 87, whose definitions say when, as their rows do); steps 3, 4 and 94 advance S
  themselves. A definition never waits by itself and never sleeps. Each step is a `test.step`, so
  the report names the failing step (DX-5).
- **`World`** (`tests/harness/world.ts`) is the scenario's world of D5.4 with what the
  definitions use: `world.page`, `world.hook` (typed calls into `window.__sunshine`),
  `world.servers`, `world.terrain`, `world.cache`, `world.requests` (the log and its queries by
  `{requests}` and `{request-kind}`), `world.location`, `world.storage`, `world.device`,
  `world.clock` (`advance`, `now`, `startOfScenario`), `world.launch()`, `world.el(target)`
  (a locator by test id, or by text inside a target), `world.notes` (steps 221, 222, 226).
  Its full interface is written by package 02 in `world.ts` before any definition, and is the
  contract of the step packages; they add to their own part (`world.servers` belongs to
  package 05, and so on, as each brief says) and to nothing else.
- **Terrain** (`tests/harness/terrain.ts`, package 06). Synthetic terrain is a height function
  with `no heights` parts (4.3). A tile is made by sampling pixel centres, rounding to 1/256 m,
  Terrarium encoding and lossless WebP (`@jsquash/webp/encode.js`, a development dependency,
  `lossless: 1`, `exact: 1`). A tile of one height everywhere is encoded once per height and
  reused for every key, so the default plain costs one encoding. Other tiles are cached by
  their content's hash under `web/tests/.cache/` (not committed). The package proves by a unit
  test that decoding a made tile with the app's decoder gives the heights back exactly.
- **Checks of every scenario (4.7)**: a request to a foreign host; on real terrain a tile
  outside the sets; a crash of the page, an uncaught error or an unhandled rejection in the
  page or a worker; an action without a target; the real-time limit.
- **Projects.** `chromium`: every scenario without `@browser-firefox` or `@browser-webkit`,
  without `@case` (reported by the case runner) and without `@timing`. `firefox` and `webkit`:
  the scenarios with their tag. `timing`: the `@timing` scenarios, one worker. `selftest`: the
  features of `tests/selftest/` against the stub (below). SITE-1's "latest two major versions"
  of the real browsers is a manual check (step 216); what the automated suite shows is that the
  website works in the three engines that Playwright pins.
- **Sharding (DX-4).** `scripts/shards.mjs` sorts the scenarios by their measured duration in
  `tests/weights.json` (an unknown one counts as the median) and deals them greedily into m
  shards; a unit test shows that the shards together hold every scenario exactly once.
  Playwright's own `--shard` is not used: it splits by count, not by duration. CI runs 6 shards
  with 3 workers each; the browser-tagged scenarios are in shard 1.
- **Targeted runs (DX-2).** `--name "<scenario>"` (exact name), `--rule VIEW-11` (the tag
  `@VIEW-11`), `--capability <name>`, `--failed` (the failed scenarios of the parts in
  `web/reports/`), `--case` for the case runner. Each writes a part like any run.
- **No retries**, `forbidOnly`, no `test.skip`, `test.fixme` or `test.fail` anywhere; the
  boundary check greps the tests for them (QA-3).
- **Failures (DX-5).** `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, written
  under `web/test-results/`, which CI uploads with the report part.
- **Expected durations.** One scenario locally, with the build present: 2 to 5 s, browser
  start included (DX-3: 30 s). The whole suite is estimated at 110 min of single-thread time:
  most scenarios take 3 to 6 s because a launch computes a horizon over about 200 tiles of the
  default plain; overlay scenarios take 10 to 60 s. With 6 shards of 3 workers that is 6 to
  8 min of wall clock per shard, beside 2 min of setup: inside DX-3's 20 min for the pull
  request. Locally, on 4 cores, the whole suite takes about 40 min; it runs in the background
  and is polled. Package 35 replaces the estimate by `weights.json` and the measured times.

**The stub and the self-test.** `web/tests/stub/` is a second, tiny page with its own Vite
configuration (`vite.stub.config.ts`, output `web/tests/stub/dist`): it creates one element for
every web test id of 10.2, read from `node tools/spec/vocabulary.mjs --json`, with the element
kind a small table gives it, uses the real `src/platform` and `src/testhook`, and has no
behaviour. It stays a stub for good. The features in `web/tests/selftest/` are written by hand
in the generator's format and run against it, in the project `selftest`, outside the report.
They are how every step definition is run at least once, also the 19 web steps that no web
scenario uses (11, 17, 19, 65, 80, 90, 91, 98, 104, 105, 106, 125, 134, 153, 164, 166, 167,
172, 229), and how a definition is shown to fail when it should:

- the tag `@fails-at-<n>` says that the scenario's n-th step must fail and the steps before it
  pass; the self-test then counts the scenario as passed, and as failed if that step passes;
- the tag `@stage-<name>` runs `tests/selftest/stage/<name>.js` in the page after each launch,
  to put the stub into a state (a text, an attribute, a hook value such as the camera or a
  frame record) that a check then reads.

Each step package writes, for each of its steps, at least one self-test scenario in which the
step passes and, for each check, one in which it fails.

#### D6.3 Timing job (BUDGET-2, 6.16)

The 25 `@timing` scenarios run in the project `timing`: Chromium, one worker, one scenario
after another, in a CI job of their own. Steps 194 to 198 load the built website with
`seed.mode = 'works'`: no user interface is mounted; the same `composeApp` builds the same
services, and `TestHook.works.run(work, view)` runs the work through them (4.6 item 6): the
scheduler, the elevation store, the workers, the decoder. The servers answer from the pinned
sets (step 22). `Works` first brings into memory what the work's definition in 3.3 says is
there already, then measures the work with `Clock.stopwatch` and returns the tiles read.
A measurement is the median of 5 runs after 2 runs that are not counted; ratios compare
medians of the same page load (BUDGET-2 "ratios measured in the same run"). Only budgets of
20 ms or less, ratios and tile counts are checked (BUDGET-2); the job writes the part `timing`.

#### D6.4 The report (QA-3)

The parts are `web/reports/cases.json` (case runner), `web/reports/shard-<n>.json` (reporter
`tests/harness/reporter.ts`; a local run of the whole suite writes `shard-1.json`),
`web/reports/timing.json`. The reporter takes the capability from the `Feature:` line and the
name from the `Scenario:` line of the runnable copies, the commit from `git rev-parse HEAD`,
and maps Playwright's outcomes as `docs/test-report.md` section 3 says; `skipped`, `interrupted`
and `timedOut` are never written as passed. `node tools/checks/merge-reports.mjs` merges and
`node tools/checks/report-check.mjs --platform web` checks. The writers (`reporter.ts`,
`tests/cases/report.ts`), the runner, the registry and the scripts are listed in
`docs/trust-critical-files.md` by package 02 and package 03.

#### D6.5 Harness proof (GEN-13 point 2)

`web/tests/proof/wrong-calculation.test.ts`, a unit test in the fast job, before any feature
code:

1. runs the case `ref-25` (kind `terrarium-decode`: three colours, compared exactly) through
   the case runner with the app's calculations: it passes;
2. runs it again with `ctx.calc` in which `terrariumHeight` is replaced by a deliberately wrong
   one (the blue channel divided by 255): the runner reports the case as failed and names the
   value, expected, actual and tolerance;
3. runs a case of an unknown kind (a temporary folder): it fails.

Package 14 adds the same proof for a sun case (`sunPosition` with the elevation raised by
0.3°), and package 15 for `ref-42-interlaken` (a pinned tile read through the decoder, with a
decoder that swaps two channels). That a scenario missing from a report fails the report check and that a changed case
fails the lock are proven in `tools/checks/test/` already.

### D7 CI, local check, deployment

Jobs added to `.github/workflows/ci.yml` (job id, name, when). Each uses checkout and
`.github/actions/setup-tools` as the existing jobs do, then
`pnpm --dir web install --frozen-lockfile`. Actions are pinned by commit as the file does.

| Job | Runs | Commands | Uploads |
| --- | --- | --- | --- |
| `web-checks` "Web: lint, types, unit tests, build" | every push and pull request | `pnpm --dir web lint`, `typecheck`, `test:unit`, `build` | `web-dist` (the static files, DX-6) |
| `web-cases` "Web: cases (QA-4)" | every push and pull request | `pnpm --dir web test:cases`; `node tools/checks/report-check.mjs --platform web --report web/reports/cases.json --only cases` | `web-report-part-cases` (always) |
| `web-scenarios` "Web: scenarios, shard n of 6" | pull requests and `main`; matrix `shard: [1, 2, 3, 4, 5, 6]`, `fail-fast: false` | `pnpm --dir web run setup` (browsers cached by the Playwright version), `build`, on shard 1 `test:selftest`, `test:scenarios --shard ${{ matrix.shard }}/6` | `web-report-part-shard-<n>` and `web-test-results-<n>` (always) |
| `web-timing` "Web: timing (BUDGET-2)" | pull requests and `main` | setup, `build`, `test:timing` | `web-report-part-timing` (always) |
| `report-web` "Web test report (QA-3)" | as `docs/test-report.md` section 6 writes it, `needs: [web-cases, web-scenarios, web-timing]` | merge, report check, "Every test passed" | `web-test-report` |
| `web-pages` "Web: publish main (DX-6)" | push to `main`, `needs: [web-checks, report-web]` | `actions/configure-pages`, `actions/upload-pages-artifact` of `web-dist`, `actions/deploy-pages`; `permissions: { pages: write, id-token: write }`, `environment: github-pages` | the published site |
| `web-targeted` "Web: targeted run (DX-2)" | `workflow_dispatch` only, the one job of such a run; inputs `select` (`rule`, `name`, `capability`, `case`, `failed-scenarios`, `failed-cases`) and `value`, passed through the environment | `test:scenarios --rule`, `--name` or `--capability`, `test:cases --case`, or `--failed` of either on the parts of the run named (downloaded with `actions: read`); setup and `build` for scenarios | `web-report-part-targeted` and `web-test-results-targeted` (always) |

A push to a branch without a pull request runs `web-checks` and `web-cases` only (DX-4). A
targeted run (`workflow_dispatch`) runs `web-targeted` only; it checks nothing of a push, so it
has no step in `scripts/verify-local.sh`: its commands are the runners' options of D6.

Steps of `scripts/verify-local.sh`, the same commands in the same order:

| Array | Steps |
| --- | --- |
| `STEPS` (every push) | `pnpm --dir web install --frozen-lockfile`; `pnpm --dir web lint`; `pnpm --dir web typecheck`; `pnpm --dir web test:unit`; `pnpm --dir web build`; `pnpm --dir web test:cases`; the report check with `--only cases` |
| `PR_STEPS` (with `BASE_REF`) | `pnpm --dir web test:selftest`; `pnpm --dir web test:scenarios`; `pnpm --dir web test:timing`; `node tools/checks/merge-reports.mjs --out web/reports/web-test-report.json web/reports/cases.json web/reports/shard-1.json web/reports/timing.json`; `node web/scripts/verify-report.mjs` |
| `QUICK_STEPS` | `pnpm --dir web lint`; `pnpm --dir web typecheck` (both together under 20 s) |

`web/scripts/verify-report.mjs` runs the report check on the merged report and passes its exit
code on, with the one case of D9 gap 2.

The one command each of DX-1, documented in `web/README.md`: install
`pnpm --dir web install --frozen-lockfile && pnpm --dir web run setup`; build
`pnpm --dir web build`; run `pnpm --dir web dev`; tests `pnpm --dir web test`; every CI check
`BASE_REF=origin/main ./scripts/verify-local.sh`. Prerequisites: Node 22.23.5 as `.node-version`
pins it for CI and the local check (the tools run on 22.20 or newer), pnpm 10.28.0, and the root
`pnpm install --frozen-lockfile`.

**Pages.** The site is deployed by GitHub Actions (the repository's Pages source is "GitHub
Actions"), from the artifact that `web-checks` built on `main`: the files that the tests of
that commit ran. `base: './'` makes them work under `/<repository>/`. `robots.txt` lies in the
site's folder; on a project page that is not the host's root, which is the case "where the
host allows it" of SITE-1: the `noindex, nofollow` meta tag is on the page in any case.

### D8 Decisions a user could notice (GEN-3)

These go into `docs/implementation-overview.md` (package 35 writes the document; every package
reports further ones in its delivery, in the same form). Those below are needed by more than
one package and are fixed here.

| # | Decision | Rule |
| --- | --- | --- |
| 1 | Version `0.2.0`: `Sunshine 0.2.0` in About. | CFG-3 |
| 2 | Layout: **compact** when the window is narrower than 600 pt and taller than wide; otherwise **wide**. Margins to the safe area and between floating elements 8 pt. Wide: the controls in a left column and the information panel in a right column, each 344 pt wide at most and at least 8 pt away from the crosshair's clear box. The clear box is the crosshair's box plus 24 pt on each side. A "very low window" is one lower than 400 pt. | VIEW-10, VIEW-11 |
| 3 | A position is fresh for F = 30 s. | POS-4 |
| 4 | The search pause is 300 ms. | FIND-2 |
| 5 | Two entries of the same name within 300 m are one. | FIND-4 |
| 6 | Motions: a move of the camera to a place takes 300 ms, a zoom step (double tap, wheel notch, `+`, `-`) 200 ms; a fling of the map or of the tape lasts at most 500 ms; with reduced motion each happens at once. The camera is at rest 200 ms after its last move. All of them end within the settle second. | LOOK-4, VIEW-8 |
| 7 | A second tap within 250 ms and 24 pt of the first is a double tap; a single tap acts when that window has passed. | VIEW-6, SITE-4 |
| 8 | The date dialog is our own `<dialog>`: a heading with the month and year, buttons to the month before and after, and a grid of day buttons; days outside the offered range are disabled. The clock dialog is our own `<dialog>` with two `<select>` elements, hours `00` to `23` and minutes `00` to `59`. | INFO-4, SITE-4 |
| 9 | `Open-source licences` opens a dialog with the list, not a page (VIEW-1 lists no such page). | CFG-3 |
| 10 | Accessibility actions on the web are key commands of the focused element, named in its accessible description: the map `Zoom in` (`+`) and `Zoom out` (`-`); the time tape `Earlier` (Left) and `Later` (Right). The tape is a `role="slider"` named `Timeline` whose value text is the selected time. The map is a focusable `role="application"` named `Map`. | LOOK-5, SITE-4 |
| 11 | The overlay's cells lie on a lattice fixed to the world at the view's zoom (D4.3); the hatching is 2 pt of Hatch in every 8 pt, at 45°, in world pt. | OVL-3, LOOK-3 |
| 12 | Notices and other texts that the spec gives only by their meaning: the owner of the element writes the text, in the spec's voice (PRIN-7), and reports it. | GEN-3 |
| 13 | The two marks `′` and `″` are set in Noto Sans (D9 gap 1). | LOOK-2 |
| 14 | The worker pool has 1 to 3 workers: half the cores the browser reports. | SITE-3 |

What the dialogs of decision 8 mean for the tests (the contract between packages 10 and 23):
`#date-dialog` carries `data-value`, `data-min` and `data-max` as `YYYY-MM-DD` (under the hook's
switch); its day buttons carry `data-date="YYYY-MM-DD"`; the month buttons carry
`data-action="previous-month"` and `"next-month"`. `#time-dialog` holds
`select[data-part="hour"]` and `select[data-part="minute"]`. Sliders are `<input type="range">`
whose `aria-valuetext` is the value as shown; switches are `<button role="switch">` with
`aria-checked`; the choice dialog is a `role="radiogroup"` of `role="radio"` buttons with
`aria-checked`; the overlay toggle likewise; a page's entries are `<button>` elements, links
are `<a target="_blank" rel="noopener">`.

### D9 Gaps and readings (GEN-6)

The readings of the checkers in `docs/generation/findings.md` bind every package; each brief
names those that touch it. Gaps found while designing:

1. **The typeface has no `′` and `″`.** LOOK-2 sets all text in Atkinson Hyperlegible Next;
   EARTH-5 writes `46°49′05.5″ N`; the scenario "The bundled typeface holds the marks of
   coordinates" asks for a glyph for each. The font's files (5.3.1, both subsets) have none for
   U+2032 and U+2033; every other character the app shows is there. Reading: the bundled
   family is completed by a face of the same family name for exactly these two code points,
   taken from Noto Sans (OFL-1.1), so that no device falls back to a font of its own. Step 232
   reads the `cmap` tables of the bundled font files whose `@font-face` rules name the family.
   Reported to the product owner as a contradiction of the spec with the font.
2. **Firefox and WebKit cannot run in the generation's container.** GEN-9 wants the local check
   to pass before a pull request; `docs/test-report.md` section 6 lets no exit code but 0 pass;
   the two scenarios of step 216 need engines that only CI installs. Reading: the local run
   never skips them. Where an engine's executable is missing and `CI` is not set, the two
   scenarios fail with "browser not installed", the report stays complete, and
   `web/scripts/verify-report.mjs` passes only if the report check's findings are exactly these
   failures, printing a `[NOTE]` that names them, as the verify script does for the steps it
   leaves out without `BASE_REF`. In CI, and wherever the engines are installed, nothing is
   tolerated. The script is trust-critical and listed.
3. **EARTH-2's literal.** The limit is the literal `85.0511287798`, not `atan(sinh π)`; step 247
   compares exactly. The camera clamps to the literal.
4. **A failed map tile is Fog**, also where a tile of a lower zoom is loaded; no stand-in is
   drawn (NETW-6, findings).
5. **Memory.** NETW-5's "only in the browser's HTTP cache" speaks of storage across page loads.
   The website keeps raw and decoded tiles in memory while the page lives.
6. **The slowed notice** shows while a request has been held back by a 10 s or 60 min window of
   NETW-4 for 2 s or longer; the concurrency limits and a server's pause do not show it.
7. **A server's pause on the web.** A 429 or a 503 with a `Retry-After` that the page can read
   pauses the server until the time it gives; a 429 without one pauses it for 5 s, a 503 without
   one does not pause it. The `Retry-After` of a cross-origin answer is readable only where the
   server exposes it, so on the web it mostly counts as absent (NETW-9 "Web").
8. **Text size.** SITE-6's "browser's font size" is tested with the browser's font size setting
   (`Page.setFontSizes`), its "zoom" as a window of half the size at 2 pixels per pt.
9. **Location switched off** (step 25) reaches a website only as `POSITION_UNAVAILABLE`.
10. **Readable states and icon names are rendered only under the hook's switch** (4.6: "each
    exists only in test builds or behind a test-only switch"); test ids are always there
    (LOOK-6).
11. **A change of the time zone after the launch** (step 2) can be simulated in Chromium only.
    No scenario of Firefox or WebKit needs it.
12. **The works mode** mounts no user interface; the works run through the services that the
    app uses, built by the same `composeApp`, in the same build (4.6 item 6).
13. **An answer at the instant of its timeout** counts as arrived (D5.1).

### D10 Budgets and feedback times: how each is checked

| Rule | Check |
| --- | --- |
| BUDGET-2, BUDGET-4 (≤ 20 ms, ratios) | The `@timing` scenarios in `web-timing` (D6.3) |
| BUDGET-4 (the other budgets), BUDGET-3, BUDGET-6, BUDGET-7 | Manual checks (`docs/manual-checks.md`), read from the debug box's `Timings` (CFG-4). Package 32 records what it measured on this machine in its delivery, as information. |
| BUDGET-5 | Step 198 in the `@timing` scenarios: `WorkResult.tilesRead` from `Terrain.tilesRead` |
| DX-1 | `web/README.md`; package 35 runs the commands on a fresh clone |
| DX-2 | The options of D6.1 and D6.2; a self-test runs each once |
| DX-3 | `--quick` under 1 min; `web-checks` and `web-cases` each under 5 min; one scenario under 30 s; the pull request under 20 min. Package 35 records the medians of 3 runs. |
| DX-4 | The jobs' `if:` conditions (D7); the shard unit test |
| DX-5 | Reporter and case runner (D6); a self-test with `@fails-at` checks the failing step's name in the part |
| DX-6 | `web-dist` artifact; `web-pages` |

## Risks / Trade-offs

In the order in which the plan retires them.

| # | Risk | Mitigation | Retired by |
| --- | --- | --- | --- |
| R1 | The seam is wrong or flaky: idle is declared too early, an answer overtakes a timer, a timer runs on real time. Every scenario rests on it. | One `Platform`; the boundary check; the advance loop inside the page; unit tests of both clocks; self-tests that hold, delay and fail answers at exact instants against the stub; the self-test run 3 times in a row without a difference before wave 3 starts. | Waves 1 and 2 |
| R2 | Parallel packages meet at interfaces that do not fit. | D4 is binding and exists as typed stubs before wave 3; the type check runs in every package; `compose.ts` is fixed; closing packages in wave 6. | Wave 2 (package 04), then each merge |
| R3 | The case runner is slower than DX-3's 5 min or runs out of memory at `ref-65`. | D6.1's plan; measured by package 19 at delivery. | Wave 4 |
| R4 | Horizon and overlay are too slow in the browser or read too many tiles (BUDGET-4, BUDGET-5: 53 and 70). | The timing scenarios exist from wave 3 and are run by packages 15, 19, 20; workers; the sweep. | Waves 3 to 5 |
| R5 | The suite is slower than 20 min on CI. | Duration-weighted shards; one encoding for the default plain; `advance` in the page; measured after wave 5; a seventh and eighth shard are one line. | Wave 6 |
| R6 | Firefox and WebKit behave differently under routes or stand-ins, and cannot be tried locally. | Their two scenarios use six simple steps; the first push after wave 2 lets CI run the self-test of those steps in both engines. | First CI run after wave 2 |
| R7 | Our own map renderer: tile seams, gestures, fractional zoom, pixel-exact checks. | Small scope (north-up, raster); frames are recorded and checked from wave 4; package 30 closes. | Waves 4 and 6 |
| R8 | The layout of VIEW-11 over 16 window sizes, insets and 200 % text. | A pure `layout()` with unit tests over all sizes the scenarios use; package 25. | Waves 4 and 6 |
| R9 | New major versions (TypeScript 7, Vite 8, Preact 11). | The spike built and type-checked them together; all pinned. | Wave 1 |
| R10 | Making synthetic terrain tiles is slow (lossless WebP of 512 × 512 px). | Uniform tiles once per height; a disk cache by content hash. | Wave 3 (package 06) |

Trade-offs taken: our own map renderer and Gherkin runner cost code but remove two
dependencies whose behaviour the tests would have to fight; one build with a dormant hook costs
a few kilobytes in the published files; the network on the main thread costs a copy of each
tile's bytes to a worker (transferred, not cloned).

## Migration Plan

Nothing exists to migrate. The work is merged wave by wave (`tasks.md`); the generation branch
is never left without a passing type check, lint and unit tests. Until wave 4 `web-cases`, and until
wave 6 `report-web`, are red by design where calculations or behaviour are still missing: a missing
kind fails its cases, a missing behaviour fails its scenarios, and nothing is skipped (QA-3).
`tasks.md` says per wave which steps of the local check are expected to pass. Publishing is the
last task; a bad deployment is undone by deploying the commit before.

## Open Questions

None waits for an answer (GEN-12). Reported to the product owner with the readings above: the
typeface's missing marks (D9 gap 1), and the engines that the generation's container lacks
(D9 gap 2).
