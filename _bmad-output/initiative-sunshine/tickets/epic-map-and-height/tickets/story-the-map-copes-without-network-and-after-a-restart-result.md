---
title: "The map copes without network and after a restart"
ticket: 3
status: built
interactive: true
review: medium
baseline_revision: "0c0d88d592356a9afea8a47bb368ea80c2c8eb0f"
---

# Result: The map copes without network and after a restart

The phone apps keep the tiles they fetch and use them without network; the last view is there after every kind of restart; a notice says when the device is offline, and on the website when its own limits slow it down. Version 0.5.0. Built and tested by `.github/workflows/build.yml`, run 52007040782 on commit `76c5f89`.

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. "Engines" are Chromium, WebKit and Firefox on GitHub (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`), "restarts" the script `android/restarts.sh` on Android 17, which ends the whole app from outside.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-22 | `app/src/ui/Notice.tsx:9`, `app/src/platform/website.ts:17`, `Internet.kt`, `Internet.swift` | B`offline.spec.ts` "the notice is there while the browser is offline, and the map still moves"; A`OfflineTest` "inFlightMode…"; I`PageTests` "testWithoutNetwork…" | PASS in engines, Android, iPhone |
| E01-REQ-22, E01-REQ-34, INV-6 | `app/src/ui/app.css:200`, `:318`, `:365` | B`offline.spec.ts` "the notice looks as DESIGN.md says, and a screen reader hears it"; B`information.spec.ts` "the card at …, offline, …" in all windows of the ticket at 100 and 200 %; pictures of both phones, looked at by me | PASS in engines |
| E01-REQ-23, REG-1 | `Gate.kt:103`, `Gate.swift:94` | A`GateTest` "aFreshTileIsUsedWithoutARequest"; I`GateTests` "testAFreshTileIsUsedWithoutARequest" | PASS on Android, iPhone: 1 request for 3 uses, one of them with a new store |
| E01-REQ-23, NETW-5 | `Gate.kt:159`, `:186`, `Gate.swift:131`, `:203` | A and I: "theServerSaysHowLongATileIsFresh" (6 cases), "anExpiredTileIsAskedForWithACondition" (3 cases), "aChangedTileReplacesTheKeptOne" | PASS on Android, iPhone |
| E01-REQ-23, NETW-6 | `Gate.kt:159`, `Servers.kt`, `Gate.swift:189`, `Servers.swift` | A and I: "aTileThatIsNotPublishedIsKeptAsSuch", "aFailureKeepsNothingAndUsesTheKeptTile" (500, 403, no picture, half a picture, silence), "aPictureThatWasCutOffIsNone" | PASS on Android, iPhone |
| E01-REQ-23, REG-7 | `TileStore.kt:55`, `TileStore.swift:65`, `Sunshine.kt:26`, `AppDelegate.swift:6` | A`TileStoreTest`, I`TileStoreTests`: "theLeastRecentlyUsedTilesGoFirst", "aNewTileReplacesTheOldOne"; one store of 512 MiB for each server, read in the code | PASS on Android, iPhone |
| E01-REQ-23, KEEP-1, KEEP-2 | `TileStore.kt:37`, `TileStore.swift:44` | A and I: "aTileIsThereAfterARestartAsItCame", "aDamagedStoreBeginsAnew", "damageInTheMiddleStopsNothing", "aTileIsFoundWhileNothingCanBeWritten", "aStoreThatCannotBeWrittenKeepsNothing" | PASS on Android, iPhone. Two of them failed on the store as it was before the review. |
| E01-REQ-37 | `Sunshine.kt:17`, `res/xml/backup.xml`, `res/xml/backup_and_transfer.xml`, `TileStore.swift:119` | A`OfflineTest` "theTilesAreInAFolderThatNoBackupTakes"; I`TileStoreTests` "testBackupsLeaveTheFolderOut" | PASS on Android, iPhone |
| E01-REQ-24 | `Gate.kt:103`, `Gate.swift:99` | A`OfflineTest` "inFlightMode…" (the network is off, the screen is closed and opened again); I`MapUITests` "testAfterARestartWithoutNetworkAnAreaSeenBeforeIsThere" (the app is ended); A and I: "offlineAKeptTileOfAnyAgeIsUsedWithoutARequest" | PASS on Android, iPhone, without a request |
| E01-REQ-25 | `app/src/ui/tiles.ts:86`, `app/src/state/altitude.ts:18` | B`offline.spec.ts` three tests: failed tiles, hanging requests, a tile that had left the screen; A`OfflineTest` "inFlightMode…"; I`PageTests` "testWithoutNetwork…" | PASS in engines, Android, iPhone, within 5 s |
| E01-REQ-26 | `Gate.kt:219`, `Gate.swift:214`, `app/src/platform/gate.ts` | The tests of stories 1 and 2 | PASS in engines, Android, iPhone |
| E01-REQ-27, INV-4 | `app/src/platform/gate.ts:63`, `app/src/ui/Notice.tsx:21` | B`offline.spec.ts` "the website says when its own limits slow it down, and offline wins"; U`gate.test.ts` on a simulated clock (4 tests) | PASS in engines, unit |
| E01-REQ-28 | `app/src/state/kept.ts:16`, `MainActivity.kt:56`, `PageState.swift` | B`start.spec.ts` "a new visit opens the last view with the card closed", "damaged storage …", "in a browser … the website works, too"; U`kept.test.ts`; A`OfflineTest` "backLeavesTheApp…"; I`MapUITests` "testAfterTheUserClosedTheApp…" | PASS in engines, unit, Android, iPhone |
| E01-REQ-28, STATE-4 first frame | `app/src/main.tsx:15` | B`start.spec.ts` "a new visit opens the last view …" looks at the first text and the first requests | PASS in engines |
| E01-REQ-29, VIEW-4 | `MainActivity.kt:56`, `:111`, `:180`, `AppDelegate.swift:66` | A`OfflineTest` "aReturnRestoresTheViewAndTheCard" (the screen anew, then the web view alone ended); restarts "Android ended the app in the background"; I`MapUITests` "testAfterIOSEndedTheApp…", `PageTests` "testAReturnRestoresTheCard…" | PASS on Android, iPhone |
| E01-REQ-29, the swipe that leaves | `app/src/ui/gestures.ts:134` | B`gestures.spec.ts` "a swipe that the system takes for itself …"; I`MapUITests` "testAfterTheUserClosedTheApp…" | PASS in engines, iPhone. Failed without the repair. |
| E01-REQ-33, ANDROID-3 | `MainActivity.kt:79` | A`OfflineTest` "backLeavesTheAppAndTheNextStartIsALaunch…"; restarts "Back", "Force stop" | PASS on Android |
| AD-2, AD-11 the port | `app/src/platform/shell.ts`, `app/src/platform/port.ts` | The page `app/contract/index.html` in both apps: "the start, the network and the state" | PASS on Android, iPhone |
| E01-REQ-01, the look comes late | `app/src/ui/MapView.tsx:44` | B`start.spec.ts` "the map is there when the look of the page arrives after its code" | PASS in engines. Failed without the repair. |
| The map moves as before | | All tests of stories 1 and 2 | PASS in engines, Android, iPhone |

## Rulings

- Ruling: each server's tiles are in one SQLite database, on both phones - one file each, whole or not at all by itself, and the least recently used ones are found without reading the folder - a damaged file costs all tiles of that server.
- Ruling: every change to a store is a single statement - an error on the way then leaves a store that is right, without a transaction to take back - after a failure in the middle, some old tiles are gone and the new one isn't there.
- Ruling: a tile that the phone doesn't have is asked for even when the phone says it is offline - the phone can be wrong about its network - one request in vain for each such tile.
- Ruling: a picture that was cut off is a failure, not a tile - else it would stay for a week - a picture with an unknown ending would never show; the pinned tiles of both kinds pass.
- Ruling: when the network returns, the map's requests that are still in progress are sent again - on a dead connection they would hang for up to 30 s - a few tiles are asked for twice.
- Ruling: `Loading slowed …` stands for the limits over 10 s and 60 min alone - waiting for one of the 20 places at the server is normal loading (ticket, assumption) - none known.
- Ruling: the view is saved 0.1 s after the map rests and when the app leaves the screen - AD-11 - a crash within that 0.1 s loses the last movement.
- Ruling: Android counts as offline while its network has no working internet, such as in a hotel before the login; the iPhone tells only whether there is a network - each says what its system knows - on the iPhone the notice is missing in that hotel.
- Ruling: Back closes the app on every Android, also on 12 and newer, where it would only step aside - ANDROID-3 wants the next start to be a launch - none known.
- Ruling: a gesture that the system takes for itself moves nothing - the swipe that leaves the app dragged the map along by 30 pt - a pan that the system interrupts jumps back.
- Ruling: in a wide but low window the notice ends at the left of the height, and in the lowest ones it loses its sign and stands closer - DESIGN.md draws no such window - it looks different there.

## Review

Level: medium, two fresh reviewers (page and the contract with the shells; shells), on commit `e388252`. Verdict: 12 findings, all accepted and repaired. The important ones:

- Android: after damage that was found while a tile was being kept, that server's tiles stopped until the app was ended. The new test "damageInTheMiddleStopsNothing" fails on the old store.
- Both phones: on a full phone a kept tile was read and then thrown away, because its use could not be noted. The new test "aTileIsFoundWhileNothingCanBeWritten" fails on the old stores.
- Page: requests that hung on a dead connection kept their gaps on the map for up to 30 s after the network's return.
- With text of 200 % the notice covered the crosshair in small windows, and the height in wide, low ones.
- `restarts.sh` could report a closed card without having seen the page.

Rejected findings: none.

Test runs of the whole on GitHub:

1. Run 51985740237 on `e388252`: Firefox, Android 11 and all but one test on the iPhone passed. Chromium and WebKit failed in one test, whose window was too large for the computer. The phones showed two faults of the app:
   - Android 15 stayed blank after the system had ended the page alone. Its first release forgets, when it opens a screen anew in a running app, that the app draws below the system bars, and its frame swallows the insets for which the page waited. Compared in Android's source: fixed there in 15.0.0_r5. The app now reads the insets at the outermost view. Reproduced and repaired on a simulated phone with that release.
   - On the iPhone the swipe that leaves the app moved the map.

   On Android 10 the test took its colour before the map was drawn. The restart script stopped without a word and was rewritten.
2. Run 51990836943 on `2aea697`: Chromium, WebKit, Android 10 and 11, the iPhone and the iPad passed. Three faults of the tests, none of the app:
   - Firefox refuses every new request at once while Playwright makes it offline, so nothing could hang. The test now starts its requests first. Without the app's repair it still fails.
   - `restarts.sh` took a number behind the button's place for a part of it.
   - On Android 15 a zoom out measured 9.74 in place of 10 (see the next run).
3. Run 51994089512 on `37ee22a`: Chromium, WebKit, Firefox, Android 11 and Android 17 with `restarts.sh` passed. A temporary test measured 60 zooms on every phone and recorded the finger's way. In one drag on Android 15 the page got a finger that ended 28 pt beyond its way. When two places of a finger are less than 20 ms apart, Android guesses where it is up to 8 ms later (InputConsumer.cpp, 15.0.0_r1), and when the finger then lies perfectly still, the guess stays. The simulated phone stalls between two steps and makes the guess large; a real finger moves in small, even steps. The tests' finger now takes steps of 25 ms, for which Android doesn't guess. A second test on Android 15, which counts the elevation tiles of quick panning, found one tile asked for twice; the finger that jumps back explains it, but the way of that finger was not recorded.
4. Run 51996506233 on `175f9df`: the three browsers and Android 10, 11, 15 and 17 passed. Two tests failed on the iPhone:
   - "testWithoutNetwork…" went offline before the last map tiles had arrived, so the app asked for them. It now waits for them.
   - "testQuickPanning…" found no request for a map tile in four minutes. That was a fault of the app, in it since story 1: WebKit sometimes runs the page's code before its style sheet is there. The map took the colour Fog from the style, got none, and stayed empty until the next start. In 118 starts on a simulated iPhone (run 52000207294) it happened three times. The map now needs no colour: where it draws nothing, the page behind it shows Fog. B`start.spec.ts` "the map is there when the look of the page arrives after its code" failed before the repair and passes with it. Proof on the simulated iPhone (run 52005221165): in 3 of 71 starts the style came late again, and the map was there in all 71.
5. Run 52005364249 on `36b0910`: the three browsers and Android 11 passed. On Android 15 "aReturnRestores…" didn't find the open card. The test looked at the page twice, once for the coordinates and once to see that it is a new page, and the last page ended between the two looks; the new one was still loading when the test looked for the card. It now looks once. Android 10 and 17 passed too. On the iPhone everything passed but "testALinkOpens…", which pressed a button that wasn't there yet, although the web view said that it had loaded the page. The page tests now wait for the first view (`c60d9ce`).
6. Run 52007040782 on `76c5f89`, with every job several times at once to find tests that fail now and then: Android 10, 11, 15 and 17 three times each, the iPhone and the three browsers twice each. All passed, and it published. A temporary test looked for the new page 25 times in each of the 9 runs on Android 10, 15 and 17: the old way of looking was wrong 5 times in 225, the new one never.
7. Run 52009317686 on `c60d9ce`, which differs from the published version only in the tests: everything passed but the start on the iPad. The iPhone's tests passed with the repair of "testALinkOpens…"; a temporary test found that the web view said "loaded" before the page had drawn its first view in 111 of 150 starts, and the view came every time within 0.3 s. On the iPad the app took 44 s to open, and then the test's own tile server didn't answer within 60 s. A comparison on one Mac (run 52025656879) shows why: with the simulated iPhone still running beside it, the Mac needed up to 1.5 GB of swap and the app opened after 70 and 60 s; with the iPad alone and completely started, after 9 s. The build now does the latter.
8. Run 52032826745 on `a31b421`, the normal full run with these repairs: all jobs passed, and it published the same version again.

Coverage gaps: no real iPhone, and no real phone but Q's. A full phone is simulated by a locked database. The height is asked for only once when the network returns (NETW-8 allows no more), so it stays `unknown` until the next movement if that one request comes too early; seen in no test. The backup itself was not made on either phone; the tests read the rules and the folder.
