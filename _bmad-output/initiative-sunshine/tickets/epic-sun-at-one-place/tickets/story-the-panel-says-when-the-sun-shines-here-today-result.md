---
title: "The panel says when the sun shines here today"
ticket: 1
status: built
interactive: true
review: medium
baseline_revision: "07446e0d1036da3c240a8743b4bdf8bd6cf8eb6f"
---

# Result: The panel says when the sun shines here today

The map has its panel. It says whether the sun shines at the crosshair, until when, and in which periods on the selected day, and it ends at the top in the ridge that the sun passes. Story 2 was built with it, and both are in version 0.9.0. There is no 0.8.0 (Q, 27 December 2026).

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. Paths of code are below `app/src/`, unless they start otherwise. "Engines" are Chromium, WebKit and Firefox (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`).

Published on 28 December 2026 at 03:49 UTC by [run 52216379949](https://github.com/lukaspestalozzi/sunshine/actions/runs/52216379949) (commit `25e02bb`). In that run: 226 unit tests, 429 tests in each of the three engines, and 75 tests on each of the three Android phones, of which each phone skipped one that needs another Android (each of the two ran on at least one phone). The files behind both links are byte for byte those that the run tested.

The iPhone app followed in the same run at 04:14 UTC: 52 tests inside the app, 23 of its operation on an iPhone (one skipped, which needs the wide window of an iPad) and 3 on an iPad. I have looked at the pictures of both.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| INV-2, E03-REQ-03, E03-REQ-04 | `core/horizon.ts:102`, `core/sunshine.ts:24`, `:41`, `core/sun.ts:14` | The 79 approved cases that have code, 50 of them of this epic, each within its tolerance and without a tile outside its sets: B`cases.spec.ts`, A`HeightTest` "theApprovedCases", I`PageTests` "testTheApprovedCases" | PASS: all 79 in the engines on Android and the iPhone |
| E03-REQ-04 | `core/horizon.ts:44`, `:102` | U`horizon.test.ts` "the plausibility horizons of SETS.md" (five places), "every direction in which the sun can stand", "places at the edges of the map" | PASS: unit |
| E03-REQ-01 | `core/sunshine.ts:69`, `ui/Panel.tsx:156` | U`sunshine.test.ts` the headlines on both sides of each boundary; B`sun.spec.ts` "Interlaken on 21 December 2025, from one end of the day to the other", "on a day with a clock change, times say their offset where it differs" | PASS: unit, engines |
| E03-REQ-02 | `core/sunshine.ts:36`, `ui/Panel.tsx:179` | U`sunshine.test.ts`; B`sun.spec.ts` "a place without sun", "Interlaken on 21 December 2025 …" | PASS: unit, engines |
| E03-REQ-05 | `work/horizon-tiles.ts:91` | U`horizon.test.ts` "tiles that are not published"; B`sun.spec.ts` "where the finest tiles are not published, the coarser ones count" | PASS: unit, engines |
| E03-REQ-06 | `state/time.ts:20`, `:29` | B`sun.spec.ts` "the current minute at a launch and after `Now` …", "a page that is left open overnight knows what day it is" | PASS: engines |
| E03-REQ-07 | `state/sun.ts:51`, `MainActivity.kt:68`, `PageScreen.swift:112` | B`sun.spec.ts` "another time zone of the phone gives the same moment another clock"; A`SunTest` "anotherTimeZoneShowsTheSameInstant"; I`PageTests` the same | PASS: engines, Android, iPhone |
| E03-REQ-08, E03-REQ-09 | `core/picture.ts:15`, `:29`, `ui/picture.ts:29`, `ui/Panel.tsx:229` | B`sun.spec.ts` "ridge and path cross where the periods begin and end" (Interlaken and Lauterbrunnen in December and June), "on a summit whose horizon lies below 0° …", "over the open sea …" | PASS: engines |
| E03-REQ-10 | `core/time.ts:94`, `ui/Panel.tsx:229` | U`time.test.ts` 23 and 25 hours; U`sun.test.ts` the shown span without a sunset; B`sun.spec.ts` "the hours of the day stand below the path" | PASS: unit, engines |
| E03-REQ-11, E03-REQ-12 | `ui/Panel.tsx:290`, `ui/SunLine.tsx:23` | B`sun.spec.ts` "Interlaken …", "while a new place is computed …", "a tile is missing" (disc and line of each state) | PASS: engines; pictures of all phones looked at |
| E03-REQ-13, INV-3 | `ui/SunLine.tsx:23`, `state/sun.ts:51` | B`sun.spec.ts` "while the map moves, the sun and its line go along in every frame", "the answer of a place that was left never shows"; B`time.spec.ts` "above the picture the map answers, and on it the picture" | PASS: engines |
| E03-REQ-14, E03-REQ-37, VIEW-11 | `ui/boxes.ts`, `ui/app.css` | B`details.spec.ts` "the panel with its details at …" (12 windows, each with up to five sizes of text from 100 % to 312 %), "the panel beside the open settings at …"; A and I pictures with the largest text | PASS: engines; pictures of all phones looked at |
| E03-REQ-15 | `state/sun.ts:51`, `ui/Panel.tsx:156` | B`sun.spec.ts` "while a new place is computed, `Sun …`, the faded ridge of the last place and a dotted path" | PASS: engines |
| E03-REQ-16, TERR-5 | `core/horizon.ts:225`, `:234`, `core/sunshine.ts:41`, `ui/picture.ts:170` | U`horizon.test.ts` "tiles that are missing"; U`sunshine.test.ts` "a missing height counts only where it can hide or free the sun"; B`sun.spec.ts` "a tile is missing" in four places; A`SunTest` "inFlightModeAMissingTileMakesTheTimesUnknownUntilTheNetworkIsBack" | PASS: unit, engines, Android |
| E03-REQ-17 | `state/requests.ts:102`, `state/horizon.ts:25` | The same browser and phone tests; U`requests.test.ts` "when the network returns, the requests on their way start again" | PASS: unit, engines, Android |
| E03-REQ-38 | `core/sunshine.ts:69`, `ui/Panel.tsx:290` | B`sun.spec.ts` "at night nothing has to be computed first, and nothing can be missing"; B`details.spec.ts` "at night, too, the ridge stays where it is …" | PASS: engines |
| E03-REQ-18, INV-4, NETW-3, NETW-4 | `state/horizon.ts:25`, `state/requests.ts:64` | B`sun.spec.ts` "the horizon asks for nothing while the map moves …", "places close together share their tiles", "while the server wants a pause …"; U`requests.test.ts` | PASS: unit, engines |
| E03-REQ-19 | `work/horizon-worker.ts`, `state/requests.ts:11` | B`sun.spec.ts` "a place whose tiles are here has its answer at once"; A`SunTest` "howLongTheHorizonTakes" | PASS: engines. Simulated phones: 0.2 to 0.4 s with the tiles in memory, 2.3 to 4.7 s from the storage. NOT VERIFIED on Q's phone, whose debug box decides |
| E03-REQ-20 | `core/horizon.ts:102` | U`horizon.test.ts`: Interlaken 43 tiles, Lauterbrunnen at most 53 | PASS: unit |
| E03-REQ-21, E03-REQ-22 | `ui/DebugBox.tsx:33`, `:47` | B`sun.spec.ts` "the debug box says how long the horizon took and where its tiles came from"; A`SettingsTest` "aScreenReaderFindsItsWay" | PASS: engines, Android |
| E03-REQ-23 | `work/horizon-worker.ts`, `ui/pause.ts` | B`debug.spec.ts` "no pause of more than 100 ms while a horizon is computed and the map moves" | PASS: engines. NOT VERIFIED on Q's phone |
| E03-REQ-33, INV-7 | `state/kept.ts`, `state/time.ts` | A`SunTest` "aReturnShowsTheSelectedTimeWithoutThePicker"; I`PageTests` the same | PASS: Android, iPhone |
| LOOK-4 | `ui/picture.ts:110` | B`sun.spec.ts` "another ridge takes its shape within 300 ms, and at once with reduced motion" | PASS: engines |
| INV-6 | `ui/Panel.tsx:203` | B`sun.spec.ts` "a screen reader reads the answer first, and hears a new one once, at rest"; B`details.spec.ts` "the controls of the panel are large, named, and seen while focused"; A`SunTest` "aScreenReaderReadsTheAnswerFirstAndMovesTheSunByOneStep" | PASS: engines, Android |
| The stories before work as before | | All tests of E01 and E02 | PASS: unit, engines, Android |

## Rulings

- Ruling: when the network returns, the last answer stays until the new one is there (E03-REQ-17) - `Sun …` in between would take away what is still right - an answer with a hatched band stays a moment longer than it has to.
- Ruling: the sun periods of one place run on the main thread - they take 1 to 3 ms, and the panel follows the selected day in the same frame - AD-8 of the architecture says so now; the overlay (E04) computes in workers as planned.
- Ruling: the worker for the horizon keeps 128 decoded tiles (128 MiB), and the page 48 MiB of tiles as they came - one horizon needs 43 tiles at Interlaken, 97 in Bern and 118 in the Jura, and a neighbouring place shares most of them - the page needs up to 180 MiB of memory.
- Ruling: the decoder of the tiles may take 32 MiB, in place of the 2 GiB that it declares (AD-6) - a 32-bit web view reserves all that is declared, at most 1 GiB for each worker - a tile that needs more would count as missing; every pinned tile fits.
- Ruling: a tile that failed counts as missing for the height and the horizon alike, until the map rests elsewhere or the network returns (NETW-8) - each of them used to ask by itself - none known.
- Ruling: at the northern and southern limit of the map (LOC-1), the horizon stays open in the directions beyond it - nobody knows the heights there - `Sun times unknown` within 150 km of the limit.
- Ruling: where the whole day is shown because the sun doesn't set or rise, the night in it has no ridge and no hatching - the horizon is searched only where the sun can stand - none known.
- Ruling: the UTC offset stands beside times only on the day in which the clocks change - INFO-7 asks for it where times are ambiguous - none known.
- Ruling: the debug box gives way before the panel, then the hint, then the sun's line gets shorter - VIEW-11 gives the order for the older parts only - on a small phone with large text little of the box is left.
- Ruling: at 235 % text and more on a phone on its side, and at 310 % on the smallest iPhone, the coordinates still cover the crosshair - LOOK-5 forbids to limit the text - known since E02.
- Ruling: the test of the pauses counts the quietest of four rounds - what the app does costs its time in every round, while the computers of GitHub stand still now and then - a pause that comes only now and then would be found by Q's phone, not by the test.

## Findings

- Tiles of one horizon with the real tiles of the pinned area: Interlaken 43, Lauterbrunnen at most 53, Muri BE 67, Thun 54, Luzern 58, Bern 97, Zürich 73, Chasseral 118, Jungfraujoch 46, Zermatt 20, Lenk 22. On flat ground it is 120 at 46.7° N, 251 at 60° and thousands at 85°, because TERR-4 fixes the zoom by the distance alone.
- Times on the cloud server: a horizon 125 to 212 ms with its tiles in memory, the sun periods 1 to 3 ms. Longest time between two frames 51 ms, and 60 to 115 ms with the page slowed down four times.
- NOT VERIFIED on a real phone: the simulated phones stand still about twice as long as with 0.7.0 when the page draws for the first time. They draw without a graphics chip, and the page now needs 15 kinds of shaders in place of 10. Without the shadow behind the ridge it would be 13, and the gain is within the noise of the measurement.

## Review

Level: medium. Three fresh reviewers (calculation, page, shells with their tests) read both stories as one after the first commits. Verdict: no wrong sun time and no wrong horizon. They checked the horizon against a plain search over all directions (largest difference 0.012°), every clock change from 2023 to 2028 in 418 time zones, and high latitudes.

All findings were confirmed and repaired (`916ae43`, `a57a106`):

1. After a coarser tile had failed in place of one that is not published, the horizon stayed unknown even when the tile came later.
2. The yellow path was missing for the whole day when only a later part of the day was unknown.
3. In a day that is shown whole, the night was hatched as if heights were missing.
4. The UTC offset stood on the day after a clock change at midnight.
5. A page left open overnight took yesterday for today.
6. Kept tiles were counted by number and could take far more memory in the Alps than in the plains. They are now counted by size.
7. At 640 × 320 the row with the date covered the details.
8. The page took keys with Ctrl, Alt or Cmd for its own, and Ctrl-click on a Mac for a tap.
9. A screen reader could still find the announced headline of the last place.
10. Comments and tests that said something else than the code.

Rejected findings: none. Not checked by the reviewers: pictures of the pickers, which I have looked at since.

## Trials on every device

Three runs before the publishing one, with every phone three times and every browser twice, published nothing. They and the publishing runs found three faults of the app:

1. The web view of the simulated Android 10 phone draws in a 32-bit process. The decoder of the tiles reserved up to 1 GiB there for each of the two workers, and a third one found no room (`6982ba1`).
2. When the horizon began after the height had failed, it asked for the same tile a second time at the same place, against NETW-8. The iPhone showed it (`d8bf039`).
3. When one frame of the opening details was just as high as the panel can be, the panel didn't notice that they grew on, and the row with date, time and `Now` slid off the lower edge (INFO-3). It happened in 1 of 20 openings with text at 160 %, in WebKit; the test now makes that frame itself (`25e02bb`).

Everything else was a mistake of a test: pauses of the simulated phones that were taken for pauses of the app, a first swipe or second tap that a slow phone lost, a tap that became a long press because the phone stood still between its two events (2 of 72 taps; 0 of 72 since a tap waits for a quiet app), tiles cleared while the horizon still asked for them, and the slider's name, which web view 149 keeps to itself.
