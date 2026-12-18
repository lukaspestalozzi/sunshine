# Package 09: steps of the map gestures and the time tape

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.7 and 6.8 in full, with every scenario that uses your steps (`node tools/spec/list.mjs
--platform android` prints each scenario with its step numbers: filter it with a line of Node).

## Goal

Steps 62 to 72 and 74 to 78 work: drags, flings, pinches, double taps, long presses and the
tape's drags reach the app as touches on the screen, timed on the toolkit's clock.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Gestures.kt`,
  `android/harness/src/main/kotlin/sunshine/harness/ui/Gestures.kt`;
  `selftest/gestures.feature`; unit tests

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. Touch sequences injected at the root (D6.2), with the timing of each gesture as its row says:
   the events' times are T's, T and S move in lockstep, so a fling's velocity and a double tap's
   gap are what the row states. Two pointers for a pinch. Positions from the harness's own
   Mercator and the camera read through `AppGraph`.
3. The tape (74 to 78): drags by time, a fling, a tap on a label, as section 6.8 says.
4. The stub answers gestures by recording them (`StubApp`): the self-tests check start, path,
   duration and pointer count of what arrived.

## Rules

VIEW-6, VIEW-8, INFO-5, INFO-11.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
