# Package 10: steps of taps, typing and controls

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.9 in full, with every scenario that uses your steps (`node tools/spec/list.mjs
--platform android` prints each scenario with its step numbers: filter it with a line of Node).

## Goal

Steps 80 to 99 and 221 work: typing, the keyboard's actions, back, sliders, switches, choices,
the date and clock dialogs, scrolling.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Controls.kt`,
  `android/harness/src/main/kotlin/sunshine/harness/ui/Controls.kt`, `Notes.kt`;
  `selftest/controls.feature`; unit tests

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. Typing through the focused field's input connection, a character a step of T where the row
   says "types"; the IME action; the on-screen keyboard's presence as the window insets report
   it (JVM: the model of `JvmWindow`).
3. Back (ANDROID-3) through the activity's `OnBackPressedDispatcher` as the platform's gesture
   does; with the keyboard shown, the first back hides it (D8 4): say what the scenarios of
   VIEW-2 need.
4. Material 3's date picker and time picker operated as a user does (spike S4 did the date
   picker): choose a day, change month and year, the dial and the keyboard form of the clock;
   the app's choice dialogs; sliders by drag to a value; switches by tap.
5. Notes (`{label}` of steps 221, 222, 226) kept in the world.

## Rules

VIEW-2, INFO-4, CFG-1, FIND-2, ANDROID-3.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
