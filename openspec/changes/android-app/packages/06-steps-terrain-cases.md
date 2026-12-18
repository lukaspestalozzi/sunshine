# Package 06: steps of terrain, horizon, sun and cases

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.3 and 6.17, 4.3, 4.6 items 5 and 7 in full, with every scenario that uses your steps
(`node tools/spec/list.mjs --platform android` prints each scenario with its step numbers:
filter it with a line of Node).

## Goal

Steps 20 to 24, 202 and 199 to 201 work: the elevation server serves the scenario's terrain as
real lossless WebP tiles, a stated horizon or sun overrides the app's through `Overrides`, and a
case scenario runs its case.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Terrain.kt`,
  `android/harness/src/main/kotlin/sunshine/harness/world/Terrain.kt`, `WebpWriter.kt`,
  `Pinned.kt`, `Horizons.kt`
- unit tests; `android/harness/src/main/assets/selftest/terrain.feature`

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. `WebpWriter`: a VP8L writer of our own (D5.4), no transforms, exact for any 512 × 512 ARGB
   tile; unit tests decode its output with `PlatformDecoder` (Robolectric) and compare every
   pixel; a uniform tile is encoded once per height.
3. Synthetic terrain (20, 21): heights as Terrarium at every zoom the app asks for, consistent
   between zooms as STEPS 4.3 says; tiles outside the stated terrain as 4.3 says. Pinned sets
   (22): the files of `spec/testdata/` as they are, a tile outside the set as `SETS.md` says.
4. Steps 23, 24, 202 through `AppGraph.overrides` (STEPS 4.6): the app computes with the stated
   horizon or sun; nothing else of the app is replaced.
5. Steps 199 to 201 run the case through `CaseRunner` (package 03) and fail with its sentence.

## Rules

TERR-1 to TERR-5, QA-4, QA-6.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
