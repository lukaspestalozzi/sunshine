---
title: "The debug box shows what Sunshine does inside"
ticket: 2
status: built
interactive: true
review: medium
baseline_revision: "436d8d15be8763a9161bbb8e7642669fdf444f37"
---

# Result: The debug box shows what Sunshine does inside

Two switches under `Debug` show a box on the map: the longest pause between two frames, and where the height tiles came from. In the phone apps, `Storage` limits the tiles that the phone keeps and clears them. 0.7.0 is published for the website and Android. All tests pass, on the iPhone too; on the iPad the app was still being started when this was written.

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. "Engines" are Chromium, WebKit and Firefox (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`), "restarts" the script `android/restarts.sh`.

All results are from run 52169319956 on `0c34153`, which published 0.7.0: 129 unit tests, 289 browser tests in each engine, and all tests of the phones and of the iPhone.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E02-REQ-07 | `app/src/ui/Settings.tsx:24`, `:38` | B`pages.spec.ts` "`Settings` opens the page with the entries of CFG-1 and their values"; B`storage.spec.ts` "the website keeps no tiles …", "a phone app hears the limit …"; A`SettingsTest`, I`SettingsUITests` "testTheTilesThatThePhoneKeeps" | PASS: engines, Android, iPhone |
| E02-REQ-08, E02-REQ-09 | `app/src/ui/Settings.tsx:38`, `:78` | B`storage.spec.ts` "a phone app hears the limit at the start and when it is chosen"; B`debug.spec.ts` "each switch shows its lines at once …"; A "aChoiceIsOnTheMapAtOnceAndStillThereAfterARestart" | PASS: engines, Android, iPhone |
| E02-REQ-15, E02-REQ-16, STATE-4 | `app/src/state/settings.ts:31`, `:49` | U`settings.test.ts` "each value falls back on its own", "the settings of 0.6.1 stay …"; B`debug.spec.ts` "the switches stay, and the box is there with the first view"; A and I as above | PASS: unit, engines, Android, iPhone |
| E02-REQ-19, CFG-1, REG-7 | `TileStore.kt:86`, `Gate.kt:127`, `TileStore.swift:88`, `Gate.swift:117` | A`TileStoreTest` "aLowerLimitRemovesTheLeastRecentlyUsedTilesAtOnceAndGivesTheirRoomBack", "aStepRemovesOnlySoManyTiles"; I`TileStoreTests` the same two; A`GateTest`, I`GateTests` "theKeptTilesCanBeLimitedAndCleared…" | PASS: Android, iPhone |
| E02-REQ-29, AD-10 | `Sunshine.kt:28`, `Kept.swift:8`, `app/src/state/settings.ts:65` | A`GateTest` "theChosenLimitHoldsFromTheStart", I`GateTests` "testTheChosenLimitHoldsFromTheStart" | PASS: Android, iPhone |
| E02-REQ-20, LOOK-5 | `TileStore.kt:100`, `TileStore.swift:107`, `app/src/ui/Settings.tsx:96` | A`TileStoreTest` "clearingRemovesAllTilesAndGivesTheirRoomBack", "clearingRemovesADamagedStore"; I the same; A`SettingsTest` "clearedTilesComeFromTheNetworkAgain", "aScreenReaderFindsItsWay"; I`PageTests` "testClearedTilesComeFromTheNetworkAgain"; B`storage.spec.ts` "clearing says “…” without moving the focus" | PASS: engines, Android, iPhone |
| E02-REQ-21 | as above | A`TileStoreTest` "clearingThatFailsSaysSoAndLeavesTheTiles"; I the same; B`storage.spec.ts` as above | PASS: engines, Android, iPhone |
| E02-REQ-22, E02-REQ-27, VIEW-11 | `app/src/ui/DebugBox.tsx:16`, `app/src/ui/app.css:437` | B`debug.spec.ts` "the box at … gives way before anything else": 25 sizes of window and text, each with and without network, with the card closed and open; "the box looks as DESIGN.md says" | PASS: engines; pictures of all phones looked at |
| E02-REQ-23, E01-REQ-11 | `app/src/ui/pause.ts`, `app/src/ui/DebugBox.tsx:24` | B`debug.spec.ts` three tests "the longest pause …", "the time in the background does not count"; A`MapTest` "theLongestPauseCountsWithoutTheBackground"; I`MapUITests` "testAMinuteInTheBackgroundIsNoPause" | PASS: engines, Android, iPhone |
| E02-REQ-24, NETW-5 | `app/src/state/elevation.ts:77`, `:117`, `Gate.kt:220`, `Tiles.kt:50`, `PageAddress.swift` | U`altitude.test.ts` six tests of the counts; B`debug.spec.ts` "the box counts the tiles of the height …", "in a phone app, the box tells the network from the storage"; A`GateTest`, I`GateTests` "aTileSaysWhereItCameFrom"; A`OfflineTest` "inFlightModeAnAreaSeenBeforeIsThere…"; the page `app/contract/index.html` "a tile says where it came from" | PASS: unit, engines, Android, iPhone |
| E02-REQ-25, PRIN-2 | `app/src/ui/DebugBox.tsx:44` | B`debug.spec.ts` "the box counts the tiles of the height …" | PASS: engines |
| E02-REQ-26, E01-REQ-10 | `app/src/ui/DebugBox.tsx` | B`settings.spec.ts` "no pause of more than 100 ms beside the panel, with the Swiss grid and the debug box", over six borders of height tiles each way | PASS: engines |
| E02-REQ-27, INV-6 | `app/src/ui/app.css:468`, `app/src/ui/oneText.ts` | A`SettingsTest` "aScreenReaderFindsItsWay" hears `network 1` in one piece; I`SettingsUITests` "testTheTilesThatThePhoneKeeps"; B`debug.spec.ts` "the longest pause is a control that can be reached and seen"; B`storage.spec.ts` "the whole row clears …" | PASS: engines, Android, iPhone |
| INV-4 | `Gate.kt:127`, `Gate.swift:117` | A`GateTest`, I`GateTests` "aLowerLimitAndClearingChangeNothingForTheRequestsOnTheirWay" | PASS: Android, iPhone |
| The stories before work as before | | All tests of E01 and of story 2.1 | PASS: unit, engines, Android, iPhone, restarts |

## Rulings

- Ruling: clearing deletes the files of the tiles in place of their rows - so it also works on a full phone and with a damaged file, and the room is free at once - a tile that arrives in the same moment may be kept again.
- Ruling: a lower limit removes the tiles in steps of 100, and tiles for the map come in between - from 2048 to 128 MiB about 60 000 tiles go, and the map would wait for all of them - the size is right some seconds after the choice.
- Ruling: each phone app keeps the number of the limit itself, beside the page's settings - it needs it before the page can say it (E02-REQ-29), and it doesn't read the page's own text - the number is there twice; the page says it again at every start.
- Ruling: a tile that failed counts as `unavailable` again for each repeat that the rules allow (NETW-8) - the box says how many requests failed - several rests of the map over one missing tile count several times.
- Ruling: where room is short, the lines of the box give way from the last one up, and upright the open card takes the place of the box - VIEW-11 names the debug lines as the first to give way, without an order among them - with large text on a phone only the longest pause may be left.
- Ruling: the database of an iPhone from 0.6.1 keeps its size when its tiles go, until it is cleared - only a new file can be told to shrink, and nobody has the iPhone app on a real phone yet - none known.

## Review

Level: medium, two fresh reviewers (page; shells, their tests and the contract), before the first commit. Verdict: 8 findings, all confirmed and repaired.

1. iPhone: a statement at every start wrote to the database of the tiles. On a full phone that fails, and then no kept tile is found. A test with a second start while nothing can be written failed before the repair and passes now.
2. The parts of a line in the box were boxes of their own, which Android's screen reader reads in pieces. Seen in what Chromium passes on to a screen reader. The lines are now ordinary text, and the test that works as a screen reader hears them.
3. No test proved that the app knows the limit at the start by itself (E02-REQ-29). New test in both shells.
4. No test changed the limit or cleared the tiles while requests were on their way (INV-4). New test in both shells.
5. The comment on the counts and the tests disagreed about a tile that fails again. See the fourth ruling.
6. The box was not tried at 840 × 900, and a box that vanished beside the open card would not have been noticed. Both are in the test now.
7. One test of the iPhone didn't wait for the map's tiles before it counted requests.
8. The numbers of the requirements on the tests of the phones were off by one.

Rejected findings: none. Beyond the findings: the reviewers measured nothing, but asked how long a phone takes for a large removal. The second ruling comes from that.

Test runs of the whole on GitHub:

1. Run 52167225538 on `bf3c58e`, with every phone three times, and the iPhone and every browser twice; before it all 289 tests on my computer in the three engines. All browsers passed, and Android 10, 11 and 17 in all copies.
   - Android 15 failed one test in all three copies: after an area seen before, the test in flight mode moves the map on until the height is unknown, and it stayed known. The debug box is new in this test, and on a phone with a high status bar it reaches further down. The test's finger then started on the button `Longest pause` in place of the map (checked in Chromium by what lies under that point). The finger now starts below the crosshair, where nothing stands on the map.
   - One of the two Macs offered no simulated iPhone a few seconds after it had started, so no test ran there. The job now waits until there is one. I didn't find out why it was missing.
   - The other Mac was slow, and one of its 65 tests failed: a check of the port gave a height tile 8 s, less than the 10 s that the app itself waits for a connection. In the run before, the same test took 0.8 s in all. The check now waits 35 s (`7dbc757`); it ran in Chromium only so far.
2. Run 52169319956 on `0c34153`: everything passed in the browsers, on the Android phones and on the iPhone, and published 0.7.0. In the pictures of the phones, the line `Browsed tiles cleared` is missing on Android 15 and 17, although the test had read it in the page. In the nine pictures of run 1 it is there six times, on all three versions. So the picture is sometimes taken before the phone has drawn the line.
