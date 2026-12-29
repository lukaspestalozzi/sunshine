---
title: "The map shows where I am"
ticket: 1
status: done
interactive: true
review: medium
baseline_revision: "2ff96d2"
---

# Result: The map shows where I am

Under the switch for sun and shade stands the location button. One tap brings the place where the user stands under the crosshair, and a red dot with a circle shows it on the map. The position comes from the phone or the browser itself and is told to no server. Story 2 was built with it, and both are in version 0.13.0 (Q, 29 December 2026: "all a").

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. Paths of code are below `app/src/`, unless they start otherwise. "Engines" are Chromium, WebKit and Firefox (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`). Where no file is named, B is `my-location.spec.ts`, U `my-location.test.ts` and A `LocationTest`. All positions are made up by the tests. On the phones they come through the phone's own location service.

Published on 29 December 2026 at 12:38 UTC as version 0.13.0 by [run 52515812937](https://github.com/lukaspestalozzi/sunshine/actions/runs/52515812937) (commit `7aa7171`). In that run: 492 unit tests, 707 tests in each of the three engines, and 116 tests on each of the three Android phones, of which each phone skipped one or two that need another Android. The files behind both links are byte for byte those that the run tested.

The iPhone and iPad tests ran on GitHub's simulators after the publication. Of the 109 tests in run 52515812937, 106 passed, one was skipped and two failed, both because the test didn't swipe far enough in the iPhone's settings. After that correction every location test passed in [run 52525396154](https://github.com/lukaspestalozzi/sunshine/actions/runs/52525396154). One test in each of its two complete attempts failed, a different one each time, and passed in the other attempt: a tap on `Back` in the turned settings had no effect once (cause unknown), and the helper that swipes through the iPhone's settings asked about a row that was just being made. The helper is corrected.

Version 0.13.1 (commit `b5b86a8`, published at 14:10 UTC by the same run, files compared) removed a square shadow that iPhones drew around the knob of the time slider. Q accepted 0.13.0 at 13:34 UTC ("0.13.0 works").

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E06-REQ-01, E06-REQ-02, E06-REQ-33, INV-6 | `ui/LocationButton.tsx:9`, `ui/app.css:402` | B "it looks as DESIGN.md says in each state, and says it in words", "beside the ones for offline and the overlay at …"; `information.spec.ts` and `debug.spec.ts` the order of the Tab key; a measurement of the button in 116 windows and sizes of text; pictures of both phones | Passed in the three engines; iPhone as said above. In the measurement, the button was clear of the ridge and the path of the sun everywhere. With the largest text it touches the time of the sun in the evening (see "Rulings") |
| E06-REQ-03, E06-REQ-09 | `state/my-location.ts:99`, `:138`, `:221` | B "a tap goes to a known position with the next frame, and nothing else changes"; A "theFirstTapAsksAndGoesThere"; I`LocationUITests` "testTheFirstTapAsksAndGoesThere" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-04, E06-REQ-12 | `state/my-location.ts:121`, `:203` | B "with the keyboard alone, it waits, and the map goes there by itself", "the browser allows it …: the tap goes on, and the dot stays"; the phone tests of E06-REQ-03 | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-05 | `state/my-location.ts:216` | B "the map corrects itself from a rough to an exact position, and then stays"; U "corrects itself for 30 s after the first move, not after the last one", "a rough position that was known before the tap is corrected, too"; A "startsWhereTheUserIs" | Passed in the three engines and on the three Android phones |
| E06-REQ-06 | `state/my-location.ts:81`, `ui/gestures.ts` | B "… ends the waiting and the correction, and the map stays with the user" (a drag, a pinch, a tap, a double tap, the wheel, a chosen place), "while a tap on the map waits for a second one, the last of tap, position and button counts" | Passed in the three engines |
| E06-REQ-07 | `state/my-location.ts:83` | B "a page over the map and the background end the waiting …", "beside the settings on a wide window it goes on waiting"; U "a page over the map ends the waiting also while the question is open"; A "positionsComeOnlyWhileTheMapIsInFront", "aSwitchedOffLocationIsSaid" | Passed in the three engines and on the three Android phones |
| E06-REQ-08 | `state/my-location.ts:225` | B "a launch opens the last view, waits, goes there and corrects itself"; U "corrects itself …" at zoom 6, 10.9, 11, 14 and 17; A "theFirstTapAsksAndGoesThere" | Passed in the three engines and on the three Android phones |
| E06-REQ-10 | `state/my-location.ts:99`, `:108` | B "nobody is asked without a tap"; the phone tests of E06-REQ-03 | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-11 | `android/app/src/main/AndroidManifest.xml:6`, `ios/project.yml:35` | A "theAppWantsNoOtherAccessToTheLocation"; I`LocatorTests` "testWhatTheAppDeclares" | Passed on the three Android phones; iPhone as said above |
| E06-REQ-13 | `platform/geolocation.ts:68`, `android/…/Locator.kt:86`, `ios/App/Locator.swift:47` | B "a refusal shows nothing, the next tap says so, and there is no way to settings", "a refusal from an earlier visit counts as one for good", "a dialog that was only closed comes again", "a browser that refuses by itself, but still says that it would ask"; A "aRefusalForGoodLeadsToTheSettings"; I`LocationUITests` "testARefusalLeadsToTheSettings" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-14 | `android/…/MainActivity.kt:163`, `ios/App/Locator.swift:73` | A "aSwitchedOffLocationIsSaid"; B "its action opens the settings of the app or of the location, and closes it"; I`LocatorTests` "testTheSwitchOfTheIPhone" | Passed in the three engines and on the three Android phones; iPhone as said above. The iPhone's test puts the answer "switched off" into the app, because the simulator can't switch the location off |
| E06-REQ-15 | `state/my-location.ts:231` | B "a browser without a position says so after a tap, and never by itself" | Passed in the three engines |
| E06-REQ-16 | `state/my-location.ts:149` | A "theApproximateLocationIsSaidAtEveryTap"; B "it asks, watches while the map is visible, and goes to the approximate position"; I`LocationUITests` "testTheApproximateLocationIsSaidAtEveryTap" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-17 | `state/my-location.ts:92` | B "withdrawn while the map is visible, and while the button waits, it says nothing"; `android/restarts.sh` | Passed in the three engines and on the three Android phones |
| E06-REQ-18, INV-6 | `ui/Notice.tsx:19`, `state/my-location.ts:167` | B "the newer one takes the place of the older, blocks nothing, and is gone after 8 s", "with a screen reader it stays until the user acts", "the same one again within 8 s is a new one, too"; A "aScreenReaderHasTimeForTheNotice" | Passed in the three engines and on the three Android phones |
| E06-REQ-19, E06-REQ-23 | `ui/position-layer.ts:57`, `ui/MapView.tsx:70` | B "access from an earlier visit shows it without a tap …", "it lies over sun and shade, under the crosshair, and moves with the map", "when the system takes the graphics from the page, it is there again"; the phone tests of E06-REQ-03 | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-20, INV-1 | `core/map.ts:89`, `state/my-location.ts:208` | B "an accuracy of … m" (5, 200, 2000 and 50 000); A "theRealPlaceLiesWithinTheCircleOfTheApproximateLocation" (20 places in the mountains) | Passed in the three engines and on the three Android phones. The real places were 386 to 1786 m away from the approximate ones, and the circle has a radius of about 5.4 km there |
| E06-REQ-21 | `state/my-location.ts:237` | B "old after 30 s without a position, but a device that answers when asked keeps it fresh", "after the background it is old until a new position comes"; A "positionsComeOnlyWhileTheMapIsInFront" | Passed in the three engines and on the three Android phones |
| E06-REQ-22 | `state/my-location.ts:212`, `android/…/Locator.kt:92`, `ios/App/Locator.swift:57` | B the same as for E06-REQ-21; U "a device that gives a position only when asked keeps the dot fresh"; I`LocatorTests` "testPositionsComeOnlyWhileThePageWantsThemAndTheAppIsInFront" | Passed in the three engines; iPhone as said above. No test on an Android phone shows that a phone at rest answers |
| E06-REQ-24 | `state/my-location.ts:75`, `android/…/Locator.kt:98`, `ios/App/Locator.swift:64` | B "a page over the map and the background end the waiting, and the browser is asked for nothing then"; U "counts at most one position a second, and the last one in the end"; A "positionsComeOnlyWhileTheMapIsInFront"; I`LocatorTests` as for E06-REQ-22 | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-25, E06-REQ-26 | `platform/geolocation.ts:5`, `android/…/Locator.kt:114` | A "thePhoneItselfSaysWhereItIs": a position in flight mode, on images without Google Play services; I`LocatorTests` as for E06-REQ-22 | Passed on the three Android phones; iPhone as said above |
| E06-REQ-31, INV-5 | `platform/shell.ts:252`, `state/kept.ts` | B "the position is told to nobody, and kept only as the last view after a tap"; A "thePositionStaysOnThePhone" (every request, every file of the app and the phone's log) | Passed in the three engines and on the three Android phones. There is no such test on the iPhone |
| E06-REQ-34, INV-3 | `ui/position-layer.ts:73` | B "no pause of more than 100 ms while positions arrive and the map and the sun are dragged" | Passed in the three engines |
| The stories before work as before | | All tests of E01 to E05 | Passed in the three engines and on the three Android phones; iPhone as said above |

## Rulings

- Ruling: with approximate access, a position counts until it is 10 minutes old on Android and 15 on the iPhone, and a tap takes the known one again - a phone gives a new approximate position only that often, and a tap would otherwise wait for minutes - a user who drives sees the approximate place of some minutes ago.
- Ruling: the app asks the device again once, 10 s after the last new position, and then leaves it alone - asking again and again could disturb its search - none known.
- Ruling: a position that the device only repeats is no new one, so the dot turns grey 30 s after the last real one - before, a phone that had lost its satellites kept the dot red for up to 50 s - none.
- Ruling: on a phone on its side with large text, the button stands under the pill - beside the switch it would cover the crosshair - DESIGN.md says so since `106bca1`.
- Ruling: with the largest text of the phones (312 %) and at 200 % in a window of 390 × 480 pt, the button lies over the time at the sun in the evening - there is no free place left, and the panel says the time, too - the same time can't be read at the sun there.
- Ruling: at 200 % on an upright phone, the notice of the location and the one for offline cover the crosshair together for 8 s - both must show (E06-REQ-18), and neither blocks the map - the crosshair can't be seen that long.

## Findings

- When a user closes Android's dialog with the Back key twice, Android counts this as a refusal for good. The app can't tell the two apart, and the next tap leads to the settings.
- On an Android phone that was restored from a backup, with "don't ask again" from before, the first tap shows nothing. The second one leads to the settings.
- Android 17 may put an approximate position farther away than the 0.04° of the older versions. It reports that as the accuracy, and the circle is never smaller than the reported accuracy.
- The images of the simulated phones have no Settings app. The tests there note which page of the settings the app has asked for, and don't open it.
- The simulated iPhone shows its question without the switch for the approximate location, and opens its settings at their first page instead of the app's own. The tests go to the app's page by hand. So it isn't shown that `Settings` leads right to it on an iPhone. Apple documents the address for that.

## Review

Level: medium. Two fresh reviewers (page and website; the phone apps and their contract with the page) read both stories as one. Verdict: nothing that loses data, tells anybody the position or moves the map against the user in everyday use. All findings below were confirmed in the code and repaired in `daf9083`:

1. A phone that had lost its position and only repeated the last one kept the dot red for up to 50 s instead of 30 s.
2. The app asked the device again and again while it searched, which can keep a phone from ever finding its position.
3. A single tap on the map ended the waiting only 300 ms later. A position or a tap on the button in between did the wrong thing.
4. A page over the map didn't end the waiting while the question for access was open.
5. A refusal in the browser's dialog counted as one for good when an earlier dialog had only been closed.
6. On Android, an approximate position that was 10 to 15 minutes old counted, although the phone gives a new one by then.
7. The same notice twice in a row wasn't read out again by a screen reader.
8. A browser's "no position" ended the waiting, but not the correction.

NOT VERIFIED: a real phone outdoors (Q's try), a real iPhone, and the exact wording and order of the dialogs on phones of other makers.

## Trials on every device

Two full runs before the publishing one published nothing:

- [Run 52501672927](https://github.com/lukaspestalozzi/sunshine/actions/runs/52501672927) (`106bca1`): nearly all location tests on the phones ended because the folder for their pictures was missing. Android deletes it together with the app's data before each of these tests. A test from E02 still expected `Alps overview` as the second choice of `Start at`. In Firefox, one test took the colour of the dot from a picture that was a few frames older than the page. The run was stopped when the corrections from the review were pushed.
- [Run 52509180035](https://github.com/lukaspestalozzi/sunshine/actions/runs/52509180035) (`daf9083`): all tests of the website and all older tests on the phones passed. Android 15 stopped in the location tests after 30 minutes: the tests waited for the app to come to rest, and on that slow phone it never does while the button pulses. Four more were wrong in the way they measured, among them one that looked for the dot under the crosshair's own black point. GitHub had no Mac for this run.

All of these were faults of the tests. The app that was published is the one of `daf9083`.

`android/restarts.sh` made a real backup on each of the three phones, deleted the app's data and restored them. Then it gave the app access, let it go to the phone's position, took the access away and started the app again: the map opened at the last view without a notice, and the next tap asked.
