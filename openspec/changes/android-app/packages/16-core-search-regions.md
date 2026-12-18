# Package 16: search and regions, the pure parts

Wave 3. Read `00-common.md` first; design D4.4, D9 gap 5, D6.1; `spec/cases/README.md`;
`spec/notes.md` (binds nothing, saves hours); the rules below, in full.

## Goal

Coordinate input, result ranking and merging, the search request's parameters, and a region's
tile lists and estimate are pure functions with their cases and unit tests.

## Files you own

- `android/core/src/main/kotlin/sunshine/core/CoordsParse.kt`, `Search.kt`, `Regions.kt` and
  their tests
- `android/harness/src/main/kotlin/sunshine/harness/cases/kinds/` the file of
  `coordinate-search`

## What to build

1. FIND-6: every coordinate form, with the cases. FIND-4 and FIND-5: order, distance, merging
   within 300 m (the website's decision), folding of titles for matching, 20 000 places within
   BUDGET-4's 50 ms (measure).
2. NETW-7: the request's parameters and the rounding of the crosshair, as text.
3. REG-3, REG-4: the map tiles of a visible area for the zooms the rule names, the elevation
   tiles by D9 gap 5 (`regionElevationTiles`), the estimate in bytes and its text. Check the
   reading against every scenario of REG-3 and REG-4 that states a count or a size, by hand
   calculation in a unit test; if the scenarios need another margin, they decide: change the
   list, and report.

## Rules

FIND-4 to FIND-6, NETW-7, REG-3, REG-4, BUDGET-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs cases`: the cases of `coordinate-search` pass.
- The table of tile counts for the scenarios' regions, in your delivery.

## Out of scope

Anything with Android in it: `:core` compiles without it. The engine that calls you (20, 26,
27).
