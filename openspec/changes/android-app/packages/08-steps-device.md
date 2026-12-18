# Package 08: steps of the device, window and lifecycle

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.1 and 6.6, 4.6, 4.8 in full, with every scenario that uses your steps (`node
tools/spec/list.mjs --platform android` prints each scenario with its step numbers: filter it
with a line of Node).

## Goal

Step 2 and steps 44 to 46, 48, 49, 55 to 59, 61, 209, 210, 254 work on the JVM: the window,
rotation, text size, settings, language, time zone, background and foreground, the screen, the
ends of the process, an update.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Device.kt`;
  `android/app/src/test/kotlin/sunshine/jvm/device/JvmWindow.kt`, `JvmJobs.kt`; additions to
  `JvmAppProcess.kt` only through new files `JvmLifecycle.kt`
- `selftest/device.feature`; unit tests

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. `JvmWindow`: size in dp and density through Robolectric's qualifiers (before the launch and
   as a change of configuration later, VIEW-4), rotation with the insets turning, the system
   bars' insets of the default profile dispatched to the root (status bar 24 dp, navigation bar
   48 dp by three buttons unless the profile says gestures: write the numbers down as the
   model), font scale, dark mode, reduced motion ("remove animations"), the screen reader, the
   language and its formats.
3. Step 2 (time zone): `TimeZone.setDefault` and the platform's broadcast; it takes effect in
   the app at the return (CLOCK-1).
4. Lifecycle through `AppProcess`: 55, 56, 57 with the platform's callback order; 58 (process
   ends: saved state kept, work goes on through WorkManager's test driver), 59, 254 (saved state
   dropped, work cancelled as a force stop does), 61 (arming `FaultyStorage`, then the end
   during the write), 209 (the graph rebuilt on kept data with a higher version code).
5. `JvmJobs`: `TestDriver` for the constraints "network" and "storage not low" and the model of
   the job scheduler resuming work after a process end (step 38's low-storage condition with
   package 07's storage).
6. Steps 60, 211 to 213, 219, 252, 253 are emulator steps: register them here as `EmulatorOnly`
   so that the registry is complete; package 32 replaces them.

## Rules

VIEW-4, VIEW-5, CLOCK-1, STATE-3, STATE-4, ANDROID-1, ANDROID-3, KEEP-2, LOOK-5.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
