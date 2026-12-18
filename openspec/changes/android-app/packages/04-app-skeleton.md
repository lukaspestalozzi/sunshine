# Package 04: app skeleton

Wave 2, beside 02 and 03. Read `00-common.md` first; design D3, D4 (all), D5.1, D8; STEPS 10
(test ids, readable states); VIEW-1, VIEW-10, VIEW-11, LOOK-6.

## Goal

Every interface of D4 exists as a compiling stub, `AppGraph` builds every service in its order,
and the shell shows one inert component per element with its test id, so that the packages of
waves 3 to 5 replace bodies in disjoint files and never meet in one.

## Files you own

- `android/core/src/main/kotlin/sunshine/core/*.kt` (every file of D3's core row, signatures of
  D4.1 to D4.4, bodies `TODO()`; `Types.kt` exists)
- `android/applib/src/main/kotlin/sunshine/app/AppGraph.kt`, `data/**`, `engine/**`, `state/**`,
  `ui/**`, `work/**` (every file of D3, stubs), `data/SettingsFormat.kt` in full
- `android/applib/src/test/**` for what you write in full

## What to build

1. The signatures of D4, exactly. Where D4 says "the briefs name the members", read the briefs
   of packages 17 to 31 and write each class with the members they name; a member two briefs
   name differently: take the brief of the owner and report it.
2. `AppGraph`: every service of D4.5, built in dependency order from `Platform`, passed by
   constructor; `onForeground`, `onBackground`, `close`. A unit test builds it twice in one JVM
   and shows that the second shares nothing with the first (D3's first rule).
3. `SettingsFormat` in full (keys, value texts, `toEntries`, `fromEntries`, defaults of CFG-1),
   with unit tests: every setting round-trips; a damaged value falls back alone (STATE-4).
4. The shell: `MainActivity`, `App.kt` with the map screen and every page and dialog of VIEW-1
   reachable through `Router` (inert: a tap on a control that opens a page opens it; nothing
   else works), each element of STEPS 10.2 that Android has as its own composable in the file D3
   names, with its test id and an accessible name, drawn plainly. `testTagsAsResourceId = true`
   at the root.
5. A unit test (Robolectric) that launches the shell and finds every Android test id that is on
   the map screen at the start, and opens each page.

## Rules

VIEW-1, VIEW-2, LOOK-6, STATE-4 (the format), CFG-1 (the defaults); the structure rules of D3.

## Checks (beside the common ones)

- Every test id of the vocabulary for Android is in exactly one composable: give the count and
  the script or test that shows it.
- The APK builds and the shell launches in a Robolectric test.
- List every member you had to invent because no brief named it.

## Out of scope

Any behaviour. Colours, type and primitives (18). The seam (01).
