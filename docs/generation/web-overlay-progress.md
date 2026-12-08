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

## In progress

- Scenarios of sun-shade-overlay.feature, then debug-info, time-selection, performance,
  user-interface (overlay parts).

## Next

- Measure PERF-7 timings in the browser; agreement-check scenarios; PERF-10 ratio.

## How to run locally while the map screen is being changed

The map screen must call `overlay.setActive(...)` (needs file). Until it does, a local copy of
`web/` in the scratchpad gets a one-line patch (never committed) and runs with its own port:
copy `web/` (without node_modules), link node_modules, link `spec/` and `openspec/` next to it,
add `this.overlay.setActive(this.app.overlay === 'sun-shade')` at the top of `MapScreen.render()`
and `agreementCheckOn: () => app.s.debugAgreement` to the host, set PORT 4273 in the copy's
`playwright.config.ts`, then `npx bddgen && npx playwright test --project=scenarios ...`.
