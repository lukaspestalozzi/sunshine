# Package 15: core-terrain-horizon

Wave 3. Read `00-common.md` first; then design D4.1, D10; `spec/notes.md` on the horizon; the
rules below, in full, with their scenarios.

## Goal

Sampling, altitude, the height bound and the horizon pass their cases and are fast.

## Files you own

- `ios/Sources/SunshineCore/Terrain.swift`, `Horizon.swift`
- `ios/Tests/SunshineCoreTests/{Terrain,Horizon}Tests.swift`

## What to build

1. TERR-1 to TERR-3: pixel centres, bilinear sampling across tile borders and the 180° meridian,
   the fall-back to coarser zooms for tiles not published, altitude at zoom 12, `altitudeTiles`,
   `heightBound`.
2. TERR-4, TERR-5: `traceHorizon` as D10 says, with lower and upper bounds where data is missing,
   cancellation checked per azimuth, `towards` for a partial trace; `horizonBounds`.
3. A benchmark test prints the time of one horizon on the pinned Alps set (not asserted here).

## Rules and cases

Rules: TERR-1 (9 scenarios), TERR-3 (3 scenarios), TERR-4 (7 scenarios), TERR-5 (5 scenarios).

Case kinds: `elevation` (22), `height-bound` (1), `horizon` (9). The cases are the folders of
`spec/cases/` whose `case.toml` has that `kind`.

## Checks on Linux (beside the common ones)

- `run.mjs cases`: your kinds pass.
- `run.mjs unit --module SunshineCore --filter Terrain` and `--filter Horizon`; state the
  benchmark's number (release build).

## What only macOS CI shows

The same cases and the timing on the simulator (gates of waves 3 and 4).

## Out of scope

The decoder (03). Sunshine and overlay (20).
