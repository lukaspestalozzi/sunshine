# Package 20: workers, statistics, altitude, works

Wave 4. Read `00-common.md` first; design D4.8, D4.9 (`createAltitudeSignal`), D5.1 (the busy
rule for workers), D5.3 (items 6 and 11), D6.3; SPEC SITE-3, INFO-1, TERR-3, VIEW-8, NETW-3,
NETW-8, BUDGET-3 to BUDGET-5, CFG-4 (which timings and counts exist), in full.

## Goal

Calculations run in a pool of module workers that get their tiles from the elevation store;
the altitude of the crosshair follows the camera; the works of 6.16 that need no sunshine run
through the same path.

## Files you own

- `web/src/worker.ts`, `web/src/engine/compute-api.ts`, `compute-worker.ts`,
  `compute-client.ts`, `stats.ts`, `works.ts`, `point-altitude.ts` (stubs of package 04) and
  their tests

## What to build

1. The protocol of D4.8. The worker holds one `TileTerrain` whose `RawTileSource` posts
   `need` and waits for `tiles`; it decodes with the wasm module it got at `init`; it never
   fetches, reads no clock and sets no timer. `cancel` aborts a job at its next batch.
2. The client: a pool of `clamp(floor(cores / 2), 1, 3)` workers, started lazily; jobs by
   priority; tiles from `ctx.elevation.get`, bytes transferred; the busy token as D5.1 says;
   `renew`; a worker that fails is replaced and its job fails.
3. `EngineStats` (D4.8): the computations, frames and positions that the hook reads, and the
   lines of CFG-4 by their labels as the rule writes them.
4. `createAltitudeSignal`: the altitude at the crosshair, following the camera every frame
   while its tiles are in memory, pending and unknown as INFO-1 and STATE-1 say.
5. `works.ts`: the works `sun`, `altitude` and `horizon` as 3.3 defines them, with what must
   be in memory brought there first and the work alone measured by `clock.stopwatch`; the
   other works are passed to `works-periods.ts` and `works-overlay.ts`.

## Rules

SITE-3, INFO-1, TERR-3, NETW-3, BUDGET-3, BUDGET-4 (sun ≤ 5 ms, altitude < 0.1 ms, the offline
horizon ratio), BUDGET-5 (altitude ≤ 4 tiles).

## Checks (beside the common ones)

- Unit tests with the fake platform's in-thread workers: the protocol, cancellation, a tile
  shared by two jobs requested once, the busy token released while a job waits for tiles.
- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: INFO-1, BUDGET-4 and BUDGET-5 (`pnpm --dir web test:timing`).

## Out of scope

Horizon, periods and overlay as the app uses them (26, 27).
