---
title: "The crosshair shows the height"
ticket: 2
status: done
interactive: true
review: medium
baseline_revision: "40d0e03d97a5a3715495ecabd8818bb8ffc5b723"
---

# Result: The crosshair shows the height

Height at the crosshair and card with the sources on the website, in the Android app and in the iPhone app, version 0.4.0. Built and tested by `.github/workflows/build.yml`, run 51975539777 on commit `7dfaeb6`.

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

The same version carries the icon that Q chose (drawing 131) in place of the placeholders, on the website and in both apps.

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. "Engines" are Chromium, WebKit and Firefox on GitHub (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`).

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-16, INV-2 cases | `app/src/core/terrain.ts:58`, `:92`, `app/src/state/elevation.ts:99` | B`cases.spec.ts`; A`HeightTest` "theApprovedCases"; I`PageTests` "testTheApprovedCases": the page `app/contract/cases.html` runs every `case.toml` with the app's own code | PASS in engines, Android, iPhone: 24 of 24. Wrong calculations on purpose (no half pixel; no interpolation to the south) made cases fail. |
| E01-REQ-16 summits | `app/src/state/altitude.ts:32`, `app/src/ui/App.tsx:36` | B`altitude.spec.ts` "the height of the Jungfrau / Eiger / Finsteraarhorn"; A "theHeightsOfThreeSummits"; I "testTheHeightsOfThreeSummits" | PASS in engines, Android, iPhone |
| E01-REQ-16 same frame | `app/src/state/altitude.ts:32` | B`altitude.spec.ts` "the height changes in the same frame as the coordinates" | PASS in engines |
| E01-REQ-16, BUDGET-4 | `app/src/core/terrain.ts:92` | B`cases.spec.ts`, median of 3 runs | PASS in Chromium, less than 0.1 ms |
| E01-REQ-16, INV-3 | `app/src/work/heights-worker.ts:16` | B`altitude.spec.ts` "the map goes on without a pause while tiles are read" | PASS in engines, at most 100 ms |
| E01-REQ-17, INV-1 | `app/src/state/elevation.ts:99` | B`altitude.spec.ts` "`…` until the height of the new place is there"; U`altitude.test.ts` | PASS in engines, unit |
| E01-REQ-18 | `app/src/core/terrain.ts:44`, `app/src/state/elevation.ts:82` | B`altitude.spec.ts` "… makes the height unknown" (500, 403, hang up, no picture, cut off, 256 px, 20 000 m) and "without its decoder / worker the height is unknown, and it comes back" | PASS in engines |
| E01-REQ-18, NETW-8 | `app/src/state/altitude.ts:27` | B`altitude.spec.ts` "asked for again only after a rest at another place"; I "testAFailedTile…IsNotAskedForAgain" | PASS in engines, iPhone |
| E01-REQ-18, NETW-6 silence | `app/src/platform/gate.ts:21`, `Gate.kt:166`, `Gate.swift:108` | B`altitude.spec.ts` "a server that never answers"; A "aServerThatNeverAnswersMakesTheHeightUnknown"; I`GateTests` "testARequestFailsAfterItsTimeOfSilence" | PASS in engines, Android, iPhone, after 20 s |
| NETW-6 no connection | `Gate.kt:166`, `Gate.swift:108` | A`GateTest` "aServerThatCannotBeReachedFailsAfter10Seconds"; I`GateTests` "testARequestWithoutAConnectionFailsAfter10Seconds" | PASS on Android, iPhone, after 10 s |
| E01-REQ-19 | `app/src/state/elevation.ts:82` | B`altitude.spec.ts` "a tile that is not published is the open sea"; A "aTileThatIsNotPublishedIsTheOpenSea"; I "testATileThatIsNotPublishedIsTheOpenSea" | PASS in engines, Android, iPhone, `0 m` |
| E01-REQ-20, BUDGET-5 | `app/src/core/terrain.ts:58` | B`altitude.spec.ts` "four tiles where four tiles meet"; U`altitude.test.ts` | PASS in engines, unit: 4 requests |
| E01-REQ-12, INV-4 | `app/src/state/elevation.ts:40`, `app/src/platform/gate.ts:21`, `Servers.kt:9`, `Servers.swift:8` | B`altitude.spec.ts` "30 s of quick panning", "a tile that the crosshair has left is dropped"; U`gate.test.ts` on a simulated clock; A "quickPanningAsksOnlyForTheTilesThatTheCrosshairStaysIn", `GateTest` "eachServerHasItsOwnLimit"; I "testQuickPanningStaysWithinTheLimits", `GateTests` "testEachServerHasItsOwnLimit…" | PASS in engines, unit, Android, iPhone |
| E01-REQ-13, E01-REQ-35 | `app/index.html:9`, `Servers.kt:4`, `Servers.swift:35` | B`network.spec.ts`; A "onlyItsServersAreAskedAndTheAppSaysWhoItIs" (until 0.11.0 "onlyTheServersOfTilesAreAskedAndTheAppSaysWhoItIs"); I "testTheMapGetsItsTilesThroughTheShell" | PASS in engines, Android, iPhone |
| E01-REQ-26, NETW-9 | `Gate.kt:174`, `Gate.swift:150`, `app/src/platform/gate.ts` | B`altitude.spec.ts` "a pause of the elevation server holds back its tiles alone"; A the same; I`GateTests` "testNothingIsSentWhileTheServerAsksForAPause" | PASS in engines, Android, iPhone |
| E01-REQ-21 | `app/src/ui/App.tsx`, `app/src/ui/MapInformation.tsx`, `app/src/ui/gestures.ts:80` | B`information.spec.ts` (four tests); A`InformationTest`; I`UITests` "testTheLineOpensTheCardAndATapOutsideClosesIt" | PASS in engines, Android, iPhone |
| E01-REQ-21, VIEW-2 | `MainActivity.kt:122`, `PageScreen.swift:53` | B`information.spec.ts` "each link opens its address in a new tab"; A "aLinkOpensInThePhonesBrowser"; I "testALinkOpensInThePhonesBrowser" | PASS in engines, Android, iPhone. The phone tests catch the address on its way to the browser. |
| E01-REQ-21, VIEW-11 | `app/src/ui/app.css:201`, `:232` | B`information.spec.ts` "the card at …": the four windows of the ticket at 100 and 200 %, 640 × 360, and an iPhone 17 and iPhone SE with their covered edges up to 312 % | PASS in engines |
| E01-REQ-34 look | `app/src/ui/app.css:188`, `:201`, `app/src/ui/look.css` | B`information.spec.ts` "the altitude and the card look as DESIGN.md says", "… can be tapped on 48 × 48 pt and a link on 24 × 24 pt"; pictures of both phones, looked at by me | PASS |
| E01-REQ-34, INV-6 | `app/src/ui/App.tsx:36` | B`information.spec.ts` "the card works with the keyboard, and a screen reader hears it and the altitude"; A "aScreenReaderHearsTheHeight"; I`UITests` find the height as one piece | PASS in engines, Android, iPhone |
| E01-REQ-34 largest text | `app/src/ui/app.css:232` | B`screen.spec.ts` "every text can be read at 200 %"; A and I "the largest text can be read in full" | PASS in engines, Android, iPhone |
| INV-7, INV-8 | One page for all three | The same page file in the website and both apps | PASS |

## Rulings

- Ruling: the height is read at zoom 12 alone - TERR-2 gives this zoom for the height, and coarser tiles are for places without finer data (E03) - none known.
- Ruling: an elevation tile is asked for once the crosshair has needed it for 0.1 s, and the map rests at a location when it has stayed there for 0.1 s - a quick pan then costs the server nothing - the height comes 0.1 s later than it could.
- Ruling: 16 elevation tiles stay in memory, 1 MiB each - enough for a way back over some valleys - one number to change.
- Ruling: the page gets the decoder and hands it to the worker - in Android's web view 124 a worker's own requests don't reach the app, and the height stayed at `…` for ever - none known.
- Ruling: a tap that closes the card closes it at once, and a second tap still makes a double tap - VIEW-13 and VIEW-6 leave it open - none known.
- Ruling: the line of sources takes taps 8 pt above and 21 pt below itself, over the card's empty upper edge - LOOK-5 wants 48 pt, and DESIGN.md puts the card 8 pt below a line of 19 pt - the upper 13 pt of the card close it.
- Ruling: `Longest pause` stands 21 pt below the line in place of 8 pt - for the same reason; it goes at the end of E01 or later - none known.
- Ruling: the card's lines are 24 pt high in place of 20 pt - each link needs 24 pt (LOOK-5) - the card is 16 pt higher than drawn.
- Ruling: in a window without room for two lines of the card above the height, the height stands at the lower right of the crosshair and the card below it; with very large text both give way further down, on a phone on its side the card has the right half - DESIGN.md draws no such window - the places differ from the drawing from about 150 % text on.
- Ruling: `Altitude` before the number is there for screen readers only, and on the iPhone the line has WebKit's own role `text` - VoiceOver would read it in two pieces - the role is in no standard; other browsers pass over it.
- Ruling: the iPhone app takes the server's certificate, or an answer in the last 30 s, for a connection - the system doesn't say when a request has one - a server that is silent for more than 10 s after a longer rest counts as unreachable 10 s early.
- Ruling: a long press on a link shows no preview on the iPhone - it would show the other website inside the app (VIEW-2) - none known.
- Ruling: the icons are the files of the logo thread, unchanged - Q chose them - trade marks are not checked.

## Review

Level: medium, two fresh reviewers (page and the contract with the shells; shells), on commit `162a3ee`. Verdict: 14 findings, all accepted and repaired. The high ones:

- On web view 124 the height never came, because the worker got no decoder there. The page fetches it now.
- On the website a decoder that failed to load once left `…` until the page was opened again. Now the height is `unknown`, and the next tile starts it anew. The new tests "without its decoder / worker …" fail without the repair.
- With large text on an upright iPhone the card had no room left, and at the largest size the line of sources covered the height. The reviewer measured it in Chromium; "the card at …" now covers these sizes.
- Both apps waited 20 s in place of 10 s for a connection to the elevation server.

Rejected findings: none.

Test runs of the whole on GitHub:

1. Run 51967178185 on `162a3ee`: Chromium, WebKit and Android 11 passed. It showed the missing height on web view 124, a height that the screen reader got in two pieces, and iPhone tests that didn't compile. Repaired together with the findings above.
2. Run 51970576425 on `b3e2e00`: Firefox failed in 4 of 103 tests, Android 15 and 17 in one test each. Two faults were in the tests: three Firefox windows covered each other, and a covered window is drawn only every few seconds, so Firefox now runs one window at a time; the server that can't be reached stood at another address than the one asked.
3. Run 51971887710 on `da5abe5`: all passed but one Firefox test, the card at 402 × 874 and 160 %. Firefox doesn't choose the layout anew when only the padding of the measured box changes, so the card lay over the height. The measured box now has the size itself (`.room` in `app/src/ui/app.css`). Reproduced and repaired in Firefox 162 with a small page before the next run.
4. Run 51975539777 on `7dfaeb6`: all passed and published on 2026-12-26 at 17:00 UTC. The published website showed 4149 m on the Jungfrau (Chromium, a window like a phone); the published Android app is version 0.4.0 with the same key as before.

Coverage gaps: no real iPhone, and no real phone but Q's. TalkBack and VoiceOver themselves are not tried; the tests read what the system hands to them. The certificate as a sign of a connection has no test on the iPhone, because the tests' server has none. At the largest text of the iPhone the line of sources still covers the crosshair, as in story 1.
