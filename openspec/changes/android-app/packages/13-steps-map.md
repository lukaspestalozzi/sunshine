# Package 13: steps of the map, overlay, strip, position and timing

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.12 and 6.16, 4.6 item 9 in full, with every scenario that uses your steps (`node
tools/spec/list.mjs --platform android` prints each scenario with its step numbers: filter it
with a line of Node).

## Goal

Steps 141 to 162, 235 to 242, 247, 261 and 194 to 198 work, and the suite `timing` runs the
timing scenarios.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Map.kt`, `Timing.kt` (steps),
  `android/harness/src/main/kotlin/sunshine/harness/ui/MapRead.kt`, `Timing.kt`; additions to
  `HarnessHook.kt` through a new file `Frames.kt`; `selftest/map.feature`,
  `selftest/timing.feature`; unit tests
- `android/app/src/test/kotlin/sunshine/jvm/suites/Timing.kt` (its body)

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. The camera (141 to 143, 247) from `AppGraph`; the overlay's pixels (144 to 146, 239) from the
   shot, classed by the colours of LOOK-1 blended at the stored opacity over the tiles below
   (the harness knows the served tiles' colours); the sun line, strip, needle, dot and circle
   from the shot and the boxes; states (159, 160, 237, 261) from the readable states and, where
   the row says "drawn", from pixels.
3. Frames (238 to 240): the hook's frame records for cameras and tiles, and a shot after every
   frame of T for the pixels, only in scenarios that use these steps (D6.2).
4. Computations (241, 242) from the hook's records; 161 from the window's flag; 162 from the
   activity's state.
5. Timing (194 to 198): the timed view, each `{work}` of STEPS 6.16 started through the app's
   `Works` and measured by the app's own stopwatch, 2 uncounted then 5 measured runs, the
   median; tile counts (198) from the request log and the store's read log.

## Rules

VIEW-6 to VIEW-9, OVL-1 to OVL-9, INFO-5 to INFO-10, POS-4, BUDGET-1 to BUDGET-6.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
