# Implementation overview

The parts of each implementation, how data flows through them, and where each part is
(PROJ-12). Each platform has its own heading.

## Website (`web/`)

A static site (WEB-2), built by Vite from TypeScript. No server of its own; every computation runs
in the browser. MapLibre GL JS draws the map; horizons and overlays run in Web Workers (WEB-8).

### Layers

Dependencies point downwards only. `core/` never imports from `platform/`, `engine/` or `ui/`.

| Layer | Folder | Holds | May use |
| --- | --- | --- | --- |
| Core | `web/src/core/` | Pure calculations, no DOM, no network, no timers: geometry and tiles (DOM-1–DOM-8), time zones, days and steps (DOM-15–DOM-19), the sun (DOM-20–DOM-23, SUN), Terrarium decoding and bilinear elevation (ELEV), the horizon profile (HOR), sunshine state and sun periods (PSUN), the overlay sweep (SHADE-1–SHADE-5), coordinate formats, LV95 and coordinate search text (MAP-10, SRCH-22–SRCH-25), Photon answers and saved-place matching (SRCH), text formats (DOM-32, DOM-33). | nothing but itself |
| Platform | `web/src/platform/` | The browser: requests with the limits of NET-5, NET-6, NET-10, NET-11 and WEB-22; WebP decoding (WEB-7); online state (DOM-29); storage (SET-17, WEB-10); geolocation (WEB-13); the wake lock (SET-7). | core |
| Engine | `web/src/engine/` | The computations as services: the elevation tile service (`elevation.ts` on the page, `tile-worker.ts` in its worker: one decoded copy per tile, shared by all users, ELEV-4 fallback, NET-4 de-duplication, requests no user needs any more dropped while they wait), the tile client every computation reads heights through (`tile-client.ts`), the altitude, the horizon worker, the overlay workers and the `Sun & shade` day scheduler (SHADE-11–SHADE-14). | core, platform |
| App | `web/src/app/` | The app state kept while the page runs (UI-3), the stored settings and last view (SET-17, MAP-6), the location button's state machine (LOC), the place search with its Photon limiter and saved places (SRCH), the wake lock (SET-7), the debug records (DEBUG), the values of the crosshair (sun, altitude, horizon, periods, strip). | core, platform, engine |
| UI | `web/src/ui/` | The screens of section 4: the map screen (map, crosshair, sun line, overlay image, floating elements, panel, time tape), the Settings, Custom resolution and Search pages, dialogs, notices; the app state kept while the page runs (UI-3). | core, platform, engine |

### Data flow

1. Camera moves (MapLibre) update the app state at once; the coordinates, the sun values, the sun
   line and the altitude follow every frame (DOM-12, SUN-10, ELEV-7). The altitude reads zoom-12
   tiles through the tile service.
2. After 300 ms at rest (DOM-12), the horizon worker computes the profile of the crosshair (HOR-10)
   from tiles of zooms 14/13, 12, 11 and 10 (HOR-4); the main thread derives the sunshine state,
   the sun periods and the strip from it (PSUN, TIME-14).
3. With `Sun & shade` at map zoom 11 or more, the overlay scheduler computes the visible area's
   grid of the selected time first, then the rest of the day nearest-first in background workers
   (SHADE-12), and draws each step as a georeferenced image under the floating elements
   (SHADE-8).
4. Tiles: every computation (the altitude on the main thread, the horizon worker, each overlay
   worker) reads heights through its own tile client, connected to the tile service's worker. The
   service decodes each tile once, keeps a bounded cache and hands heights to the clients that
   asked; it has the page request the tiles it lacks from Mapterhorn, through the platform's
   request limiter on the page's clock (NET-5, NET-6, NET-11, WEB-22). A computation that is
   cancelled or superseded tells its client, and a request that no client needs any more is
   dropped from the limiter's queue unsent (WEB-22, ELEV-8).

### Tests

| Part | Where | Runs |
| --- | --- | --- |
| Unit and property tests of `core/` and `engine/` | `web/src/**/*.test.ts` | Vitest (`npm run test:unit`) |
| Case runner (TEST-4) | `web/tests/cases/` | Playwright project `cases`, in Chromium, on the page `tests/cases/harness.html`, which binds the app's own modules |
| Scenarios (TEST-1) | `openspec/features/*.feature`, step definitions in `web/tests/steps/` | Playwright project `scenarios`, via playwright-bdd |
| Test report (TEST-7) | `web/tests/report/` | written by every Playwright run to `web/test-results/report.json`, checked by `scripts/check-report.mjs` |
