---
title: "Searches are remembered"
ticket: 2
status: done
interactive: true
review: medium
baseline_revision: "8baf8e9"
---

# Result: Searches are remembered

The app keeps what Photon has answered, on the device only. The search opens with the last five places and texts, and a known place is there with its first letter, also without a connection. The settings say how long an answer counts as fresh, and clear everything. Built and published together with story 1 as version 0.12.0. The runs on GitHub are in [the result of story 1](story-a-search-finds-the-place-result.md).

## Verification & AC Proof

Paths and runs as in the result of story 1.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E05-REQ-07, E05-REQ-24, E05-REQ-30 | `state/places.ts:90`, `:120`, `state/search.ts:160` | B`remembered.spec.ts` "after a restart, a place that was found is there with the first letters", "a place is saved once, as the last answer has it"; U`search.test.ts` "a place that was found is there at once"; U`places.test.ts` the matching by words, accents and distance; A`SearchTest` "whatWasFoundIsThereAfterARestartAndWithoutANetwork"; I`PageTests` the same | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-07, E05-REQ-10, E05-REQ-11 | `state/search.ts:69`, `:88` | B`remembered.spec.ts` "offline, the saved places show for one letter, too"; the phone tests above | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-05 | `state/search.ts:39` | B`search.spec.ts` "another size of the window keeps the text and its list, and asks for nothing"; A`SearchTest` "theKeyboardGoesFirstAndTheTurnedPhoneKeepsTheList" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-25, INV-4 | `state/search.ts:199` | B`remembered.spec.ts` "a saved answer is used again after a restart, as long as the setting says"; U`search.test.ts` "a kept answer is used while it is young enough, for the same text and area", "an empty answer is kept, too, and one whose places are gone is asked for again" | Passed in the three engines |
| E05-REQ-26 | `platform/shelves.ts:56`, `android/…/Shelves.kt:40`, `ios/App/Shelves.swift:37`, `state/places.ts:104` | B`remembered.spec.ts` "beyond 20 000 answers, the oldest one goes"; U`places.test.ts` "beyond the limit, the ones that came longest ago go"; A`ShelvesTest` and I`ShelvesTests` "atMost20000PlacesAndAnswersStay" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-27, E05-REQ-28, E05-REQ-29 | `state/search.ts:149`, `:232`, `ui/SearchPage.tsx:94` | B`remembered.spec.ts` "`Recent` shows the last places and texts, also after a restart", "when the system has ended a phone app, the search opens empty, and nothing was recorded"; U`search.test.ts` "the five newest entries, each once", "a recent place is gone to, and a recent text is searched"; A`SearchTest` | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-30, STATE-4 | `state/places.ts:65`, `state/search.ts:239`, `platform/shelves.ts:32` | B`remembered.spec.ts` "in a browser that … the search works without saving", "a damaged row costs that row alone, and what the website before this one stored stays"; U`search.test.ts` "what is damaged is left out, and the rest stays", "a storage that never answers holds nothing up"; A`ShelvesTest` "aDamagedFileBeginsAnew", "damageInTheMiddleStopsNothing", "aStorageThatCannotBeWrittenKeepsNothing"; I`ShelvesTests` "testADamagedFileBeginsAnew", "testAStorageThatCannotBeWrittenKeepsNothing" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-31 | `android/…/AndroidManifest.xml`, `ios/App/Services.swift` | `android/restarts.sh`: a real backup of the Android app, everything deleted, then restored; I`ShelvesTests` "testBackupsLeaveTheFolderOut" | Passed on Android 10, 15 and 17: "Restored: the settings, and no place"; iPhone as said in the result of story 1 |
| E05-REQ-32, E05-REQ-12 | `ui/Settings.tsx:60`, `state/settings.ts:13` | B`remembered.spec.ts` "`Reuse searches for` offers its five values, and a wrong one becomes the default"; U`settings.test.ts` "the settings of 0.11.0 stay, and `Reuse searches for` begins with its default"; A`SearchTest` "theSettingsOfTheSearch" | Passed in the three engines and on the three Android phones |
| E05-REQ-33 | `state/search.ts:130`, `ui/Settings.tsx:140` | B`remembered.spec.ts` "`Clear saved places` leaves nothing, after a restart as well", "two tabs of the website don't block each other", "a storage that fails says so, and what was there stays"; A`ShelvesTest` "clearingRemovesEverythingWithItsFile", "clearingThatFailsSaysSoAndLeavesEverything"; I`ShelvesTests` the same two | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-37 | `ui/app.css:1184`, `ui/Settings.tsx:60` | B`search.spec.ts`, B`settings.spec.ts` and B`pages.spec.ts` the pages in all windows and sizes of text; A`SearchTest` "theLargestTextCanBeReadInFull" | Passed in the three engines and on the three Android phones; the pictures of the pages were looked at |
| E05-REQ-39, INV-3 | `platform/shelves.ts:45`, `state/search.ts:160`, `state/places.ts:120` | B`remembered.spec.ts` "with 20 000 saved places, each letter has its list within 100 ms"; A`SearchTest` "with20000SavedPlacesEachLetterHasItsListAtOnce"; U`search.test.ts` "20 000 kept places are read in pieces, and what is found meanwhile stays" | Passed. On the Android phones, the slowest letter took 5 to 37 ms and the longest pause was 16 to 33 ms (limit 100 ms each) |

## Rulings

- Ruling: a storage that doesn't answer within half a second is passed over, and Photon is asked - the ticket forbids that a slow storage holds up the typing - at worst one request more than needed.
- Ruling: when another tab of the website keeps the storage busy, `Clear saved places` gives up after 5 s and says that it failed - a button that never answers would be worse - the user taps again.
- Ruling: a place that is chosen under `Recent` keeps the words it was first saved with there - the list then looks the same as before the tap - a changed name shows once the place is found anew.

## Findings

- Android makes no backup of an app that was stopped by force. The test therefore makes it while the app is in the background.
- With 20 000 saved places, Firefox handed them to the page in one piece and stood still for 50 ms while it did, once for 102 ms on GitHub (limit 100 ms, INV-3). The website now asks for 1000 at a time. In Firefox the longest pause then was 17 to 34 ms on the same computer, in Chromium 17 ms and in WebKit 25 to 29 ms.
