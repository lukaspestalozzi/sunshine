---
title: "The crosshair shows the slope"
ticket: 1
status: built
interactive: true
review: medium
baseline_revision: "53cfeda28a3bee332271c73e4a26c948070e02b6"
---

# Result: The crosshair shows the slope

The label at the crosshair says `1708 m · 24° E`: the altitude, and how steep the ground is and where it falls. The details begin with `Slope` and `Sun on slope`, the angle between the sun's rays and the ground. Version 0.16.0.

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. Paths of code are below `app/src/`. "Chromium" was run locally on 1 January 2027 after the last edit (`pnpm --dir app browser --project=chromium`), and so were the unit tests (`pnpm --dir app unit`): 781 tests and the 30 that measure time in Chromium, 692 unit tests, none failed. The other engines and the phones ran on GitHub with the pull request: in [run 53108736571](https://github.com/lukaspestalozzi/sunshine/actions/runs/53108736571) Firefox passed, and so did the phones with Android 10, 13, 15 and 17 (on Android 15 the group "sun, map and settings" was still running when this file was written). In WebKit one older test of the location read a text too early, is corrected and passes in Chromium. iPhone: NOT VERIFIED. The round at the end of pull request 70 shows all of them again.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E08-REQ-01, OKR-4 | `core/slope.ts:30`, `:41` | U`slope.test.ts` "a plane … has its own steepness and direction" (eight directions, north and south); B`slope.spec.ts` "the slope beside the altitude, and the sun on it" | Passed: within 0.1°; `Slope 36° SE` above Lauterbrunnen |
| E08-REQ-02 | `core/slope.ts:16` | U`slope.test.ts` "the slope at a real place" (five places, calculated on their own in Python) | Passed. At 46.446° N, 7.37° E a second Python formula on the live tile gives 23.9° towards 77°, the app shows `24° E` |
| E08-REQ-03 | `core/slope.ts:30`, `app/contract/kinds.ts:204` | B`cases.spec.ts` with `ref-84` (Lauterbrunnen) and `ref-85` (Davos) | Passed. 95.7 % and 95.0 % of 16,384 points each agree with swisstopo |
| E08-REQ-04 | `core/slope.ts:41` | U`slope.test.ts` "whole degrees with a direction, and none on level ground"; B`altitude.spec.ts` "a tile that is not published is the open sea, and level"; A`HeightTest` and I`PageTests` read `Slope 0°` on the sea | Passed in unit tests, the three engines and on Android; iPhone NOT VERIFIED |
| E08-REQ-05 | `state/altitude.ts:42` | U`altitude.test.ts` "the slope belongs to the location in the same moment"; B`altitude.spec.ts` "the height and the slope change in the same frame as the coordinates" | Passed |
| E08-REQ-06, INV-4 | `core/slope.ts:23`, `state/altitude.ts:33` | U`slope.test.ts` "the tiles …" (1, 2 and 4, and across the 180° meridian); B`slope.spec.ts` "beside the edge of a tile …" | Passed: exactly the two tiles there are asked for |
| E08-REQ-07, INV-1 | `state/elevation.ts:135` | U`altitude.test.ts` "a slope needs the tile beside it, too, and the altitude does not wait for that"; B`slope.spec.ts` "beside the edge of a tile …", "without heights …"; A`HeightTest` "aScreenReaderHearsThatHeightAndSlopeAreUnknown" | Passed in unit tests, the three engines and on Android |
| E08-REQ-08, OKR-1 | `core/slope.ts:47` | U`slope.test.ts` LIGHT-4 (known suns and slopes) | Passed within 0.1° |
| E08-REQ-09 | `state/slope.ts:7` | U`slope.test.ts` "none without sun, and nothing is said before it is known"; B`slope.spec.ts` "the slope beside the altitude, and the sun on it" (20:00) | Passed: `none` |
| E08-REQ-10 | `state/slope.ts:7` | The same unit test; B`slope.spec.ts` "without heights …" and the test of a horizon on its way | Passed: `…`, `unknown`, and `none` at night without heights |
| E08-REQ-11 | `core/slope.ts:47` | U`slope.test.ts` "never below 0°" | Passed |
| E08-REQ-12 | `state/slope.ts:7` | B`slope.spec.ts` "the slope beside the altitude, and the sun on it": 34° at noon, 42° at 10:00, `none` at 20:00 | Passed; both angles agree with a separate Python formula (33.7°, 41.7°) |
| E08-REQ-13 | `ui/CrosshairLabel.tsx:10`, `ui/Details.tsx:29` | B`slope.spec.ts`, `information.spec.ts` "the label at the crosshair and the card look as DESIGN.md says"; pictures of five windows looked at | Passed |
| E08-REQ-14, INV-3, INV-6 | `ui/label.ts:53`, `ui/CrosshairLabel.tsx:10` | U`label.test.ts`; B`information.spec.ts` (every window and text size, up to 312 %), `slope.spec.ts` "the panel stays where it is, whatever the slope", `overlay`, `debug`, `details`, `pages.spec.ts`; A`HeightTest`, `MapTest`; I`MapUITests` "testTheLargestTextCanBeReadInFull" | Passed in unit tests, the three engines and on Android; iPhone NOT VERIFIED |
| INV-2 | `spec/cases/`, `spec/testdata/` | B`cases.spec.ts`: 98 cases; `git diff` shows no change in a case or tile of before | Passed in the three engines and on the phones with Android 10, 15 and 17; iPhone NOT VERIFIED |
| INV-7 | One page for all three apps | CI builds and the tests of the phones | Website and Android app built and tested; iPhone NOT VERIFIED |
| INV-8 | SPEC.md draft 0.27: TERR-6, LIGHT-4, INFO-9, INFO-12 | Both reviewers compared the code with these rules | No difference found |

## Review

Level medium: two fresh reviewers (Opus), one for the calculation, state and contracts, one for the page, its layout and the tests of the phones. Each compared its part with the story and the spec after a first pass without them. All assigned files were covered.

- **Calculation:** no fault. The reviewer calculated both cases, the five places and both angles again in Python.
- **Layout with large text:** four faults, all confirmed and fixed. The label could take a third line, which the card then covered; beside a notice its text ran out of its box; the panel jumped when the text of the slope changed; a navigation bar at the right was subtracted twice. The place of the label now comes from one function with tests of its own (`ui/label.ts`), with room for the longest text.
- **Tests:** two expectations were out of date (`pages.spec.ts` at 840 × 480, the hint in the new low window). Android now hears `Slope unknown`, and the iPhone's test with the largest text measures the slope, too.
- **GitHub's review of the pull request** found two more, both confirmed and fixed: within a pixel of the map's northern and southern limit (about 3 m) the slope was known where it has to be unknown, and a pattern in the iPhone's test with the largest text was escaped wrongly.
- **Rejected:** none.
- **Left alone, older than this story:** on a phone on its side with a status bar and large text (such as 640 × 360 at 130 %), the label covers a part of the search pill.

## Rulings

- The agreement with swisstopo is held by two new cases, `ref-84` and `ref-85`, and one more pinned tile (12/2160/1444). The 96 cases and the tiles of before are unchanged.
- `Sun on slope` says `none` in shade and at night also where the slope is unknown: no sun reaches the ground, whatever its slope.
- While altitude and slope are both loading or unknown, the eye sees one `…` or `unknown`. A screen reader hears both.
- In four columns the time zone shares the last row, so that the details of wide windows and of a phone on its side are no higher than before.
