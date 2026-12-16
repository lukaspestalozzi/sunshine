# Package 29: the debug box

Wave 5. Read `00-common.md` first; design D4.8; the rules below, in full, with their scenarios;
the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

The debug box shows its groups as CFG-4 says, from the engine's statistics.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/ui/chrome/DebugBox.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. Each group and line of CFG-4 with the website's decision on the lines, switched by the debug
   settings; the tile counts by source for the overlay and the horizon (step 225 reads the
   text); durations from `Stats`.
2. It never changes what the app computes or requests, and holds no timer of its own.

## Rules

CFG-4, BUDGET-3.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule CFG-4`: passed and failed with reasons.

## Out of scope

The statistics' collection (20, 26, 27): report a number you miss.
