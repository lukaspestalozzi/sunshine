---
title: "The map moves without pauses on all three platforms"
ticket: 1
status: done
interactive: true
review: medium
baseline_revision: "2c4b156fc6a48a6f57ee84e12c4399d663c29d83"
---

# Result: The map moves without pauses on all three platforms

Map page, website, Android app and iPhone app, version 0.3.0. Built and tested by `.github/workflows/build.yml`, run [51948883269](https://github.com/lukaspestalozzi/sunshine/actions/runs/51948883269) on commit `2d32fad`.

- Website: https://lukaspestalozzi.github.io/sunshine/next/
- Android app: https://lukaspestalozzi.github.io/sunshine/next/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. "Engines" are Chromium, WebKit and Firefox on GitHub (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`).

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01 launch | `app/src/core/map.ts:25`, `app/src/ui/MapView.tsx:35` | B`map.spec.ts` "the map fills the window" at three sizes; A`MapTest` and I`UITests` "starts with the Alps overview" | PASS in engines, Android, iPhone |
| E01-REQ-01 limits | `app/src/core/map.ts:32` | B`map.spec.ts` "the zoom stops at 5 and 17", "the latitude stops at 85.0511°" | PASS in engines |
| E01-REQ-01, EARTH-4 tiles | `app/src/ui/MapView.tsx:41` | B`map.spec.ts` "map zoom … shows tiles of zoom …" (9.4, 9.5, 16.2); `map.test.ts` case `ref-57`; A "eachZoomGetsItsTiles" | PASS in engines, unit, Android |
| E01-REQ-02 | `app/src/ui/gestures.ts:31`, `app/src/ui/motion.ts:49` | B`gestures.spec.ts` (drag, pinch, tap, double tap, turning, reduced motion); A and I "the map follows the fingers" | PASS in engines, Android, iPhone. The map rests within 300 ms. |
| E01-REQ-03 | `app/src/ui/gestures.ts:143`, `:160` | B`gestures.spec.ts` "a notch of the wheel", "a click centres and a double click zooms in", "arrow keys pan by a quarter" | PASS in engines |
| E01-REQ-04 | `app/src/ui/layout.ts:12`, `app/src/ui/App.tsx:19` | B`map.spec.ts` "the Alps overview is under the crosshair" at five sizes | PASS in engines |
| E01-REQ-05 | `app/src/core/coordinates.ts:4`, `app/src/ui/App.tsx:28` | B`gestures.spec.ts` "a drag of 200 pt at zoom 12 moves the coordinates in every frame" | PASS in engines |
| E01-REQ-06 | `app/src/ui/App.tsx:29` | B`screen.spec.ts` "the sources are named in every state" | PASS in engines |
| E01-REQ-07 | `app/src/ui/tiles.ts:15` | B`map.spec.ts` "a tile that is not available is Fog, the others stay" | PASS in engines |
| E01-REQ-08 | `app/src/ui/MapView.tsx:59` | B`map.spec.ts` "a new window size keeps the location and the zoom"; A and I "… upright and on its side" | PASS in engines, Android, iPhone |
| E01-REQ-09 | `app/src/ui/App.tsx:33` | B`screen.spec.ts` "… are there for assistive technology"; A "aScreenReaderCanZoom"; I "testVoiceOverFindsTheZoomControls", "testTheZoomControlsZoom" | PASS in engines, Android, iPhone. On the iPhone two tests share the proof, because its tests can only touch the screen: one finds the controls as VoiceOver does, the other clicks them from inside the page. |
| E01-REQ-10 | `app/src/ui/MapView.tsx:35`, `app/src/ui/gestures.ts:31` | On Q's phone, in the app and in Chrome | PASS. Q, 26 December 2026: "The numbers vary between tries, but are always under 100ms. Mostly even under 60ms" |
| E01-REQ-10, INV-3 | `app/src/platform/gate.ts:31` | B`network.spec.ts` "the map follows the finger while every request hangs" | PASS in engines, longest pause below 100 ms |
| E01-REQ-11 | `app/src/ui/pause.ts:8` | B`screen.spec.ts` "the longest pause counts", "the time in the background does not count"; A "theLongestPauseCountsWithoutTheBackground"; I "testTheLongestPauseIsShown", "testAMinuteInTheBackgroundIsNoPause" | PASS in engines, Android, iPhone |
| E01-REQ-11, INV-6 | `app/src/ui/App.tsx:30` | B`screen.spec.ts` "the longest pause is a control that can be reached and seen" | PASS in engines |
| E01-REQ-12, INV-4 | `app/src/platform/gate.ts:12`, `Gate.kt:88`, `Gate.swift:15` | B`network.spec.ts` (quick panning, a tile that left the view, a dropped repeat); `gate.test.ts` "over two hours of quick panning" on a simulated clock; A "quickPanningStaysWithinTheLimits", "aTileThatLeftTheViewWhileItWaitedIsNeverRequested"; I "testQuickPanningStaysWithinTheLimits", `GateTests` | PASS in engines, unit, Android, iPhone |
| E01-REQ-13, E01-REQ-35 | `app/index.html:9`, `MainActivity.kt:118`, `Gate.kt:99`, `PageAddress.swift:65`, `Servers.swift:16` | B`network.spec.ts` "only the map server is asked", "the page can ask no other server"; A "onlyTheMapServerIsAskedAndTheAppSaysWhoItIs" (open connections of the app); I "testTheMapGetsItsTilesThroughTheShell", "testThePageCannotAskAServer" | PASS in engines, Android, iPhone. On the iPhone the test sees what reaches our server, and cannot list the app's other connections. |
| E01-REQ-14, OKR-4 | `.github/workflows/build.yml`, job `publish` | Both links opened after publishing: the website in Chromium at two sizes, the app's signature and version read, the app installed and started from the link; checksum of the old website's start page before and after; run [51943473366](https://github.com/lukaspestalozzi/sunshine/actions/runs/51943473366), in which one test failed | PASS. The website shows the real map without an error, the app carries the fixed test key, the old website is unchanged, and the failing run published nothing. |
| E01-REQ-15 | `ios/Pictures/PictureTests.swift` | Scheme `Sunshine`; looked at by me | PASS. Upright and on its side: map, crosshair, coordinates clear of the island. At the largest text size the lines cover the crosshair of an upright iPhone 17. |
| E01-REQ-26 | `app/src/ui/tiles.ts:15`, `app/src/platform/gate.ts:123`, `Gate.kt:154`, `Gate.swift:130` | B`network.spec.ts` "asked for again after 1 s and then ever later", "then turns out not to be published", "nothing is sent during a pause"; A "aTileThatFails…", "nothingIsSent…"; I "testATileThatFails…", "testNothingIsSent…" | PASS in engines, Android, iPhone |
| E01-REQ-30 | `android/app/build.gradle.kts`, `ios/project.yml` | All of the above on Android 10 (web view 149), 15 (124), 17 (149), iPhone 17 and iPad (A16) with iOS 26.5 | PASS; the app is called `Sunshine`, on Android `com.sunshine.app` |
| E01-REQ-31 | `app/index.html:6` | Step "Every page asks not to be listed"; B`screen.spec.ts` | PASS |
| E01-REQ-32 | `app/src/ui/app.css:81`, `app/src/platform/shell.ts:44` | B`screen.spec.ts` "every text can be read at 200 %"; A and I "the largest text can be read in full" | PASS in engines, Android, iPhone |
| E01-REQ-34 | `app/src/ui/app.css`, `app/src/ui/look.css` | B`screen.spec.ts` "pill, lines and crosshair look as DESIGN.md says"; A "theCoordinatesAreClearOfTheSystemsBars"; pictures of both phones | PASS |
| E01-REQ-36 | `MainActivity.kt:97` | A`OldWebViewTest` on Android 11 with web view 83 | PASS, "Sunshine needs a newer version of Android System WebView." |
| AD-3, AD-4, AD-5 (stop rule) | `app/contract/contract.ts`, `PageAddress.swift` | B`network.spec.ts` "the website keeps the contract of the port"; A "theShellKeepsTheContractOfThePort"; I "testContractOfThePort" | PASS in engines, Android, iPhone. A worker of ours gets its tile through the shell. |
| INV-2 | `app/src/core/map.ts:40` | `map.test.ts` case `ref-57` | PASS. The other cases belong to later stories. |
| INV-7, INV-8 | One page for all three | The same page file in the website and both apps | PASS |

## Rulings

- Ruling: our own gesture code in place of MapLibre's - the map must rest within 300 ms, and turning, tilting and the zoom about the crosshair must follow the design - 187 lines to look after.
- Ruling: a tap counts 300 ms after the finger lifts - only then it's certain that no second tap follows - a tap feels 0.3 s slower than it could.
- Ruling: failed map tiles are asked for again by one piece of TypeScript, and the gates only answer "unavailable" - the wait must be the same on all platforms - none known.
- Ruling: Android tiles travel as messages, not as intercepted requests - an intercepted request holds a thread of the web view, and only so many can wait - the oldest web view is 124 (April 2024) in place of an older one.
- Ruling: a repeat of a tile goes on until the tiles of the new zoom are there - the map shows the old tile until then, and dropping it would make the map blink - at most a few requests more, always within the limits.
- Ruling: the pill shows the coordinates alone - search and settings come with later stories - Q sees the pill change then.
- Ruling: `Zoom in` and `Zoom out` are hidden until the keyboard or a screen reader reaches them - the design draws none - none known.
- Ruling: low windows begin at 480 pt of height and wide ones at 840 pt of width - DESIGN.md gives three layouts without exact borders - one number each to change.
- Ruling: the Android app is offered beside the website as `sunshine.apk` - one stable link without signing in - the file is public, like the repository.
- Ruling: the icons of the old app stay - the design gives no new ones - none known.
- Ruling: the simulated Android phones run the web view in the mode that it has with a screen reader - the web view of 2026 drops a click on a button that comes from anything else, and the tests' way into the phone is no screen reader for it - no real screen reader is tried.
- Ruling: every Android test starts the app in a fresh process - when the app opens again in the same process, the web view hides the page's controls from a screen reader now and then (0 of 120 fresh starts, 10 of 120 repeated ones, web views 124 and 149) - a user of a screen reader can meet this when Android has closed the screen but not the app; ending the app and opening it again helps.
- Ruling: the iPhone tests run on GitHub's Macs with an Apple chip only - on the Intel Macs every program that draws crashes, also Apple's own - a run can wait long for such a Mac.
- Ruling: in the simulator, and only there, the map is drawn without WebGL's uniform blocks (`ios/App/uniforms.js`) - the virtual graphics driver of GitHub's Macs crashes on them and the map stays empty, as crash reports of macOS 15 and 26 show - the browser tests draw them with WebKit on Linux, but no real iPhone has been tried.

## Review

Level: medium, two fresh reviewers (page; shells and workflow). Verdict: 15 findings accepted and repaired, 4 rejected. The high one: a tile that failed once and then answered 404 was asked for without end.

Rejected findings:

- A small step of the wheel ends a running motion early: at most 250 ms of a motion are lost, and the zoom is right.
- The pause of Android's gate runs late when the phone sleeps in the middle of it: it ends at most as much later as was left of it when the phone fell asleep, and the pause itself is never too short.
- A pinch on a Mac's trackpad in Safari zooms the page in place of the map: not in SITE-4, and nothing here can test it. Offered to Q as a separate point.
- The tests can't show how the iPhone app acts on a dead connection: the system owns the connection there.

Found by the tests on the phones after the review and repaired: the first tiles after a rest of more than 5 s failed on Android and stayed Fog for a second, because the server had closed the connection and the app was told not to try again. `GateTest` "aTileArrivesAfterARest" failed before the repair and passes now; the iPhone has the same test.

Coverage gaps: no real iPhone, and the simulator draws the map in a slightly different way (see the rulings). No real phone but Q's. Android's repair for a dead connection after a change of network follows the library's documentation and has no test. 30 s of quick panning on the phones, not longer. The place of the coordinates below the status bar is tested on Android 10 only, because the simulated phones with Android 15 and 17 have no status bar. The app reads its height from the system in the same way on all of them.
