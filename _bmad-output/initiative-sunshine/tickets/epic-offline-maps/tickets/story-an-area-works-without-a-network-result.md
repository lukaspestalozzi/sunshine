---
title: "An area works without a network"
ticket: 1
status: done
interactive: true
review: medium
baseline_revision: "c9853a8"
---

# Result: An area works without a network

The settings of the phone apps begin with `Offline maps`. One tap there downloads the area that the map shows, and after that Sunshine works in it without a network: map, heights, horizon, sun periods and overlay. A region gets its name from the last place that was searched there and can be renamed (Q, 29 December 2026: "All a. For 2: Additionally, an area can be renamed"). Story 2 was built with it, and both are in version 0.14.0.

- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. Paths of code are below `app/src/`, unless they start otherwise. "Engines" are Chromium, WebKit and Firefox (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 13, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`). Where no file is named, B is `offline-maps.spec.ts`. In A and I, the tests of `LoaderTest(s)` and `TileStoreTest(s)` have the same names on both phones; only Android's stand here. All tiles come from the tests' own server.

Published on 29 December 2026 at 16:45 UTC as version 0.14.0 by [run 52561759041](https://github.com/lukaspestalozzi/sunshine/actions/runs/52561759041) (commit `2acae79`). In that run: 651 unit tests, 762 tests in each of the three engines, 150 tests on each of the phones with Android 10, 15 and 17, of which 6, 1 and 1 were skipped because they need another Android, and on Android 13 the 11 tests of offline maps, 2 of them skipped. None failed. The files behind the website's link and the app's link are byte for byte those that the run tested.

The iPhone followed later, because GitHub had no Mac for those runs. The first one for 0.14.0 came at 16:47 UTC: four tests failed, all because of the tests themselves (`27aec93`). With 0.15.0 (commit `890b70c`) every test passed at 20:04 UTC, in the [second attempt of run 52585829792](https://github.com/lukaspestalozzi/sunshine/actions/runs/52585829792): 104 tests inside the app, 35 of its operation on an iPhone (one skipped, which needs the wide window of an iPad) and 3 on an iPad. "iPhone with 0.15.0" below means that run.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E07-REQ-01 | `ui/Settings.tsx:34`, `ui/App.tsx:171` | B "`Offline maps` is the first entry of a phone app, and the website has none", "the website has no `Offline maps`"; A`RegionTest` "aDownloadedAreaIsThereWithoutANetwork"; I`RegionUITests` "testAnAreaIsDownloadedRenamedAndDeleted" | Passed in the three engines and on the four Android phones; iPhone with 0.15.0 |
| E07-REQ-02, E07-REQ-25 | `ui/OfflineMaps.tsx:23` | B "the page without a region, and the storage used" | Passed in the three engines |
| E07-REQ-03 | `core/region.ts:53`, `:140`, `state/regions.ts:66` | U`region.test.ts` "REG-3: what a region costs"; B "at zoom 11 the line says …"; A`RegionTest` as for E07-REQ-01 notes the forecast beside what came | Passed in the three engines. On all phones: about 32 MiB and 1 min were announced, 26 MiB came, 38 map images and 220 elevation tiles in at least 31 s, as computed |
| E07-REQ-04, EARTH-1 | `core/region.ts:43`, `state/regions.ts:66` | B "at zoom 10.99 the line says …", "an area across the 180° meridian can’t be downloaded"; U`region.test.ts` "REG-3: the area that the map shows", "REG-4: the tiles of a region" (an area 50 km from the meridian) | Passed in the three engines |
| E07-REQ-05 | `state/regions.ts:61`, `state/view.ts:32` | B "on a wide window it is the area that the map shows beside the page"; U`regions-state.test.ts` "REG-3: the visible area" | Passed in the three engines |
| E07-REQ-06, E07-REQ-16 | `state/regions.ts:84`, `android/…/Regions.kt:104`, `ios/App/Regions.swift:139` | B "a tap adds the region at the top and says so, once for each visit"; A`LoaderTest` "aRegionIsLoadedCoarseToFineAndWithinTheLimits" | Passed in the three engines and on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-07, INV-1 | `core/region.ts:65` | U`region.test.ts` "REG-4: the tiles of a region": every tile that horizon and overlay read from the middle and from the edges is one of the region; A`RegionTest` and I`PageTests` "testADownloadedAreaIsThereWithoutANetwork": altitude, sun periods, a spot of the map and the overlay are the same in flight mode, nothing is unavailable and no request is sent | Passed in the three engines and on the four Android phones; iPhone with 0.15.0 |
| E07-REQ-08 | `ui/MapView.tsx:53`, `ui/tiles.ts:16` | B "where an image of zoom 17 is missing" (three tests); A`RegionTest` and I`PageTests` as above | Passed in the three engines and on the four Android phones; iPhone with 0.15.0 |
| E07-REQ-09 | `android/…/KeptTiles.kt:41`, `android/…/Loader.kt:114`, `ios/App/Loader.swift:134` | A`LoaderTest` "eachTileIsAskedForOnce" | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-10, E07-REQ-26 | `android/…/TileStore.kt:91`, `:216`, `ios/App/TileStore.swift:107`, `:246` | A`TileStoreTest` "theTilesOfARegionStayBeyondTheLimit" | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-11, E07-REQ-14 | `state/regions.ts:121`, `android/…/Regions.kt:150`, `ios/App/Regions.swift:210` | B "each region says how far it is and what it waits for"; A`LoaderTest` "aRegionIsCompleteOnlyWithItsLastTile", `TileStoreTest` "aColumnSaysWhatIsMissingAndHowLargeTheRestIs" | Passed in the three engines and on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-12 | `state/regions.ts:62`, `core/region.ts:152` | B "the name" (three tests: the last chosen place, a second region, a restart, the middle of the area in the chosen format); U`regions-state.test.ts` "REG-6: the name", `search.test.ts` "the recent places are known without a search, the newest first" | Passed in the three engines |
| E07-REQ-34 | `state/regions.ts:96`, `ui/OfflineMaps.tsx:139` | B "a region gets another name, whether it is complete or not", "the dialog for the name stays above the keyboard"; U`regions-state.test.ts` "gets a number, too, where the user gives one that another region has"; A`RegionTest` "aRegionIsRenamedAndDeletedAndStaysOverARestart"; I`RegionUITests` as above | Passed in the three engines and on the four Android phones; iPhone with 0.15.0 |
| E07-REQ-13 | `ui/OfflineMaps.tsx:40` | B "a tap on a region" (closes the pages; on a wide window leaves them open; ends the waiting for the location) | Passed in the three engines |
| E07-REQ-15 | `state/regions.ts:104`, `android/…/Regions.kt:93`, `android/…/TileStore.kt:167`, `ios/App/Regions.swift:150`, `ios/App/TileStore.swift:195` | B "a region is deleted after a question, and the rest stays"; A`LoaderTest` "aDeletedRegionIsGoneAtOnceAndTheNextOneBegins", `TileStoreTest` "aDeletedRegionReleasesOnlyItsOwnTiles", `RegionTest` as for E07-REQ-34 | Passed in the three engines and on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-17, INV-4 | `android/…/Gate.kt:140`, `android/…/Loader.kt:159`, `ios/App/Gate.swift:129`, `ios/App/Loader.swift:190` | A`LoaderTest` "aRegionIsLoadedCoarseToFineAndWithinTheLimits" (the times of every request), "aFailingServerIsLeftAloneForLongerAndLonger" (5 s, then 10 s), "aPauseHoldsTheDownload" | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-18, INV-3 | `android/…/Gate.kt:87`, `ios/App/Gate.swift:92` | A`LoaderTest` "theMapComesFirst"; `RegionTest` "aRegionIsRenamedAndDeletedAndStaysOverARestart" notes the longest pause while the map moves, with and without a download | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0. Longest pause without and with a download: Android 10 1000 and 417 ms, Android 13 400 and 333 ms, Android 15 333 and 350 ms, Android 17 300 and 267 ms. The simulated phones draw without a graphics chip, so only the comparison counts: a download makes no difference that can be seen |
| E07-REQ-19, E07-REQ-20 | `android/…/Regions.kt:150`, `android/…/Loader.kt:84`, `ios/App/Loader.swift:96` | A`LoaderTest` "theDownloadWaitsForTheNetworkAndForStorageAndGoesOn", "anotherStartGoesOn" | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-27 | `ui/Settings.tsx:79`, `android/…/TileStore.kt:121`, `android/…/Loader.kt:229`, `ios/App/TileStore.swift:146`, `ios/App/Loader.swift:275` | B "clearing isn’t available while a region downloads, and says why"; A`TileStoreTest` "clearingLeavesTheRegionsAsTheyAre", "clearingBesideARegionSaysWhenItFails" | Passed in the three engines and on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-28 | `android/…/TileStore.kt:91`, `android/…/Regions.kt:135`, `ios/App/Regions.swift:191` | A`TileStoreTest` "aDamagedStoreHasNothingOfARegion", "aStoreThatCannotBeWrittenKeepsNothing"; `LoaderTest` "aRegionWhoseTilesAreLostIsLoadedAgain"; `android/restarts.sh`; 50 hard ends during one download on a simulated Android 10 | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0. Both stores were undamaged, all 580 tiles whole and protected |
| E07-REQ-29 | `android/…/TileStore.kt:51`, `ios/App/TileStore.swift:271` | A`TileStoreTest` "theTilesOfAnEarlierVersionAreThere" | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| E07-REQ-30 | `android/…/Sunshine.kt:33`, `ios/App/Services.swift` | `android/restarts.sh`: a backup of the app with a complete region, restored into an empty one; I`PageTests` | Passed on the phones with Android 10, 15 and 17. Restored: the settings, and neither a place nor the last view nor a region. |
| E07-REQ-31, INV-6 | `ui/OfflineMaps.tsx`, `ui/app.css`, `ui/Dialog.tsx` | B "the page looks as DESIGN.md says", "at … × … and … % nothing is cut off" (all windows and sizes of text), "the dialog for the name stays above the keyboard"; pictures of both phones | Passed in the three engines, and the pictures of the four Android phones are as DESIGN.md says; iPhone with 0.15.0 |
| E07-REQ-32 | `state/kept.ts:27` | B "the app comes back to the page before / after the tap, with the same area"; U`kept.test.ts` "the area of the page `Offline maps`"; A`RegionTest` as for E07-REQ-34 | Passed in the three engines and on the four Android phones; iPhone with 0.15.0 |
| E07-REQ-33 | `android/…/KeptTiles.kt:41`, `android/…/Loader.kt:108`, `ios/App/Loader.swift:128` | A`LoaderTest` "anOldTileOfARegionIsShownAtOnceAndRenewed" | Passed on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |
| The stories before work as before | | All tests of E01 to E06 | Passed in the three engines and on the phones with Android 10, 15 and 17; iPhone with 0.15.0 |

## Rulings

- Ruling: a region also holds the heights that horizon and overlay read around it, up to 120 km away - without them, the shade at the edge of the area would be wrong in flight mode - the smallest area needs about 200 height tiles (30 MB), although it shows only a few images.
- Ruling: what is stored of a region is protected from the moment on that it is added, not only when its turn comes, and each start protects it anew - the limit or `Clear browsed tiles` could otherwise remove it while the region waits - some reading of the store at each start.
- Ruling: tiles of a complete region stay as they are until the user looks at them with a network. Then they are shown at once and renewed beside, if their time has run out - a download of its own for renewals would ask the servers for much that nobody looks at - an area that nobody looks at grows old.
- Ruling: the forecast of the size uses average tiles of the Alps, measured on 29 December 2026 - the servers don't say the size beforehand - over the sea or the lowlands a region takes less than the line says.
- Ruling: while a server fails, only an answer to a new question ends the waiting, not one that was already on its way - a server that fails every second time would otherwise get as many requests as a healthy one - the download goes on up to 5 minutes after the server is well again.

## Findings

- In Safari, the old name wasn't selected when the dialog for a region's name opened. The app's dialogs give their first field the focus twice there, and the second time empties its selection. The first full run found it, `0ed4136` repairs it, and all three engines check it.
- OpenTopoMap has run on a smaller server since January 2026 and likes to know who uses it. Before anybody but Q gets the app, Q should send it a short message, and one to Mapterhorn.
- The APK has grown from 8.0 to 9.2 MB, nearly all of it Android's library for the download with older phones. Its code isn't shrunk so far.

## Review

Level: medium. Two fresh reviewers (the page; the phone apps, their stores and the background) read both stories as one. Verdict: the tiles of a region are complete, deleting and updating lose nothing, and the limits for the servers hold. The findings below were confirmed in the code and repaired in `7f40e8f` and `14cfd85`:

1. Tiles that were stored before a region was added could be removed while the region waited for its turn.
2. After a loss of the phone's power, a region's list and its protected tiles could differ for good.
3. A server that failed every second time was asked as often as a healthy one.
4. Android: a download stopped until the next start after a tile couldn't be written, or after a loss of the network too short for the phone to notice. After a deletion, the next region began late.
5. Android: while a server failed for hours, the notification stayed and the phone was kept awake.
6. iPhone: a request of a download could be sent during the pause that a server had asked for.
7. A region that was added at zoom 11 opened at zoom 10.999…, where the page offers no download.
8. The closed page computed the area anew in every frame of a drag.
9. A screen reader read out every new size while the map moved beside the page.
10. A number behind a long name made it longer than 60 characters.
11. After an update from 0.13 with an open page, the page said `Zoom in to download an area` at any zoom.
12. The whole name was selected again each time the user came back to its dialog.

NOT VERIFIED: the size and the time of a real download (Q's try), a real iPhone, a real loss of power, and phones of makers that end apps in the background by their own rules.

## Trials on every device

The app was ended hard (`kill -9`) 50 times during one download, 0.1 to 2.9 s after the first request of each start, on a simulated phone with Android 10. After that both stores were undamaged, and all 580 tiles in them were whole and protected.

Two full runs before the publishing one published nothing:

- [Run 52551001791](https://github.com/lukaspestalozzi/sunshine/actions/runs/52551001791) (`14cfd85`): all browser tests passed but the one for the name in Safari, and 22 checks on the phones failed. Besides the name, only one cause was a fault of the app: on Android 15 the web view ended the whole app twice while it closed (see story 2). The other causes were mistakes of tests, repaired in `0ed4136` and `a300892`:
  - The tests' tile server also answers a phone whose networks are off. So the app asked it for images that a region doesn't hold.
  - The page's own map asks for images during a download, too, and the tests counted them.
  - The button of Android's second question about notifications has another name than that of the first one, and a slow phone lost a tap while the question was still opening.
  - A region was complete before the test looked at it again.
  - The contract of the port took three test images for equally large. They differ by one byte.
  - `android/restarts.sh` looked for a region's line without its name.
  - After a long failure of the server, Android 15 and 17 began the download again only after more than two minutes (see story 2).
  - GitHub had no Mac for this run.
- [Run 52556815924](https://github.com/lukaspestalozzi/sunshine/actions/runs/52556815924) (`a300892`): all browser tests and 404 of 408 tests on the phones passed. Four tests and `android/restarts.sh` on three phones failed, repaired in `2acae79`:
  - The app's end on Android 15 came again, because its first repair was a wrong guess (see story 2). The download that it left behind spoiled the next test.
  - A test took away the right to such downloads, which nobody can on Android (see story 2).
  - `android/restarts.sh` allowed 6 repeated images after three ends of the app. With two servers and two requests for each, 12 are right, and all three phones had exactly 12.
  - GitHub had no Mac for this run either.
