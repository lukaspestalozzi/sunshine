# Package 07: steps of location and stored data

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.4, 6.5 and 6.14, 4.5, 4.8 in full, with every scenario that uses your steps (`node
tools/spec/list.mjs --platform android` prints each scenario with its step numbers: filter it
with a line of Node).

## Goal

Steps 25 to 29, 31, 32, 203 to 206, 256; 33 to 38, 41 to 43, 257, 258; 177 to 180, 248, 260 work
on the JVM.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Location.kt`, `Storage.kt` (steps),
  `android/harness/src/main/kotlin/sunshine/harness/world/Storage.kt`,
  `android/harness/src/main/kotlin/sunshine/harness/app/FaultyStorage.kt`
- `android/app/src/test/kotlin/sunshine/jvm/device/JvmPositions.kt`, `JvmFiles.kt`;
  `selftest/location.feature`, `selftest/storage.feature`; unit tests

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. `JvmPositions`: Robolectric's `LocationManager` (providers, the switch, positions with
   accuracy and age, the last known position, headings) and a model of the permission dialog for
   Android 37: both precisions offered, the choices of step 29, a refusal remembered after the
   second refusal, "only this time". The dialog's model is a harness window with the platform's
   texts, shown when the app asks through `LocationSource.ask`. The notification dialog's JVM
   model for step 31 likewise.
3. Checks 32, 204 to 206 read the platform's side: the registered listeners and their requests
   in Robolectric, and the hook's count of positions taken.
4. Stored data are written in the app's own formats, before the launch or while it is closed
   (STEPS 4.5): settings through `SettingsFormat` (33), unreadable settings (34), the hint (35),
   saved answers and places through `Places`' schema (36, 258: 20 000 places must be written in
   seconds, in one transaction), kept tiles through `TileStore`'s layout of D9 gap 6 with their
   age on S (37), regions in each `{region-state}` (257). Use the app's classes to write them,
   on a graph that is then dropped.
5. `FaultyStorage`: low, full, sufficient (38, with `JvmJobs`' constraint left to package 08),
   removal failing (41), the armed ends of 61 and 219 as a mechanism that package 08 triggers,
   counting reads of kept tiles (248). Clearing data (42) and the cache (43) as the platform
   does: which folders go is the model.
6. Checks 177 to 180 and 260 read the device's storage itself (files, databases), not the app's
   memory; 260 as its row says.

## Rules

POS-1 to POS-5, ANDROID-2, KEEP-1 to KEEP-4, REG-1, REG-6, REG-7, FIND-5, STATE-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
