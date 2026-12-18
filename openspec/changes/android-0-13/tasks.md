# Tasks: Android follows spec draft 0.13

Spec commit `6ed9514` (draft 0.13, STEPS 1.4). Each task ends with its verification.

## 1. The map screen

- [x] 1.1 The attribution button always shown, named `Map information`; a tap toggles the card; a card it opened stays until the next tap and stands in the hint's place (E1). Verify: `MapChromeTest`, `ShellTest`.
- [x] 1.2 Giving way with a raised card (E2). Verify: `LayoutTest`.
- [x] 1.3 The legend in the attribution card; the status card only with a notice (E3). Verify: `OverlayChromeTest`.
- [x] 1.4 The sun line two ninths of the shorter side (E4). Verify: `SunLineTest`, `PointUiTest`.

## 2. Search

- [x] 2.1 The rules of FIND-8 in `core` (E5). Verify: `RecentTest`.
- [x] 2.2 Recording, storage, clearing and the list with its test ids (E5). Verify: `SearchPageTest`, `TestIdsTest`, `TestIdPlacementTest`.

## 3. Harness

- [x] 3.1 Step 264 and the stored format of the table `recent` (E6). Verify: the self-test of the stage `elements`.

## 4. Documents and checks

- [x] 4.1 `android/README.md` and `docs/implementation-overview.md`. Verify: read.
- [x] 4.2 `style`, `unit`, `apks`, `lint`, `node --test android/scripts/`, and the JVM scenarios of the changed requirements. Verify: each passes; the emulator's run is CI's.
