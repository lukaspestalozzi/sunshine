# Package 19: calculations of sunshine and of the overlay

Wave 4. Read `00-common.md` first; design D4.3, D6.1 ("Duration"), D6.5, D8 decision 11, risks
R3 and R4; SPEC LIGHT-1 to LIGHT-3, SKY-4, OVL-3, OVL-4, INFO-6, LOOK-3, BUDGET-4, BUDGET-5, in
full; `spec/cases/README.md`; the `NOTES.md` of your cases; the findings about LIGHT and OVL.

## Goal

`core/sunshine.ts` and `core/overlay.ts` are implemented as pure code; the cases of the kinds
`point-state`, `sun-periods`, `day-steps` and `overlay` pass; with them every case passes, in
the time of D6.1.

## Files you own

- `web/src/core/sunshine.ts`, `overlay.ts` (stubs of package 04) and their tests
- `web/tests/cases/kinds/point-state.ts`, `sun-periods.ts`, `day-steps.ts`, `overlay.ts`
- `web/tests/cases/weights.json` (measured)

## What to build

1. `pointState`, `sunPeriods`, `stepStates` (D4.3) from `sunPosition`, `upperEdge` and
   `horizonAt`; night before anything else (SKY-4).
2. `overlayGrid` on the world's lattice, `hatchAt`, and `computeOverlayStep`: every cell's
   state at its sample point for one instant, by a sweep over the terrain along the sun's
   direction rather than one ray per cell, within OVL-4's accuracy; at night no tile is read.
   It asks `terrain.ensure` for the tiles it needs before it reads them and for no other.
3. The case kinds. For `ref-65`, the point sunshine at each sample point comes from
   `computeHorizon` with the two grid azimuths around the sun (D6.1), in batches of rows.
4. Measurements in Node, reported: the overlay of one time at `Normal`, `Fast` and
   `Detailed` at the reference view with the tiles decoded (BUDGET-4), at night (≤ 20 ms), the
   tiles read (BUDGET-5: at most 70), the duration of every case and of the whole run.

## Rules

LIGHT-1 to LIGHT-3, SKY-4, OVL-3, OVL-4, INFO-6 (the states), BUDGET-4, BUDGET-5. QA-4.

## Checks (beside the common ones)

- `pnpm --dir web test:cases` passes as a whole; with 4 workers it takes at most 3 min here.
  If it does not, say what takes the time and what you tried (D6.1 names the next measures).
- `node tools/checks/report-check.mjs --platform web --report web/reports/cases.json --only cases`
  exits 0.

## Out of scope

Workers, kept days, drawing (20, 27).
