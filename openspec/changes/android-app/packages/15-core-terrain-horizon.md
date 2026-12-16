# Package 15: terrain and horizon

Wave 3. Read `00-common.md` first; design D4.2, D6.1; `spec/cases/README.md`; `spec/notes.md`
(binds nothing, saves hours); the rules below, in full.

## Goal

Terrarium decoding, elevation lookup, the horizon and its bounds give the cases' values; a
horizon is computed within BUDGET-4 on the JVM.

## Files you own

- `android/core/src/main/kotlin/sunshine/core/Terrarium.kt`, `Terrain.kt`, `Horizon.kt` and
  their tests
- `android/harness/src/main/kotlin/sunshine/harness/cases/kinds/` the files of
  `terrarium-decode`, `elevation`, `horizon`, `height-bound`

## What to build

1. Heights from decoded ARGB exactly as TERR-1 says; choose `DemTile`'s storage so that a tile
   costs little memory (BUDGET-6) and nothing of TERR-1's precision is lost where a case needs
   it; report the choice.
2. Elevation at a position with TERR-1's interpolation, missing tiles and their fallback
   (TERR-2), altitude (TERR-3).
3. The horizon of TERR-4: directions, levels of detail by distance, the reach, earth curvature
   and refraction as the rule states them, the incomplete horizon (TERR-5), the height bound.
   The loader is asked for tiles through `TileLoader` and may answer "later": the calculation is
   restartable without repeating finished work.
4. Measure a horizon on the pinned set of `ref-25` and of the widest case; report milliseconds
   and tiles read.

## Rules

TERR-1 to TERR-5, BUDGET-4, QA-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs cases`: every case of your kinds passes; counts per kind and
  seconds.

## Out of scope

Anything with Android in it: `:core` compiles without it. The engine that calls you (20, 26,
27).
