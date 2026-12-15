# Package 15: calculations of terrain and horizon

Wave 3 (needs only packages 01, 03, 04). Read `00-common.md` first; design D4.1 (types, `tileAt`),
D4.2, D6.1, D6.5, risk R4; SPEC TERR-1 to TERR-5, BUDGET-4, BUDGET-5, in full;
`spec/cases/README.md`; `spec/testdata/SETS.md`; the `NOTES.md` of your cases; the findings
about TERR and NETW-4.

## Goal

`core/terrain.ts` and `core/horizon.ts` are implemented as pure code; the cases of the kinds
`elevation`, `height-bound` and `horizon` pass; a horizon reads at most the tiles BUDGET-5
allows.

## Files you own

- `web/src/core/terrain.ts`, `horizon.ts` (stubs of package 04) and their tests
- `web/tests/cases/kinds/elevation.ts`, `height-bound.ts`, `horizon.ts`
- `web/tests/proof/wrong-decoder.test.ts`

## What to build

1. `TileTerrain` (D4.2): decoded tiles as `Float32Array` (exact for Terrarium values), the
   fallbacks of TERR-2, sampling across tile borders, a bound on decoded tiles in memory with
   the least recently used first out, `tilesRead`, `forgetFailures`. `core/earth.ts` is being
   written at the same time by package 14: you need only `tileAt` and `project`; if they are
   still stubs when you start, write the two as private helpers in `terrain.ts` and say so.
2. `altitude` (TERR-3) and `computeHorizon` (TERR-4, TERR-5) with `azimuthIndices` (D6.1: one
   azimuth is traced by the same function whether alone or among 1440), abortable between
   batches, yielding to its caller only at `terrain.ensure`. It asks for tiles in the order in
   which it needs them and for no tile it does not read.
3. The case kinds; the proof with a decoder that swaps two channels (D6.5).
4. Measurements in Node on the pinned sets, reported: the time of a horizon at Lauterbrunnen
   and at Interlaken with the tiles decoded (BUDGET-4: 300 ms on the reference laptop), the
   tiles read (BUDGET-5: at most 53, and at most 4 of zoom 12 for an altitude), and the tiles
   of a horizon on a plain (the default world of the scenarios).

## Rules

TERR-1 to TERR-5, BUDGET-4, BUDGET-5. QA-4.

## Checks (beside the common ones)

- `pnpm --dir web test:cases --kind elevation`, `--kind height-bound`, `--kind horizon` pass.
- A unit test fails when a horizon at the two reference places reads more than 53 tiles.

## Out of scope

Workers and the app's use of horizons (20, 26). The overlay (19).
