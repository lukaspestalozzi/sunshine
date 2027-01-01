---
title: "The Swiss winter map"
ticket: 1
status: built
interactive: true
review: high
baseline_revision: "49d3dba9"
---

# Result: The Swiss winter map

A third round button, `Map layers`, opens a card with two maps: OpenTopoMap and swisstopo's winter map. The choice takes effect at once and is kept. Where the winter map ends, the screen is Fog and a notice leads back to OpenTopoMap. The phones keep the tiles that were looked at, and show OpenTopoMap offline where none is stored. Version 0.17.0.

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/winter-map.spec.ts` unless another file is named, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. Paths of code are below `app/src/`. Run on 1 January 2027 on the developer's computer after the last edit of the page: all 707 unit tests, the type check, and in Chromium `winter-map`, `pages` and `offline` (108 tests); none failed. The tests of the gate and the storage also ran there, for Android in Robolectric and for the iPhone with Swift on Linux. The round at the end of pull request 73 shows all tests in three engines and on the phones. The iPhone's own tests need GitHub's Mac, and nobody waits for it: what it has not run by the merge is NOT VERIFIED.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E09-REQ-01, E09-REQ-20, INV-3, INV-6 | `ui/LayersButton.tsx:6`, `ui/app.css`, `ui/label.ts` | B "the texts of the winter map at … can be read" (30 windows and text sizes, online, offline and with the card), "in the evening, the sun's time stands beside the buttons", "the button and the rows of the card can be tapped on 48 pt"; pictures looked at | Passed. Three known limits with very large text stand under Rulings |
| E09-REQ-02, E09-REQ-03, OKR-1 | `ui/MapLayers.tsx:7`, `ui/MapView.tsx:71` | B "a choice shows the other map at once, and everything else stays" | Passed |
| E09-REQ-04 | `state/settings.ts:10` | B "the choice is there after a restart, and the other map isn't asked"; U`settings.test.ts`; A`OfflineTest` "theSwissWinterMapIsThereAfterARestartWithoutANetwork" and the same on the iPhone | Passed |
| E09-REQ-05, OKR-4 | `platform/website.ts:13` | Pictures with swisstopo's server: Adelboden, Lägerstei, Thun, Basel, Bargen SH, Chiasso | The map shows, without a failed request |
| E09-REQ-06 | `core/winter-map.ts:5` | B "in the country the finest tiles show" | Passed: tiles of zoom 19 from map zoom 16.5 on |
| E09-REQ-07, INV-1 | `core/winter-map.ts:63`, `:76`, `core/winter-area.ts`, `ui/winter-tiles.ts:9` | U`winter-map.test.ts` (seven tests of the outline); B "where the winter map ends there is Fog …", "the notice comes and goes with the place and the zoom", "beyond the border …" | Passed. With the real server no white tile shows at Bargen SH and Chiasso, the northernmost and southernmost corners |
| E09-REQ-08 | `state/maps.ts:16`, `ui/MapInformation.tsx:7` | B "the card of the sources names swisstopo with its link", "offline, stored tiles of OpenTopoMap show …"; `pages.spec.ts` | Passed |
| E09-REQ-14, INV-4 | `platform/gate.ts:32`, `android/…/Servers.kt`, `android/…/Gate.kt`, `ios/App/Servers.swift`, `ios/App/Gate.swift` | U`gate.test.ts` "at most 900 starts in any minute …", "a request that finds no network uses up nothing of the limit"; A`GateTest` and I`GateTests`: the rate, a pause, what slows the map down; A`MapTest` and I`PageTests` "the app says when its limits slow it down" | Passed |
| E09-REQ-15 | `ui/MapView.tsx:71` | B "a choice shows the other map at once …", "the choice is there after a restart …" | Passed: no request to the server of the other map |
| E09-REQ-16 | `android/…/KeptTiles.kt`, `ios/App/KeptTiles.swift` | A`GateTest` "aTileOfTheWinterMapIsFreshFor7Days", "theWinterMapTakesNoRoomFromTheOthers", "onlyAWholeJpegIsATileOfTheWinterMap"; A`OfflineTest` "aTileOfTheWinterMapComesFromTheNetworkAndThenFromTheStorage"; the same on the iPhone | Passed |
| E09-REQ-17 | `android/…/Sunshine.kt`, `ios/App/Services.swift` | A`LoaderTest` and I`LoaderTests` "a region is complete without the winter map"; `pages.spec.ts` for the text | Passed |
| E09-REQ-18 | `ui/MapView.tsx:77` | B "offline, stored tiles of OpenTopoMap show where none of the winter map is stored"; A`OfflineTest` "offlineOpenTopoMapShowsWhereNoTileOfTheWinterMapIsStored" and the same on the iPhone | Passed in the browser; the phones: see pull request 73 |
| E09-REQ-21 | `ui/tiles.ts:22`, `ui/winter-tiles.ts` | B "no pause over 100 ms while the winter map moves, comes and goes", along the eastern edge with new cut tiles in each round | Passed in Chromium |
| INV-5 | `platform/gate.ts`, spec PRIVACY-2 | A`MapTest` "onlyItsServersAreAskedAndTheAppSaysWhoItIs" | Passed |
| INV-7 | One page for all three apps | The builds and the phones' tests | See pull request 73 |
| INV-8 | SPEC.md draft 0.28, AD-4, AD-14, DESIGN.md | A reviewer compared the code with these documents | Nine differences, all in the documents, corrected |

## Review

Level high: four reviewers (Opus), each with one angle: control flow, removed behaviour and callers, tests, and the contract with the spec. After the fixes, a fifth one looked at the final change for gaps. All findings were checked before they were fixed.

- **Where the map ends:** empty rows in the list of inland tiles were read as tile 0, so white tiles of zoom 17 and finer showed at the northernmost and southernmost corners of the country. Fixed, with a test that fails without the fix.
- **The page:** a choice of the map was lost while the system had taken the graphics from the page; a tile that failed while it was cut was never asked for again; the keyboard's focus was lost with the button of the notice; the button of the notice didn't fit with very large text. All fixed, each with a test.
- **The limits:** requests that found no network used up the 900 of a minute, so that the map stood still after the network's return. Fixed on all three platforms.
- **The phones:** they didn't say when their own limit slowed the map down. They do now. The last reviewer found that the iPhone then said so on a slow network, too. Its test failed before the fix and passes after it.
- **GitHub's first round:** two older browser tests expected a page without the third button. Corrected.
- **Rejected:** none.

## Rulings

- The winter map's limits (900 requests in a minute), how long its tiles count as fresh (7 days) and its outline (measured on the server) were decided while the story was built. The epic's notes give the reasons. Q has to confirm them.
- With the largest text on an iPhone SE held upright, `Map layers` stands over the path of the sun. On a phone on its side with 320 pt of height and double text, the information card has room for one line and scrolls. With very large text a notice scrolls, too, and its button can lie below the edge.
- The slowed notice, so far for the website only, now also shows in the phone apps, because this server is the first one whose limit a user can reach there.
- The card `Map` has no switches yet: ski routes and steep slopes come with the next story.
