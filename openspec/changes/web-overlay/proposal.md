# Proposal

## Why

The `Sun & shade` overlay (spec 3.7) is the product's main picture: where the sun shines on the
visible area at the selected time and through the day. It is the last feature and the most costly
in time and memory (PERF-7 to PERF-11), so it is built on the calculations and the worker design
that exist.

## What Changes

- `web/src/core/overlay/`: the convex-hull directional sweep of C.3 on packed 2-bit grids; the
  overlay case adapter.
- `web/src/services/overlay/`: day manager, kept days, reuse of earlier days (SHADE-14), pictures
  (north-up Mercator images), timing works, the agreement check of DEBUG-7.
- UI: the `Sun & shade` toggle, the status card, the strip's steps, the debug lines of the overlay.
- Worker B runs every `Sun & shade` job, the selected time's step first; worker F keeps the horizon.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements row 6 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
  **In progress when the changes were recorded**: the overlay is merged (200b1dd) but its checks are
  not all green and PERF-10 is not shown to hold.
- Platform folder: `web/`; it reads no code of another platform (PROJ-7).
- Trust-critical files: none added.
- Recorded after the work, at the end of the run, not archived. Merge commits: cca1017 (overlay
  core), a671f92 (the day, with 52ece3b), 185da15 and 6a01c5b (status card, timing works), 200b1dd
  (worker B, sweep speed-ups, the agreement check).
