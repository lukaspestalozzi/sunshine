# Package 20: the engine

Wave 4. Read `00-common.md` first; design D4.8, D5.1, D5.3; the rules below, in full, with their
scenarios; the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

Calculations run on the compute pool, cancellable and counted for "idle"; the altitude of the
crosshair and the works of STEPS 6.16 that need no sunshine exist.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/engine/Compute.kt`, `PointAltitude.kt`,
  `Stats.kt`, `Works.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. `Compute.run` over `Tasks.compute`: priorities (the selected time before the background day,
   OVL-7's share of threads), cancellation that is honoured within one row of work, a job
   waiting for a tile parked through `Tasks.waiting` so that it does not count as busy, results
   on the main thread, every start and end reported to the hook.
2. `PointAltitude` (INFO-1, TERR-3): the altitude at the crosshair at rest, with loading and
   unknown (the website's decision: fetched also with the details collapsed).
3. `Stats`: durations by the platform's stopwatch and tile sources, for the debug box. `Works`:
   each work of STEPS 6.16 as a function the timing steps start, those of the horizon and
   altitude now, the others as named stubs for 26 and 27.
4. Unit tests with `SimulatedClock` and a fake loader: cancellation, priority, no work after
   `close()`.

## Rules

INFO-1, TERR-3, OVL-7, BUDGET-3, BUDGET-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule INFO-1`: give passed and failed with reasons.

## Out of scope

Sunshine of the point (26), the overlay (27).
