---
title: "A search finds the place"
ticket: 1
status: done
interactive: true
review: medium
baseline_revision: "8baf8e9"
---

# Result: A search finds the place

The pill at the top opens the search. Photon answers a name, and typed coordinates are understood without it. A tap on an entry shows the place under the crosshair, at a zoom at which sun and shade can be seen. Story 2 was built with it, and both are in version 0.12.0 (Q, 28 December 2026: "All a) go ahead").

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. Paths of code are below `app/src/`, unless they start otherwise. "Engines" are Chromium, WebKit and Firefox (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`). Photon's answers in all of them are recorded or made up.

Published on 28 December 2026 at 22:04 UTC as version 0.12.0 by [run 52383480027](https://github.com/lukaspestalozzi/sunshine/actions/runs/52383480027) (commit `d122df6`). In that run: 427 unit tests, 656 tests in each of the three engines, and 104 tests on each of the three Android phones, of which each phone skipped one that needs another Android. Two of the seven phone jobs passed only when they were repeated (see "Trials on every device"). The files behind both links are byte for byte those that the run tested.

The iPhone and the iPad passed the same app two hours later, in [run 52405924113](https://github.com/lukaspestalozzi/sunshine/actions/runs/52405924113) (commit `47c229c`, the same code of the app): 99 tests, and one that this iPhone skips. In an earlier run, `testWhatWasFoundIsThereAfterARestartAndWithoutANetwork` had failed because of two mistakes in the test (corrected in `a6c8c06`). The red jobs in that run are a trial of the Android tests that was set up wrongly.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E05-REQ-01, INV-6 | `ui/App.tsx:72`, `:123`, `:207` | B`search.spec.ts` "the pill opens an empty field, and still reads the coordinates"; A`SearchTest` "aPlaceIsFoundWithTheKeyboardAndThenLiesUnderTheCrosshair"; I`SearchUITests` the same | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-02, E05-REQ-38 | `ui/App.tsx:62`, `ui/SearchPage.tsx:31`, `ui/ground.ts:83` | B`search.spec.ts` "at … the pill grows to a card over a map that can be used" (840 × 600 and 1280 × 800), "the line to the sun ends before the open search, and nowhere else before it", "of the settings and the search only one is open, and one step leads back to the map" | Passed in the three engines |
| E05-REQ-03 | `state/trail.ts`, `ui/App.tsx:207` | B`search.spec.ts` "… shows the map as it was at …" (arrow, Escape, the browser's Back, on a narrow and a wide window); A`SearchTest` "theKeyboardGoesFirstAndTheTurnedPhoneKeepsTheList"; I`SearchUITests` "testTheTurnedPhoneKeepsTheListAndTheSwipeLeadsToTheMap" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-04 | `ui/SearchPage.tsx:82` | B`search.spec.ts` "`Clear` empties the field, and is there only while there is text" | Passed in the three engines |
| E05-REQ-05 | `state/search.ts:39` | B`search.spec.ts` "another size of the window keeps the text and its list, and asks for nothing"; the phone tests of E05-REQ-03 | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-06 | `state/trail.ts:35`, `state/search.ts:141` | B`remembered.spec.ts` "when the system has ended a phone app, the search opens empty, and nothing was recorded"; A`SearchTest` "aReturnAfterAndroidHasEndedTheAppOpensAnEmptySearch" | Passed in the three engines and on the three Android phones |
| E05-REQ-08, E05-REQ-14, E05-REQ-34 | `state/search.ts:84`, `state/places.ts:24` | B`search.spec.ts` "one request after a pause, with nothing but the four things" (in a browser set to German), "Enter asks without the pause"; U`search.test.ts` "one request after a pause, for the text as it is kept and a rounded place"; A`GateTest` "aSearchSendsTheQuestionAsItIs" and `SearchTest`; I`GateTests` "testASearchSendsTheQuestionAsItIs", `SearchUITests` on an iPhone set to French | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-09, E05-REQ-35, INV-4 | `state/search.ts:88`, `platform/gate.ts:31`, `android/…/Photon.kt`, `ios/App/Photon.swift` | B`search.spec.ts` "ten letters bring one request at a time, and never an old answer"; U`gate.test.ts` "search: one request in progress, 1 start in any second, 10 in any 10 s and 120 in any hour"; A`GateTest` and I`GateTests` "searchesGoOneByOne" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-35 | `platform/gate.ts:150`, `:200` | B`search.spec.ts` "… is a failed request" (429 with and without `Retry-After`, 503, too slow, no JSON); U`gate.test.ts` "an answer of the search has 10 s until it is complete"; A`GateTest` and I`GateTests` "aSearchWithoutAWholeAnswerFails", "aSearchWaitsForTheEndOfThePauseThatPhotonAsksFor" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-10, E05-REQ-11, E05-REQ-12, E05-REQ-36 | `state/search.ts:69`, `:73`, `:88` | B`search.spec.ts` "the page says what goes on, and asks again with the network"; U`search.test.ts` "a failure is said, and asked again when the network returns"; A`SearchTest` "whatWasFoundIsThereAfterARestartAndWithoutANetwork" | Passed in the three engines and on the three Android phones |
| E05-REQ-13, E05-REQ-15, E05-REQ-16 | `state/places.ts:30`, `:79`, `ui/texts.ts:80` | U`places.test.ts` (recorded answers for `lau`, `oeschinensee` and others; streets, addresses, places without a name, off the map, more than 10); B`search.spec.ts` "the list for `lau`, in Photon's order, with its source", "a street, a house without a name, and a place that the map doesn't show" | Passed in the three engines |
| E05-REQ-13, INV-2 | `core/map.ts:53`, `ui/texts.ts:80` | `ref-80`: B`cases.spec.ts`, A`HeightTest` "theApprovedCases", I`PageTests` "testTheApprovedCases"; U`texts.test.ts` the distances of 4, 995, 9949, 9950 and 15 500 m | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-17, E05-REQ-18 | `ui/SearchPage.tsx:111`, `ui/Sources.tsx:14` | B`search.spec.ts` "the list for `lau` …", "`Sources and licences` names the search" | Passed in the three engines |
| E05-REQ-19, E05-REQ-20, INV-2 | `core/coordinates.ts:101`, `state/search.ts:64` | `ref-74`, `ref-75`, `ref-78` and `ref-79`: the tests of the approved cases; U`coordinates.test.ts` (every format, sign, letter and mark; numbers outside the bounds; the grid there and back to within 5 m); B`search.spec.ts` "typed coordinates are one entry, without a request, and lead there" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-21, E05-REQ-23 | `state/search.ts:119`, `ui/SearchPage.tsx:36`, `ui/motion.ts:21` | B`search.spec.ts` "a choice shows the place at once, with the same time and switch"; the phone tests of E05-REQ-01 | Passed in the three engines and on the three Android phones; iPhone as said above |
| E05-REQ-22 | `state/search.ts:219`, `core/map.ts:98` | U`search.test.ts` "a place without an extent, or with a small one, keeps the zoom within 13 to 17", "a large place is seen as a whole, but never from farther out than zoom 12"; U`map.test.ts`; B`search.spec.ts` "a large place is seen from zoom 12" | Passed in the three engines |
| E05-REQ-37, INV-6 | `ui/app.css:1184`, `platform/keyboard.ts:7` | B`search.spec.ts` "the search at … and … %, also above the keyboard", "the pill at … shows … whole"; B`remembered.spec.ts` "in a phone app, the list ends above the keyboard, as the phone or the web view says it"; A`SearchTest` and I`SearchUITests` "theLargestTextCanBeReadInFull" | Passed in the three engines and on the three Android phones; the pictures of the pages were looked at |
| E05-REQ-40 | `ui/MapView.tsx:78` | B`search.spec.ts` "the map reaches the last column of pixels" (2.625 pixels per pt) | Passed in the three engines |
| The stories before work as before | | All tests of E01 to E04 | Passed in the three engines and on the three Android phones; iPhone as said above |

## Rulings

- Ruling: on the website, the button `Search places` is one more stop for the Tab key before the others - the pill was no button before, and E05-REQ-01 makes it one - none.
- Ruling: the entries of one answer that are the same place within 500 m under the same name are one - Photon gives a hotel that is also a restaurant twice, and a hamlet with its signpost - two places with one name less than 500 m apart show once.
- Ruling: after the keyboard's own key for searching, the keyboard goes down on a phone - it covers half of the list, and the user is done typing - one more tap to go on typing.

## Findings

- While the search was closed, its page still counted as a box that covers the map. The line to the sun then found no free place and was missing at every size. The tests of E03 found it before anything was published (repaired in `e0cb907`, with a test of its own).
- At every start of the Android app, its web view asked a server of Google how to fill in the form of the search. It sends the shape of the form for that, never the typed text. The app must ask no other server (NETW-7, PRIVACY-2). A test of E01 that looks at the app's connections found it on the first full run, before anything was published. Web views leave a form alone whose address ends in `/search`, so the form has this address now, although it is never sent. The rule is the same in the sources of web view 124, of 149 and of today's newest. The test now types and chooses a place, too.
- Photon can't be reached from the machine on which the app is built. Its answers in the tests were recorded with another tool. Q's phone is the first to ask the real server from the app.
- On the iPhone, the page's requests for tiles, searches and shelves are recognised by their address. The tests' own pages lie one folder deeper than the app's, and got no answer there. The app itself wasn't affected.
- When the Android app dropped a request, it started the next one a moment before it stopped the dropped one. So a sixth request could be on its way to the elevation server, where five are allowed (NETW-4). The order is as old as the app (`f79e50f`). A test of E01 counted six in the second full run, on one phone. With the moment between the two steps stretched to 0.7 s on a simulated phone, six were on their way at the same time in the old order and five in the new one. At its natural length, 240 drops in four tries didn't show it here, so there is no test for it alone. The one that found it stays the guard.
- Without a language in the request, Photon goes by the browser's own. Browsers and iPhones send one and Android doesn't, so the same search would give other names there. `lang=default` gives the names of the place everywhere (Q's choice 1a).

## Review

Level: medium. Two fresh reviewers (search and page; the phone apps and their contract with the page) read both stories as one. Verdict: nothing that loses data, tells anybody anything or breaks a limit of a server. All findings were confirmed in the code and repaired:

1. On a tablet or in a wide window, the keyboard covered the lower end of the list, which couldn't be scrolled above it. The test had left the keyboard out for wide windows.
2. With reduced motion, the wide search still grew and shrank for 200 ms.
3. When the user left the settings before a clearing had ended, its message stood there at the next visit.
4. Escape on the map alone was taken from the browser, which may need it to leave its full screen.
5. The iPhone app never gave back the memory of a request that it had sent, with the tile in it. This came with the new storage (`84bb61b`) and was never published.

NOT VERIFIED: a real tablet with its keyboard. The test covers half of the window in place of it.

## Trials on every device

Four full runs before the publishing one published nothing, and the fifth published only after two of its jobs were repeated:

- [Run 52356282285](https://github.com/lukaspestalozzi/sunshine/actions/runs/52356282285) (`e0cb907`): Android's web view asked a server of Google about the form of the search. All tests of the website had passed.
- [Run 52363990200](https://github.com/lukaspestalozzi/sunshine/actions/runs/52363990200) (`eea0dbe`): six requests at once on Android 15. Everything else passed. GitHub had no Mac for this run.
- [Run 52374976169](https://github.com/lukaspestalozzi/sunshine/actions/runs/52374976169) (`b7d6493`): the test of reduced motion looked for a motion of 200 ms while it went on, and came too late in Chromium and WebKit. It now counts the motions that begin.
- [Run 52377225725](https://github.com/lukaspestalozzi/sunshine/actions/runs/52377225725) (`8be1fa6`): in WebKit, the test of the Enter key measured 269 ms from the key to the request, where it allowed 250 ms. Most of that was the way from the browser to the test. In Firefox, reading 20 000 saved places stopped the page for 102 ms (see the findings of story 2). On Android 10, a test moved the second of two sliders, because the first one was still missing while its page slid in.
- [Run 52383480027](https://github.com/lukaspestalozzi/sunshine/actions/runs/52383480027) (`d122df6`): on Android 10 and on Android 17, one test each looked for a control the way a screen reader does and didn't find it for 60 s: the second slider of `Custom resolution`, and `Clear saved places`. Everything else passed. Both jobs passed when they were repeated, and the run published.

The last one was a fault of the tests. Two earlier failures were the same (Android 17 in the first run, Android 10 in the fourth). It was only seen with web view 149, which is on both phones, and never with 124. Read in its sources: it remembers which boxes have no controls inside, and only forgets this when the page changes after something has asked it for its controls. The tests asked for the first time after a page was opened or a dialog was closed, and then a few boxes stayed empty. [A trial](https://github.com/lukaspestalozzi/sunshine/actions/runs/52401239515) started the app 378 times on both phones: 21 of 188 starts missed a control, and 0 of 190 when the page was read once right after the start, as TalkBack does when it is on. The tests now do the same (`9df6241`). Afterwards, the two tests that had failed [passed 43 times each](https://github.com/lukaspestalozzi/sunshine/actions/runs/52414484720), and the other eleven that read the page this way 11 times each. The app wasn't changed, and a finger was never affected. NOT VERIFIED: TalkBack on a real phone, and what it finds when it is turned on while the app is already open. When such a test fails again, it says which controls there are and how many children each has (`e31e553`).

After the fourth run, every new test that measures time was looked at. Six of them depended on how fast the computer is. They now go by the page's own clock, or by what the page shows while Photon doesn't answer. All tests of the search then passed in Chromium and WebKit with three browsers and six busy programs on four processor cores.
