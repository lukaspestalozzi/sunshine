---
title: "Settings change how Sunshine shows things"
ticket: 1
status: built
interactive: true
review: medium
baseline_revision: "cae47d457b9982e618babfdb7087253654698985"
---

# Result: Settings change how Sunshine shows things

The button `Settings` opens Sunshine's first page. The format of the coordinates, the screen that stays on and the view at the start can be chosen there, take effect at once and stay from start to start. A second page names the sources and the licences. Published as 0.6.0, and as 0.6.1 with two repairs (run 4 below). Built, tested and published by `.github/workflows/build.yml`, run 52148487170.

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. "Engines" are Chromium, WebKit and Firefox (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`), "restarts" the script `android/restarts.sh`, which ends the whole app from outside.

The results are those of run 52148487170 for the unit tests (121), the browsers (223 tests in each) and Android (55 tests on each phone; the one for the status bar is skipped on Android 15 and 17, whose simulated phones have none). Those of the iPhone are from run 52142094482 with 0.6.0 (39 tests of the shell and 16 on the screen; the one for the iPad is skipped there). On the iPad the test of the swipe beside the panel passed in that run, too; the one of the start failed there and showed the first fault under run 4, and its result with 0.6.1 is still open.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E02-REQ-01, E02-REQ-07, E02-REQ-17 | `app/src/ui/App.tsx:48`, `app/src/ui/Settings.tsx:14` | B`pages.spec.ts` "`Settings` opens the page with the entries of CFG-1 and their values"; A`SettingsTest` "aScreenReaderFindsItsWay"; I`SettingsUITests` | PASS: browsers, Android, iPhone |
| E02-REQ-02, INV-3 | `app/src/ui/app.css:503`, `:534` | B`pages.spec.ts` "at … a page fills the window", "at … the map stays usable beside the page", "beside the panel, the button on the map leads to the settings …" | PASS: browsers |
| E02-REQ-03, ANDROID-3, APPLE-3, SITE-3, SITE-4 | `app/src/state/trail.ts:12`, `app/src/platform/website.ts:38`, `app/src/platform/shell.ts:95`, `MainActivity.kt:113`, `PageScreen.swift:95` | B`pages.spec.ts` "… leads up one level at …" (arrow, browser's back, Escape), "… closes the dialog and changes nothing", "going back quickly doesn’t leave the website", "the browser’s forward button …"; A "backLeadsUpOneLevelAtATimeAndThenOutOfTheApp"; I "testTheSwipeFromTheLeftEdgeLeadsUpOneLevelAtATime"; restarts | PASS: browsers, Android, iPhone, restarts |
| E02-REQ-04 | `app/src/platform/shell.ts:113`, `PageScreen.swift:95` | B`pages.spec.ts` "the map is as it was left, with its zoom and the open card"; B`shell.spec.ts`; I "testTheSwipeBesideThePanelLeavesTheMapAsItIs" on an iPad | PASS: browsers, iPad |
| E02-REQ-05, VIEW-4, AD-11 | `app/src/state/kept.ts:21`, `app/src/state/trail.ts:20` | B`pages.spec.ts` "a new shape of the window keeps the page, its place and the dialog"; A "aReturnRestoresThePageAndTheDialog", "theTurnedPhoneShowsTheSamePageAndTheSameDialog"; I "testAfterIOSEndedTheAppTheDialogIsOpenAgain", "testTheTurnedPhoneShowsTheSameDialogAndTheSamePage", `PageTests` "testAReturnRestoresTheDialog…"; restarts | PASS: browsers, Android, iPhone, restarts |
| E02-REQ-06, LOOK-4, BUDGET-3 | `app/src/ui/app.css:516`, `:528` | B`pages.spec.ts` "a page is there within 300 ms and can be used at once, without motion where the user wants none" | PASS: browsers |
| E02-REQ-27, INV-6, LOOK-5 | `app/src/ui/app.css:503` to the end, `app/src/ui/Page.tsx:17`, `app/src/ui/Choice.tsx:15` | B`pages.spec.ts` "page, switch and dialog look as DESIGN.md says", "at … every control has 48 pt, and nothing is cut off", "everything can be done with the keyboard …", "no control hides under the header …", "after a tap no ring stands around anything, …"; A "theLargestTextCanBeReadInFull", "aScreenReaderFindsItsWay"; I "testTheLargestText", "testNothingIsCutOffWithTheLargestText" | PASS: browsers, Android, iPhone, pictures of all phones looked at |
| E02-REQ-08, E02-REQ-09 | `app/src/ui/Choice.tsx:15` | B`settings.spec.ts` "a tap on a value changes the setting and the map at once", B`pages.spec.ts` "… closes the dialog and changes nothing"; A and I "aChoiceIsOnTheMapAtOnceAndStillThereAfterARestart" | PASS: browsers, Android, iPhone |
| E02-REQ-10, INV-2, EARTH-5 | `app/src/core/coordinates.ts:8`, `:46`, `app/src/ui/App.tsx:25` | The approved cases `ref-72`, `ref-73-lv95`, `ref-73-text`, `ref-76`, `ref-77`: B`cases.spec.ts`, A`HeightTest`, I`PageTests`; U`coordinates.test.ts`; B`settings.spec.ts` "… follows the map in every frame"; B`pages.spec.ts` "the coordinates have one line in every format, also beside the panel", "beside the panel … the coordinates end before the button"; B`information.spec.ts` "the card at …" | PASS: unit tests, browsers, Android, iPhone |
| E02-REQ-11 | `app/src/core/coordinates.ts:8` | B`settings.spec.ts` "outside the area of the Swiss grid the map shows `Decimal` …"; U`coordinates.test.ts` | PASS: unit tests, browsers |
| E02-REQ-12, SITE-1 | `app/src/ui/App.tsx:44`, `app/src/platform/website.ts:66`, `MainActivity.kt:115`, `PageScreen.swift:20` | B`settings.spec.ts` three tests "the screen stays on only while …", "when the browser refuses …", "… only after a tap, as Safari …"; A "theScreenStaysOnWhileTheMapIsInFront"; I`PageTests` "testTheScreenStaysOnWhileTheMapIsInFront" | PASS: browsers, Android, iPhone |
| E02-REQ-13 | `app/src/ui/Settings.tsx:21` | B`settings.spec.ts` "a browser that can’t keep the screen on doesn’t offer it" | PASS: browsers |
| E02-REQ-14, E02-REQ-28, VIEW-5, VIEW-9 | `app/src/state/kept.ts:21`, `:35` | B`settings.spec.ts` "a launch opens the view that `Start at` says"; A "backLeadsUpOneLevelAtATimeAndThenOutOfTheApp"; restarts "Force stop with the settings open" | PASS: browsers, Android, restarts |
| E02-REQ-15, STATE-4, KEEP-1, AD-10 | `app/src/main.tsx:14`, `app/src/state/settings.ts:28`, `:37`, `MainActivity.kt:111`, `Kept.swift:5` | B`settings.spec.ts` "after the update from version 0.5.0 …"; U`settings.test.ts`; A "anUpdateKeepsTheLastView", "aChoiceIsOnTheMapAtOnce…"; I`PageTests` "testWhatIsKeptFromBeforeIsUsedAsFarAsItIsRight" | PASS: unit tests, browsers, Android, iPhone |
| E02-REQ-16, STATE-4 | `app/src/state/settings.ts:28`, `app/src/state/stored.ts:4` | B`settings.spec.ts` "with the kept settings … the website starts …"; U`settings.test.ts`; A "whatIsWrongInTheKeptSettingsBecomesTheDefault"; I as above | PASS: unit tests, browsers, Android, iPhone |
| E02-REQ-18, SRC-2, CFG-3 | `app/src/ui/Sources.tsx:9`, `app/licences.ts:14`, `android/app/build.gradle.kts:76` | B`settings.spec.ts` "the sources, the licences and their links …"; `checkNotices` in every Android build: fails when a bundled library has no notice (seen with Okio taken out) | PASS: browsers, Android build |
| E01-REQ-10, E02-REQ-02 | `app/src/ui/App.tsx:25` | B`settings.spec.ts` "no pause of more than 100 ms beside the panel, with the Swiss grid" | PASS: browsers |
| AD-2, AD-11 the port | `app/src/platform/shell.ts`, `app/src/platform/port.ts` | The page `app/contract/index.html` in both apps | PASS: Android, iPhone |
| The first epic works as before | | All tests of E01 | PASS: unit tests, browsers, Android, iPhone, restarts |

## Rulings

- Ruling: on an iPhone on its side with the largest text (312 %) and `Degrees, minutes, seconds`, the coordinates take two lines and cover the crosshair - LOOK-5 forbids to cap or cut the text, and the other two formats leave the crosshair free there - with that text, format and position of the phone the crosshair can't be seen; the same is true upright for the longest coordinates.
- Ruling: beside the panel, the button `Settings` on the map goes back to the settings from `Sources and licences`, and does nothing while they are open - a second tap would otherwise stack pages - none known.
- Ruling: the iPhone's swipe back begins at the screen's left edge also beside a panel, where that edge is the map's - VIEW-2 wants the platform's own back everywhere - the map lets go of the finger as soon as the swipe begins, so it can't be dragged from the outermost edge while a panel is open.
- Ruling: Safari keeps the screen on only from the first tap or key after the start - it refuses before - until then the phone's own time limit holds.
- Ruling: the settings are one text with a name for each value, apart from the state - AD-10 puts them into the phone's backup and the state not - none known.
- Ruling: `Sources and licences` names the libraries that are in the build, read from the build itself, and those of the Android app from a list that every Android build checks - a list kept by hand grows wrong - the website names the Android app's libraries, too.
- Ruling: every page is in the document at once and a closed one is hidden - it opens in the first frame, with the scroll place kept - a little more memory.

## Review

Level: medium, two fresh reviewers (page; shells and tests), before the first commit. Verdict: 8 findings, all confirmed; 7 repaired, 1 accepted as it is (first ruling).

1. Beside the panel, a tap on `Settings` stacked the page once more. New test in B`pages.spec.ts`.
2. WebKit drew a ring around the first value of a dialog after a tap. Seen in WebKit, new test.
3. Safari refuses to keep the screen on before the first tap, and it was never asked again. New test with a lock that behaves so.
4. Back with the keyboard, the row in focus stood under the page's header. New tests at three sizes; all three fail without the repair. The repair keeps the phone's bar at the bottom free as well, and leaves room for a row in a low window with the largest text.
5. With large text beside the panel, the coordinates ran under the round button. New tests at 840 and 900 pt; three of four fail without the repair, the fourth (900 pt, 150 %) had room before. The repair itself broke the coordinates into two lines in every wide window, see run 4.
6. The largest text on an iPhone on its side: see the first ruling.
7. `restarts.sh` could not read the coordinates, because Android tells the text of inline blocks in pieces. They are now ordinary inline text wherever there is room.
8. On an iPad the swipe back closed the panel and dragged the map along. The iPhone app now says when the swipe begins, and the map lets go of the finger as when a browser takes a gesture for itself. New test B`shell.spec.ts` and one on an iPad.

Rejected findings: none.

Test runs of the whole on GitHub:

1. Run 52113472262 on `b2b2fd1`, with every phone three times, and the iPhone and every browser twice; before it all 221 tests on my computer in Chromium and WebKit, beside it in Firefox. The browsers showed:
   - Chromium as on GitHub rounds the width of every letter. With text of 312 % on an iPhone SE's window the first coordinate then missed its line by a hair, and the third line of the pill pushed the line of sources over the height. The pill has 4 pt more room there. At 1024 × 500 with text of 200 % and the longest coordinates, the line of sources ran 3 pt under the height. It now ends at the left of the crosshair in every wide and low window, as the notice does.
   - Firefox doesn't scroll to a focused control that the header hides in part. The page now does it for the keyboard.
   - Firefox gives two boxes that touch an overlap of 0.00002 pt. The comparison now allows 0.01 pt.
   - In a low window with the largest text, the room that the page kept free for its header left too little for a row, and the phone's bar at the bottom was not kept free (all engines, on my computer).

   The Android phones, on their first run of this story, passed all but two tests, the same two in all copies:
   - On Android 15 the page is 851.27 pt wide and knows its window's width only as 851. The comparison now allows 1 pt. The test stopped with the phone on its side, and Android 15 opened the app on its side in the next two tests. Every test now turns the phone upright before it closes the app.
   - On Android 17 the test that works as a screen reader found the `Back` of the page that had just gone, because the phone remembers what it has read of the screen. It now reads each part anew.

   In the pictures I saw that a library with two licences stood twice in the list; it now has one entry.
2. Run 52115372873 on `e6f1722`, again with everything several times. In one of WebKit's two runs the test of the pauses beside the panel found 132 ms, in a window of 1280 × 800. Measured on my computer in WebKit, five rounds each: 29 to 41 ms beside the panel with the Swiss grid, 28 to 47 ms with `Decimal`, 40 to 60 ms without a panel. So neither the panel nor the Swiss grid makes a pause; without a graphics chip the number of pixels does, and on GitHub a second test runs beside it. The test keeps its limit of 100 ms and now uses the smallest window with a panel, 840 × 480 (8 of 8 in WebKit, 6 of 6 in Chromium, 3 of 3 in Firefox).
   On the iPhone, both runs showed a return that opened the map without the card or the dialog, in one or both of the two tests for it. 0.5.0 had passed its one test seven times, because that test ran before the one in which the user closes the app. The app then wrote down on a Mac what iOS tells it (runs 52122026783 and 52132012926). The sign that Apple means for a return, the session's activity, came back like this:

   | How the app ended before | Sign at the returns after that |
   | --- | --- |
   | In the background, every time | 11 of 11 |
   | Once in front, 8 s after a return | 0 of 19 |
   | Once closed by the user, straight from the app | none, 11 ends in the background later (run 52132012953) |

   So the fault is real and as old as 0.5.0: once the user has closed Sunshine from the open apps, it opens the map without the page or the card when iOS ends it later. The session's identifier alone is no better sign: in four of seven cases it stayed the same when the user closed the app. The app now keeps a mark of its own while it is in the background, and takes it away when it comes back or hears that it is being closed.
3. Run 52140631798 on `6896d94`: a test of the first epic failed in WebKit, for the first time in all runs. With reduced motion, a double tap changed the coordinates six times and not once. WebKit tells an open page about reduced motion only with its next frame (seen in 88 of 90 changes; Chromium at once), and the test tapped before it. With both taps before the frame, the map moves in 6 to 9 steps; after a frame, always in one. No user changes this setting and taps twice within a frame, so the test now waits for the frame.
4. Run 52142094482 on `48ba9c4` published 0.6.0 without waiting for the iPhone, as Q decided; from now on publishing never waits for it. All browsers (221 tests each) and all Android phones passed. The iPhone passed its 55 tests, and beside it the app's own mark was right 24 of 24 times (run 52142094531): 12 times iOS had ended the app in the background, 9 times the user had closed it, 3 times it ended in front. One of the closings took longer than the 20 s that the experiment waits, so it counts as failed there. The new test for it fails with the old code and passes with the new. The iPad, which ran with this story for the first time, showed two faults:
   - In windows from 840 pt width the coordinates broke into two lines. The pill may be as wide as the box around it without the button; that box was only as wide as its longest line, the line of sources. It now takes the whole width. New test at the four sizes of INV-3, with and without the panel, in every format; it fails without the repair in all wide windows.
   - A ring stood around the title of a page that was opened with a tap, on the iPhone too. In Safari a tap gives a button no focus, and then the title that gets it is drawn with a ring. The page now shows a ring only if there was one before. The test for it now also runs with buttons that take no focus, and fails without the repair in Chromium and WebKit.
   Both are repaired in 0.6.1.
