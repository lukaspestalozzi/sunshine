## Why

Step 6 of spec/SPEC.md 9.3 (`web-overlay`): the `Sun & shade` overlay of SHADE, computed in
workers and drawn over the map.

## What Changes

- `web/src/core/overlay-grid.ts`, `overlay-sweep.ts`, `overlay-raster.ts`: the sun-aligned grid,
  the convex-hull sweep of Appendix C.3, the image with the UI-35 hatching.
- `web/src/engine/overlay/`: the worker pool, the day scheduler, kept days, reuse after pans.
- `web/src/ui/overlay/`: the overlay controller (notice, strip, progress, debug values, agreement
  check) and the MapLibre canvas layer.
- The `overlay` case kind in `web/tests/cases/harness-entry.ts`.

Delivers (requirement ids): SHADE-1–SHADE-15, PERF-7–PERF-11, DEBUG-4–DEBUG-7, UI-35.

## Capabilities

### New Capabilities

None: step 2 (`add-specs`) wrote every requirement; this change sets `skip_specs: true`.

### Modified Capabilities

None.

## Non-goals

- The map screen's calls into the overlay (step 5 and 7, UI implementer).

## Impact

`web/src/core/overlay*`, `web/src/engine/overlay/`, `web/src/ui/overlay/`, the harness. The 12
overlay cases pass.
