# Package 24: place search

Wave 4. Read `00-common.md` first; design D4.6, D4.9; the rules below, in full, with their
scenarios; the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

The `Search` page finds places through Photon and from saved places, accepts coordinates, and
moves the map to a chosen result.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/data/Places.kt`
- `android/applib/src/main/kotlin/sunshine/app/state/SearchState.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/pages/Search.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. `Places` as D4.6 (the database, the folded titles in memory, BUDGET-4).
2. `SearchState`: typing with the 300 ms pause on `Clock`, one request at a time through the
   scheduler, saved answers by their age (FIND-5), the notice line (FIND-3), coordinates
   (FIND-6), results ordered and merged by package 16's functions, offline behaviour.
3. The page: the field with focus and keyboard at opening, results with their texts, choosing
   (FIND-7), back (D8 4).

## Rules

FIND-1 to FIND-7, NETW-7, PRIVACY-2, BUDGET-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --capability place-search` in the background: passed
  and failed with reasons.

## Out of scope

The search pill on the map (25).
