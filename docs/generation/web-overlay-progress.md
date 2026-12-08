# Web overlay (step 6 `web-overlay`): progress

Kept current by the overlay implementer so that a successor can resume.

## Where things are

| Part | Files |
| --- | --- |
| Grid geometry (gnomonic frame rotated to the sun, lines, cells, packed 2-bit codes) | `web/src/core/overlay-grid.ts` |
| The sweep (convex hull per line, exact curvature, SHADE-3 zooms, far-field bundles, exact upwind cut, missing data, night rule, tile plan, tile-array fast path, the tests' horizon replacement) | `web/src/core/overlay-sweep.ts` |
| The image of a step (north-up, 1 px per pt, hatching, combined layers) | `web/src/core/overlay-raster.ts` |
| Unit tests (REF-50/53/54/55 analytic, coverage, split invariance, agreement with the point tracer) | `web/src/core/overlay.test.ts` |
| Worker protocol, worker, pool (split by lines over all workers; background one step per worker; cancel; "only waiting for a server" phase) | `web/src/engine/overlay/{protocol,overlay-worker,overlay-pool,overlay-terrain}.ts` |
| Days, kept days (LRU, ≥ 4, 160 MiB), scheduler (SHADE-11–13), reuse after pans (SHADE-14), PERF-10 timing | `web/src/engine/overlay/{days,scheduler,reuse,pan-timing}.ts` |
| Map layer (canvas source, nearest, no fade; `overlay-layer` test id) and the controller (OverlayController, debug values, agreement check, `timed`) | `web/src/ui/overlay/{overlay-layer,overlay-controller}.ts` |
| Case harness, kind `overlay` | `web/tests/cases/harness-entry.ts` (`overlayCase`) |

## Done

- Core sweep with unit tests (13 pass).
- Cases: all 12 overlay cases pass (ref-50-cell-sun/-unknown, ref-53, ref-54-shade/-sun,
  ref-55-shade/-sun, ref-58-overlay, ref-59-overlay, ref-64-z12/-z17, ref-65).
- Workers, scheduler, kept days, reuse, drawing, controller; the factory switched to the overlay
  (`web/src/ui/overlay-factory.ts`).
- Needs of the map screen written to `docs/generation/web-ui-needs.md` ("From the overlay").

## Scenario results (local copy with the setActive wiring, see below)

- sun-shade-overlay.feature: 64 of 74 passed on the first full run; after fixes (marker element,
  opacity without transition, abortable tile waits) 3 more pass. Remaining failures, none in the
  overlay's code:
  - `The cells cover the visible area up to its top corner and its side`, `At map zoom 11 the whole
    visible area is drawn …`: the point 196 pt right / 300 pt up is under the expanded attribution
    card (still expanded on the simulated clock) — map screen layout.
  - `The overlay moves with the map during a drag`, `During a pan the previous overlay moves …`:
    the newly visible area shows Fog (#E1E6EB), no map tile there yet — map tiles during a drag.
  - `After a drag of the time tape …`, `Moving the tape to a computed step …`: the tape selects
    another time than the scenario expects (23:55 for 17:30, 15:45 for 13:00) — time tape.
  - `Online, results with unknown cells are not reused`: the step `every elevation tile of zoom 14
    is served as a flat tile` keeps the earlier `answered with status 503` (web/tests/support/
    network.ts gives faults precedence over contents), while STEPS.md says the tiles are then
    answered with status 200 — step definitions.
- Days on flat default terrain in the Alps (e.g. debug-info `The Timings lines after a computed
  day`) stall under the paused page clock: the elevation requests stop at exactly 150 (WEB-22's
  10 s window in the tile worker's limiter) and never resume, although timers in workers run in
  real time in a plain test; with a running clock the same day completes in 14–21 s with 162–189
  requests. Interplay of the test clock with platform/limiter.ts / the tile worker; not overlay code.

## Measured (this machine: 4 cores, Chromium headless, pinned tiles held, `timed`)

| What | Values (5 runs) | Budget |
| --- | --- | --- |
| Lauterbrunnen 21 Dec 15:00, `Normal`, zoom 12 | 61–80 ms | 500 ms (PERF-7) |
| Lauterbrunnen 21 Dec 12:00, `Normal` | 43–75 ms | 500 ms |
| Lauterbrunnen 21 Dec 16:15, `Normal` | 66–103 ms | 500 ms |
| Lauterbrunnen 15:00, `Fast` | 41–50 ms | 250 ms |
| Lauterbrunnen 15:00, `Detailed` | 116–174 ms | 1 s |
| Interlaken 02:00 (night step) | 8–17 ms | 20 ms (CI) |
| Drawing one grid / combined from two | 11.5–15 / 12.7–17.9 ms (ratio 0.8–1.4) | ratio 1.5 (PERF-8) |
| A whole day, Interlaken, flat terrain, 2 background workers of 4 | 14–21 s (175 night steps) | 110 s (PERF-9) |
| Sweep, single thread, Node, synthetic Alpine tiles | 170–240 ms, ~60 ns per sample, 1.9–2.7 M samples | – |

## How to run locally while the map screen is being changed

The map screen must call `overlay.setActive(...)` (needs file). Until it does, a local copy of
`web/` in the scratchpad gets a one-line patch (never committed) and runs with its own port:
copy `web/` (without node_modules), link node_modules, link `spec/` and `openspec/` next to it,
add `this.overlay.setActive(this.app.overlay === 'sun-shade')` at the top of `MapScreen.render()`
and `agreementCheckOn: () => app.s.debugAgreement` to the host, set PORT 4273 in the copy's
`playwright.config.ts`, then `npx bddgen && npx playwright test --project=scenarios ...`.
