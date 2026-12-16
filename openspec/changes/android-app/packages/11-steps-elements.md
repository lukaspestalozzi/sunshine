# Package 11: steps of the element and accessibility checks

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.10 and 6.15, 10 in full, with every scenario that uses your steps (`node
tools/spec/list.mjs --platform android` prints each scenario with its step numbers: filter it
with a line of Node).

## Goal

Steps 101, 103 to 120, 222, 225 and 185 to 190 work: what is shown, enabled, selected, focused,
which dialog is open, what was opened outside the app, and what a screen reader would be told.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Elements.kt`,
  `android/harness/src/main/kotlin/sunshine/harness/ui/Text.kt`, `A11y.kt`;
  `android/app/src/test/kotlin/sunshine/jvm/device/JvmOpened.kt`; `selftest/elements.feature`;
  unit tests

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. "Shown" and "fully visible" by the tree and the box on the screen, clipped by ancestors and
   covered by windows above; text with the tolerances of STEPS 3; lines and wrapping from the
   text layout result that the node's semantics give.
3. `JvmOpened`: the activities the app started, as Robolectric records them (a link, the app's
   settings page, the location settings); nothing is really opened.
4. Accessibility from the merged semantics as TalkBack reads them: name (content description or
   text), value (state description), role, custom actions, live region (190). Step 120 lists
   every clickable or focusable node on the screen.
5. Step 225 reads the debug box's text, never the app's counters.

## Rules

LOOK-5, LOOK-6, VIEW-1, CFG-4, STATE-1.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
