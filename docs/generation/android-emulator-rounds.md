# Android: the harness's self-test on the emulator, round by round

Each round of the emulator's self-test (`selftest --complete` in CI's job
`android-emulator-selftest`, its parts and their union) is grouped here by cause: the scenarios
that a cause made fail, the fix and the result that the next round should show. A self-test
problem is a scenario that did not end as its tags say (`@fails-at-<n>`, `# fails with:`) or
whose part named another failing step. Earlier rounds (1 to 3) are in the notes of packages 32
and e1; this file starts with round 4.

## Round 4: CI run 49846856347 on d994fab (fix task e2)

601 scenarios, 522 as expected, 79 not as expected and 3 whose part named the wrong failing step
(82 problems; the list is at the end of `android-failures-wave-5.md`). All 232 Android steps have
a definition and ran.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 5 |
|---|---|---|---|---|
| A | The platform's splash screen (Android 12 and later: Fog `#E1E6EB` with the launcher icon) still fades out when the first pixel step takes its shot: the shot is the splash, or the app under a veil of the splash's colour. | 135 ×2, 136 ×3, 137 ×2, 138 ×3, 139 ×2, 233 ×2, 230 ×5, R8 ×3, 144 ×3, 145 ×3, 146 (29) | `EmuScreen.shot()` takes shots until two in a row are equal (at most 5 s; then the last), so a step reads a still screen (STEPS.md 5.2: drawing and transitions run on real time and a step waits for them). | These pass. R8's exact reads (±0) are the ones to watch: the emulator's renderer (SwiftShader) may smooth a nearest-neighbour image or a stripe differently from the JVM's. |
| B | The on-screen keyboard comes 0.5 to 1.5 s after the request, with a motion of the insets, and the harness did not wait for it: step 119 read it as not shown; a tap or a key landed while the layout moved (the IME took a key event, `commitText on inactive InputConnection`). | 119 ×2, 81 "with the keyboard shown first", 86, 97, 113 (6) | Emulator only: the app is idle (STEPS.md 5.2) only once the keyboard that the window asked for is shown or hidden and no motion of the insets runs (`Device.platformMotion`, read from the window's `InsetsController`; at most 4 s, so that a keyboard that never comes does not hold a step). | These pass. 97 and 113 are put here by their logs (the keyboard came during the step); if they fail again, their artifacts decide. |
| B2 | The elements stage focuses `#search-field`, which lies below the fold: on the emulator Compose brings the focused field into view when the window gets the focus, so the column was scrolled at launch; Robolectric gives the window no focus at launch and the column stays. | 101 "covered by a later element", 101 "partly outside its scrolling element" (2) | The two scenarios run on a copy of the stage without the focus (`elements-layout`): the row reads visibility, not focus (listed below). | These fail as expected. |
| C | The touch mode is the display's and lasts across scenarios: a scenario that injected keys (86) left the emulator in non-touch mode, which Compose's test input does not leave. In non-touch mode the date dialog's year list and a cleared focus behave as with a keyboard. | 92 (+1 wrong step), 115/117 "read the date dialog", 140 (4) | Each scenario on the emulator starts in touch mode, and every tap and swipe of the harness puts the display back into it, as a finger does (`Instrumentation.setInTouchMode`). | These pass. |
| D | The harness ran semantics actions (scroll to an index, scroll by) on its own thread: Compose's snapshot observer is not thread-safe, and the app ended with `performMeasureAndLayout called during measure layout`. | 117 "fails on a shorter range" (1) | The actions run on the main thread (`Pickers.checkRange`, `Find.scrollBy`). | Fails as expected. |
| E | The JVM's model of the system bars had three-button navigation; the emulator has gesture navigation: the navigation bar is 24 dp at the bottom in portrait and in landscape, and a large screen (smallest width 600 dp or more) shows the stashed taskbar, 32 dp. | 44, 45 "rotates", 210, 130 (4) | The JVM's model (`JvmWindow`) takes the emulator's values (risk R3: the platform decides); the self-test's expected insets and safe area follow; the JVM's self-test and its scenarios that read insets run again. | These pass. |
| F | With the predictive back of Android 13 and later (`enableOnBackInvokedCallback`), the back key goes to the window's back callbacks before the IME and never to `dispatchKeyEventPreIme`; only a callback of overlay priority comes before the keyboard. The JVM's model asked the pre-IME handling first. | 81 "goes to the app first when it takes the back before the keyboard" (1) | The JVM's model (`Controls.takesBackBeforeIme`) no longer asks the pre-IME handling when the app has opted in; the scenario is corrected: the keyboard is hidden and the app's pre-IME handler gets nothing (listed below). | Passes on both. |
| G | After the back key the platform moves the activity on real time (finishing: destroyed some 2 s later; no back of the app: the task moves to the back): the next step found the activity still paused and visible, so a launch did nothing and a second back was not refused. | 81 "finishes its activity", 81 "without a back of the app", 81 "fails when not in the foreground" (3) | Emulator: after the back key the step waits until a finishing activity is destroyed and a paused one is stopped or resumed again (bounded); a launch waits for a finishing activity to go first. | These pass. |
| H | A rotation while the app is in the background: the launcher in front keeps the display in portrait, so the display does not turn until the app returns. | 45 "in the background" (1) | Emulator: with the app not in front (in the background, or not yet launched) the rotation is set and the check of the display waits until the app is in front again. | Passes. |
| I | The emulator started the app's held background work before the activity of the launch; the platform starts the activity in the same step as the process, the work later. | 254 (1) | `EmuAppProcess.launch` starts the work after the activity. | Passes. |
| J | An update cannot raise the version code on the emulator (installing over the instrumented app ends the instrumentation): documented fall-back of step 209 (design D9 gap 1). | 209 (1) | Kept; listed as a fall-back below. | Fails as now. |
| K | Switching location off on a device with Google Play services opens its `LocationOffWarningActivity` about 0.5 s later, which covers the app. | 25 ×2 (+1 wrong step) (3) | `EmuPositions.switch(false)` waits for that activity and closes it with the back key, so the app is in front again. | These pass. |
| L | Location on the emulator: the platform's texts and requests differ from the JVM's model, and some parts of `EmuPositions` were not ready. | 26, 27, 28, 29 ×3, 32 ×2 (+1 wrong step), 203 ×2, 204, 205, 206, 235, 256 ×2 (17) | Per scenario, below the table. | Per scenario, below the table. |
| M | Platform parts: split screen, free windows, foreground jobs and power loss on the emulator. | 252, 253, 245, 213, 219 (5) | Per scenario, below the table. | Per scenario, below the table. |
| N | The stub's simulated network reported `offline` at once to a listener that registered while offline; the platform's callbacks report nothing then. | 5 "starts offline" (1) | The stub's `Observe.watch` reports the first state only when online, as the platform does. | Passes. |
| O | Step 239's shot after every frame is not built on the emulator. | 239 ×3 (3) | Per scenario, below the table. | Below. |

### Group L: location, by scenario

| Scenario | Cause | Fix | Expected in round 5 |
|---|---|---|---|
| 28 "sets the last known position"; 32 "fails without location access" (+1 wrong step) | The stub read the last known position and asked for positions without location access; the platform throws a `SecurityException` there, Robolectric does not. | The stub, as an app must, asks only with access (else it appends `denied`); 28's scenario gives the app access first (listed below); step 32 names the refused access before a missing request. | Both as expected. |
| 32 "reads the requests"; 205 "fails on a request of balanced accuracy" | `EmuPositions.requests()` named the provider of the section of `dumpsys location` that it read last, and the passive provider lists every app's request as its own: a stopped request still showed there, and the fused one was named passive. | The passive provider's section is not read as a request of the app. | Both as expected. |
| 26 "after the launch" | Android 12 and later ask an app that has approximate access only to change it to precise: `Change Sunshine’s location access from approximate to precise?`. The JVM's dialog model asked `Allow Sunshine to access this device’s precise location?`. | `PermissionTexts.LOCATION_UPGRADE` (the JVM's model and the emulator's search for the dialog) takes the platform's text; the scenario expects it (listed below). | Passes on both. |
| 27 "without an accuracy" | The platform takes no position without an accuracy from a test provider (`Location.isComplete`). | Documented fall-back (risk R5), kept. | Fails as now (fall-back). |
| 29 "allows precise access" | After the choice of precision the dialog lays itself out again, and the button found a moment before was stale (`StaleObjectException`). | `EmuDialogs.choose` waits for the dialog after the radio button and tries the press again (3 times) on a stale button. | Passes. |
| 29 "allows access once" (step 8), 29 "fails on a choice that the dialog does not offer", 256 "fails when the app asks only for approximate access" | No dialog was found after a request of approximate access only, nor again after a one-time grant and the app's close. Not diagnosed in e2: the logs hold no dialog's window; one of the platform's own rules (a one-time grant lasts some seconds after the app's last activity stops; a request of approximate access alone while the device holds no precise grant) may answer without a dialog. | Not changed. | Fail as now; the new `platform.txt` artifact and the logs decide. |
| 256 "holds when the app asks for both precisions" | The process died at the launch (`Process crashed`), before any step of the dialog. | Not changed: the part log shows no stack; the first suspect is the instrumentation's own end (one scenario per `am instrument`). | Next round shows whether it repeats. |
| 206 "counts the positions taken" | The second position, 1 s of S later, was not taken: the platform throttles a request's positions by real time (its `minUpdateInterval` of 1000 ms), and 1 s of S passed in far less real time. | Not changed (the platform decides what reaches the app; the step counts what the app took). | Fails as now; to be read with package 37, whose app scenarios count positions too. |
| 204 "fails when the app asks for location in the background" | The request of `ACCESS_BACKGROUND_LOCATION` was not seen by `EmuOpened`'s monitor. Not diagnosed in e2. | Not changed. | Fails as now. |
| 203 ×2, 235 | The emulator's compass is set only from its console on the host. | Documented fall-back (risk R6), kept. | Fail as now (fall-back). |

### Groups M and O: platform parts and frames

| Scenario | Cause | Fix | Expected in round 5 |
|---|---|---|---|
| 253 "free windows" | `EmuWindow.free()` started the stub's class (`StubActivity`), which is not in the app's manifest; the runner substitutes it only for the app's `MainActivity`. | It starts the app's `MainActivity`. | The window is free if the image's desktop windowing is on before boot; else it fails naming the size, as now. |
| 252 "split screen" | `WMShell moveToSideStage` answered but the app did not enter split screen on this image. | Not changed in e2. | Fails as now. |
| 245 "foreground job: its notification" | The foreground service started (`WM-SystemFgDispatcher`), but its notification was not yet in the platform's list when step 181 read it: Android 12 and later may defer a foreground service's notification by up to 10 s. | Not changed in e2 (a wait in step 181 would be a reading of the row: to be decided with package 38, whose scenarios read the same notification). | Fails as now. |
| 213 "refuses the app's foreground job" | The refusal (the app op) did not stop the notification, which the stub then posted in its fallback channel `stub-quiet`. Not diagnosed in e2. | Not changed. | Fails as now. |
| 219 "fails when armed twice" | Arming the power loss a second time passed on the emulator. Not diagnosed in e2. | Not changed. | Fails as now. |
| 239 ×3 | Step 239's shot after every frame of the map is not built on the emulator (it says so). | Not changed: it needs the app's frames as the platform draws them (a frame callback with a shot each), which is more than this fix task. | Fail as now, naming the missing part. |

### What else changed in round 4's fix

- Every scenario on the emulator that fails keeps `platform.txt`: what the platform holds for the
  app (`dumpsys location`), so that a request that steps 32 and 205 read can be checked.
- Self-test scenarios corrected where they expected more than their step's row says:
  - controls: "Step 81 goes to the app first when it takes the back before the keyboard" is now
    "Step 81 with predictive back hides the keyboard before the app's pre-IME key handling": with
    the app's predictive back the platform never asks the pre-IME handling (group F);
  - device: steps 44, 45 and 210 expect the insets of gesture navigation, and 45's name says
    that the bar stays at the bottom; layout: step 130's safe area ends at 826 pt (group E);
  - elements: the two failing scenarios of step 101 run on the stage `elements-layout`, the
    elements stage without the focused field (group B2);
  - location: step 26 expects the platform's upgrade text (group L); step 28's scenario gives the
    app location access first, which the platform demands for the last known position.
- Documented fall-backs, kept: step 27 without an accuracy (R5), step 203's heading and so 235
  (R6), step 209's update (D9 gap 1).
- Not modelled on the JVM: Robolectric's `DecorView` still draws a contrast scrim over the
  navigation bar's 24 dp, which gesture navigation does not; no step reads that area.

Checked without an emulator (fix task e2): `run.mjs selftest --complete` on the JVM passed (558
scenarios as expected, every step defined and run); the JVM scenarios of the capabilities that
read the bars (screens-and-navigation, map-screen, platform-android) gave only the two failures
known before (map-screen "The altitude follows the finger during a drag", package 34;
platform-android "The Settings page holds at the largest font scale", package 38); `run.mjs
unit`, `style` and `build` passed. Round 5 is the first run of these fixes on the emulator.

## Round 6: CI run 49932250183 on 2e68903 (package 40, round 1)

The report: 1296 tests (1200 scenarios, 96 cases), 20 failed, all scenarios; the JVM's shards and
the cases passed. The self-test on the emulator in 4 parts: 574 of 601 scenarios as expected, 27
problems; all 232 Android steps have a definition and ran on the emulator. The run took 25.0 min
(design D7, "Round 6"). Grouped by cause; a scenario is named by its capability and the start of
its name, a self-test problem by its step.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 7 |
|---|---|---|---|---|
| P1 | The harness stamped a test position with the real elapsed time. The platform withholds a position within a request's shortest interval by the positions' elapsed times (POS-5), and 1 s of S passes in a few ms of real time: the second position never reached the app. | my-location "A later position makes the button ready again", "A tap on the ready button centres the map on the latest position", "At most one position is taken per second", "The dot moves to the latest position"; self-test 206 (5) | `4de5598`: the elapsed time starts at the real one at the scenario's first position and moves with S, as the JVM's model has it (T moves with S, D5.3). | These pass. |
| P2 | A race: the harness's own listener had the position at 27.387 s, the app's fused request at 27.400 s, and the step after it read the button before the app had it. | my-location "A fresh position makes the waiting button ready" (1) | `4de5598`: while the app's request runs, a position waits until the app has taken it (the hook's positions), at most 1 s. | Passes. |
| Q | Google Play services' `LocationOffWarningActivity` came 2.2 s after its start, after the 1.5 s that the harness waited for it, and covered the app. | my-location "A tap with the device's location switched off shows the notice"; self-test 25 (2) | `f05685c`: the wait reads the platform's activities; once the warning has started it waits up to 8 s for its window and presses back only while that window has the focus. | These pass. |
| R | `StaleObjectException` in `EmuDialogs`: the platform's dialog lays itself out again and goes after an answer, and an element found a moment before was stale; the exception ended the instrumentation. | offline-regions "The notification follows the progress"; self-test 26 "refused asks again", 29 "allows access once", 182 (4) | `296ad30`: a stale element counts as no text, and the wait for the dialog's end looks again. | These get past their dialog. 29 "allows access once" may then meet round 4's open question (no dialog after a one-time grant and the app's close, step 8). |
| R2 | API 37's dialog that upgrades approximate to precise access asks `Change Sunshine’s location access from approximate to precise?`; the emulator's dialog took it for a first dialog of approximate access only. | self-test 26 "after the launch" (1) | `296ad30`: the upgrade is known by "to precise" or the dialog's own no-upgrade button. | Passes. |
| S | A download asks for notifications (REG-5): the platform's dialog pauses the app's activity, which stays on the screen under its scrim, and Compose's test API reads only the roots of a resumed activity. The step after the tap found no element. | screens-and-navigation "A region is added for the map area…", "The return restores the Offline maps page…"; offline-regions "A tap adds the region at the top of the list" (3) | `c22960f`: the tree reads a started activity's roots from its views when Compose finds none; a tap there fails, naming the platform's window that takes it. The JVM's model does not pause the activity (documented in `JvmPositions`), so it reads the same. | These pass (they only read after the tap). |
| T | From Android 13 the window manager's shell takes its commands under the controller's name: `WMShell moveToSideStage` is unknown and was answered with the shell's whole state. | platform-android "The app runs in split screen on a phone" in portrait and in landscape; self-test 252 (3) | `4c683b5`: `WMShell splitscreen moveToSideStage <task> 1` first (the old form first on 12L), and a failure names each command's answer. | These pass if the image splits by that command; else the failure names the shell's answer, the next round's input. |
| U | `am start -n` made a second `MainActivity` on top of the first in the app's task; the platform stopped the older one after the scenario's end, and its `onStop` built the app's graph again on closed pools (`RejectedExecutionException` after the scenario passed). | platform-android "The app runs in free windows on a tablet" (1) | `b04bccf`: the free window starts the launcher's intent with single top (the task moves, its activity stays); the scenario's end finishes every live activity of the app and makes any that the platform has not destroyed yet a ghost. | Passes, its instrumentation too. |
| V | STEPS row 256 on Android 10 and 11: the dialog has no choice of precision, and the step passes when the app's request names both permissions; the definition looked for Android 12's radio buttons. | platform-android "On Android 10 the request for location names precise and approximate access" (1) | `f77889f`: a dialog says whether it chooses precision; where it does not, the step reads the app's last request for location. | Passes. |
| W | With approximate access the platform gives the app a coarse position: Grindelwald came as 46.630631° N, 8.028314° E (the latitude on Android's grid of 2000/111000°), and the scenario expects Grindelwald within ±0.0001°. No app can get the exact position there: a disagreement between the scenario and the platform. | my-location "A tap on the ready button with approximate access centres the map…" (1) | Not changeable in the app (QA-2: the expectation stays). `52b0d8d`: the JVM's model now gives the coarse position too (`JvmPositions.coarse`, unit test): the scenario fails on the JVM as on the emulator. Reported to the lead. | Fails on both, reported. |
| X | Documented fall-backs and platform limits, kept: step 26 withdrawing a permission that the app holds (the platform ends the process, and with it the instrumentation: D9 gap 1); step 203's heading (R6); step 27 without an accuracy (R5); step 209's update (D9 gap 1). | my-location "A withdrawn access found at a tap…", "An access withdrawn while the app was in the background…", "A reported heading shows no direction at the dot"; self-test 27, 203 ×2, 235, 209 (8) | Kept. | Fail as now. |
| Y | The horizon at Interlaken with its far tiles unavailable took 358 ms against 228 ms complete (1.57 times; round 5: 1.42); the limit is 1.1. | performance "The horizon at Interlaken with its far tiles unavailable…" (1) | `775e17c`, `f2ac9a9`; below the table. | Below the table. |
| Z | Step 239's shot after every frame of the map is not built on the emulator. | sun-and-shade-overlay "Cell edges stay crisp…"; self-test 239 ×3 (4) | Not built in this round; `e5dd951`: its message names package 40. Design below. | Fail as now. |
| – | Not diagnosed in this round (below the table). | self-test 81 ×2, 45, 101, 113, 119, 29 "fails on a choice that the dialog does not offer", 256 "fails when the app asks only for approximate access", 204, 245, 213, 219 (12) | – | As now unless a fix above reaches them. |

### Group Y: the horizon with its far tiles unavailable

Round 6 on the emulator: `partial` 358 ms, `complete` 228 ms, 1.57 times (round 5: 1.42); the
limit is 1.1. On the JVM, before the fix, `partial` was 105.9 ms and `complete` 156.5 ms (0.68):
the partial horizon is the cheaper one there, so the emulator pays for something that the JVM
hardly does. Counted on the JVM, each run of `partial` looked into storage for 45 tiles whose
request had failed (an SQLite query each, 30 ms a run in all) and asked the store for tiles 20
times; `complete` asked 17 times and looked into storage for none, its tiles being in memory. On the
emulator each look is a query on the image's disk and a hop to `Tasks.io` and back. The other
suspect is ART's JIT: the timing job's logcat shows `Missing inline cache` for
`ElevationStore.load` during the measurements.

`775e17c`: a tile whose request failed and that storage does not keep is answered from memory,
while no tile has been kept since (`TileStore.puts`), until its need changes or the network
returns, as before (unit tests of both stores); and a run of samples in a tile without data
goes on across knots, to the same samples and horizon (`HorizonTest`). On the JVM afterwards:
`partial` 89.3 ms, `complete` 129.7 ms (0.69; the JVM's medians vary by about 10 % between
runs, so the JVM cannot show the emulator's gain). `f2ac9a9`: step 197's failure names the
counted runs of both measurements.

Expected in round 7: the ratio falls; if it stays over 1.1, the runs in the failure tell
whether `partial` warms up over its runs (then the JIT, and STEPS 6.16's warm-up runs are the
lead's question, not this package's) or is slow throughout (then the next suspect is the 20
asks a run for tiles, each a hop between the computation and the store).

### Group Z: a shot after every frame on the emulator (step 239), for round 7's fix

On the JVM the shot is taken on the main thread's next message after the frame (`Frames.framed`):
the frame is the screen's last, and nothing draws until the shot is judged. On the emulator
`EmuScreen.shot()` waits for a still screen and must not run on the main thread. A design for
package 40's next round, to be tried on the emulator first: on each frame that the hook reports,
post at the front of the main queue a task that waits (bounded, 2 s) while the harness's thread
takes one shot (`UiAutomation.takeScreenshot` once, after one vsync of 17 ms so that the frame
has reached the display) and reads the counted pixels' geometry (6.12) from the tree that the
main thread holds still; the main thread then goes on. A frame that came while a shot was taken
is judged by the next shot, as on the JVM. The tests: self-test 239 ×3 (a blended frame, frames
after it, no frame since the instant) and sun-and-shade-overlay "Cell edges stay crisp…". Risk:
a shot of about 50 ms a frame slows the map's transitions by that much (STEPS 5.2 lets steps wait
for them); the scenarios that use 239 are few.

### Not diagnosed in round 6, with what the artifacts show

- 81 "closes an open dialog": after the back key `#choice-dialog` is still shown (the stub's
  dialog takes no back, or the key went to the activity before the dialog had the focus).
- 81 "without a back of the app": the logcat shows the platform closing task 36 with no activity
  left (a `CLOSE` transition, `numActivities=0`), and the launch after it made task 37: API 37
  finished the root activity on back instead of moving its task to the back as the JVM's model
  does. If round 7 shows the same, the platform decides: the JVM's model and this self-test
  scenario follow it, and the app's scenarios that go back from the map are read again.
- 45 "in the background reaches the app when it returns": the display stayed 800 × 1700 px after
  the return (round 4's group H waits for the app in front; the launcher may hold portrait).
- 101 "covered by a later element": the element lies below the window (964.5 to 983.5 pt), so
  the step names the window, not the cover; the stage's layout on the emulator differs.
- 113 "reads the settings page that the app opened": the second tap opened no recorded screen
  (only `LOCATION_SOURCE_SETTINGS` from the first); the tap may have gone to the settings screen
  in front, which `EmuOpened` lets the platform open.
- 119 "fails when no keyboard is expected but one is shown" and 204 "fails when the app asks for
  location in the background": expected to fail, passed: the stage's keyboard did not show, and
  `EmuOpened` did not see the request of background location (round 4).
- 29 "fails on a choice that the dialog does not offer" and 256 "fails when the app asks only for
  approximate access": after a request of approximate access alone no dialog was found (its window
  laid out 760 × 0 in round 6's dump), as in rounds 4 and 5.
- 245, 213, 219: as round 4 left them (a foreground job's notification listed late; the refusal
  posted in `stub-quiet`; a second arming of the power loss passed).

### CI's wall clock in round 6 (DX-3)

The run took 25.0 min. `android-timing` waited for `android-lint` with `android-devices` and
`android-device-cases`, and the three got runners in the order of the workflow file once the
shards and the parts had theirs: `android-timing` last, at 23:46:39, and its 8.9 min were the
run's tail. `370a898`: it waits only for `android-build` and stands before the two device jobs
in the file; nothing runs less often or is judged otherwise. Replayed on round 6's runners the
run takes about 21.8 min, the last shard its tail (design D7, "Round 6"). Round 7 measures it;
20 min still needs more jobs at once or less emulator time.

Checked without an emulator (package 40, round 1): `run.mjs selftest --complete` on the JVM
passed; the whole JVM scenario suite gave one failure in 960, my-location "A tap on the ready
button with approximate access centres the map…" (group W: the map centre is 46.630631° N,
8.029011° E, expected Grindelwald), which the JVM's model now gives as the emulator does;
`run.mjs timing` passed; `run.mjs unit`, `style`, `apks` and `lint`, `node --test
android/scripts/` and actionlint passed. Round 7 is the first run of these fixes on the emulator.

## Round 7: CI run 49954235170 on b9b862e (package 40, round 2)

The report: 1296 tests (1200 scenarios, 96 cases), 16 failed, all scenarios on the emulator; the
cases passed, and the JVM's second shard failed only on group W. The self-test on the emulator in
4 parts: 580 of 601 scenarios as expected, 21 problems; all 232 Android steps have a definition
and ran on the emulator. The run took 24.9 min (design D7, "Round 7"). Grouped by cause as in
round 6.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 8 |
|---|---|---|---|---|
| P3 | Round 6's fix of P1 stamped a position with the real elapsed time at the first position plus S's advance; S runs faster than real time, so a later stamp lay in the device's future and API 37's `LocationResult.validate()` threw `BadLocationException` ("location must not have realtime in the future") on the instrumentation's thread. | my-location "A later position makes the button ready again", "A tap on the ready button centres the map on the latest position", "At most one position is taken per second", "The dot moves to the latest position", "With Start at My location the map moves…"; self-test 27 (6) | `1b3e553`: the stamping is a pure class (`harness/device/ElapsedStamps`, 8 unit tests): the first position lies 60 s before the device's elapsed time, later ones follow S with their gaps (each at most 5 s), so 1 s of S stays 1 s apart for the platform's throttling; a stamp that would still lie ahead waits for real time. A last known position lies its age before and counts as no position. | These pass; the platform's validation can no longer refuse a stamp. |
| AA | Gboard, the emulator's IME, sees a hardware key before the app. The harness types through the field's own input connection, so Gboard's copy of the text was stale: it reset its input context after the typed `e` (`resetInputContext(): reason=5`, a stale `FetchSuggestions`) and the Backspace that followed never reached the field (`#search-field "e"`). | place-search "Deleting the whole text shows nothing again" (1) | `e80c5e6`: while a text field holds the focus, step 86 hands the key to the window as the IME hands on a key it does not take (`dispatchKeyEventPreIme`, then `dispatchKeyEvent`), as the JVM's model does; other keys keep the platform's injection. | Passes; the self-test of step 86 (Backspace, keys on the map) as before. |
| AB | The job scheduler stopped the download (the harness's jobs follow the forced condition at once) before the storage monitor's `DEVICE_STORAGE_LOW` reached the app; the downloader decided the reason at the stop, when storage still read as not low, and nothing decided it again: `Downloading 44 %` stayed. | storage "A download pauses while storage is low…" (1) | `4717a19`: `BackgroundWork.onStorageChange` (a new member with a default, reported); `WorkManagerWork` tells its listeners on each change, the downloader decides again (unit tests in `RegionDownloaderTest`, `WorkManagerWorkTest`). Step 38 on the emulator waits (at most 5 s) for the broadcast to reach the process before the jobs follow. | Passes in either order. |
| AC | The sun's events took some 280 elevations (a 10-minute sampling, golden sections, bisections), each with NOAA's terms; on a busy emulator (system_server collecting, Play services updating) the counted runs were 13.5, 19.0, 7.6, 0.47 and 8.9 ms. The definitions' 2 + 5 runs are those of D6.3 and STEPS 6.16; nothing outside the sun's computation is timed but `dayOf`. | performance "The sun position, events and day length at Interlaken in December…" (1) | `e099237`: extremes near the transits by Brent's search, crossings by the Illinois false position; 6.4 times faster on the JVM (61 → 9.5 µs a day), at most 72 ms from the old events over a year at 7 latitudes; the cases and the unit tests pass. | Passes if the device's stalls stay below about 30 ms a run; the bound stays. |
| AD | The day after a pan on flat terrain: the scenario computes about 8 fresh days and 7 panned ones; a fresh day took about 25 s on the emulator (one compute thread on 2 cores: `Compute.threads` = cores − 1), and the run reached D6.3's 300 s limit in its fresh measurement (round 6: 297.4 s). The sweep walks each line over the whole upwind reach that TERR-5's H gives (the Alps' bound over a plain at 500 m), where no terrain can rise above the sun. | performance "On flat terrain the day after a pan…" (1) | Not fixed in this round. The fix for round 8, in the app: after `prepare` has loaded the tiles, the reach from the highest height that those tiles hold instead of H (the decisions stay the same: a sample beyond that reach is below the sun's edge; only `lower` can drop where it is already below the edge); a per-tile maximum kept with the tile. | Fails as now (about 300 s). |
| T2 | Step 252: the shell did enter split screen (1.3 s after `WMShell splitscreen moveToSideStage <task> 1`, the app's task in the side stage at the bottom, 0,860 to 800,1700 px), but the harness looked for the divider's accessibility window, which API 37 does not have (the shell draws the divider without a window), and gave up after 10 s; the failure named the shell's answers as if the platform had refused. | platform-android "The app runs in split screen on a phone" in portrait and in landscape; self-test 252 (3) | `12915cf`: split screen is known by the activity's multi-window mode as well, and the divider is dragged at the edge of the app's window where it has no window of its own. | These get past the split; their later steps are the next input. |
| W, X | As in round 6: the coarse position of approximate access (W, reported); step 26's withdrawal (D9 gap 1), step 203's heading (R6), step 209 (D9 gap 1). | my-location "A tap on the ready button with approximate access…", "A withdrawn access found at a tap…", "An access withdrawn while the app was in the background…", "A reported heading…"; self-test 203 ×2, 235, 209 (8) | Kept. | Fail as now. |
| Z | Step 239's shot after every frame is not built (round 6's design stands). | sun-and-shade-overlay "Cell edges stay crisp…"; self-test 239 ×3 (4) | Not built in this round. | Fail as now. |
| – | Not diagnosed further (round 6's notes stand; below what round 7 adds). | self-test 81 ×2, 45, 101, 113, 29 ×2, 256, 204, 245, 213, 219 (12) | – | As now. |

What round 7 adds to the undiagnosed: 81 "without a back of the app": API 37 finished the stub's
root activity on back (`PAUSED`, a `CLOSE` transition, `STOPPED` 1.26 s later, `DESTROYED`), and
the launch of step 3 started no activity (no `START u0` after the back): `EmuAppProcess.launch`
after a finished root activity is the next place to look; the JVM's model (Android 12 and newer
move the task to the back) is to follow API 37 once that is confirmed. 81 "fails when the app is
not in the foreground" passed for the same reason.

Checked without an emulator (package 40, round 2): on the JVM the capabilities touched passed
(place-search, storage, offline-regions, time-and-sun-information, sun-and-sunshine), my-location
but for group W (59 of 60; the map centre 46.630631° N, 8.029011° E, as in round 6);
`selftest --complete` and `timing` passed; `cases` (96) and `unit` (1335, among them the new tests
of the stamping, the storage's listeners and the downloader) passed, and `style` and `apks`.
Round 8 is the first run of these fixes on the emulator.

## Round 8: CI run 49966941110 on 71ee871 (package 40, round 3)

The report: 1296 tests (1200 scenarios, 96 cases), 8 failed, all scenarios on the emulator; the
cases passed, and the JVM's second shard failed only on group W. The self-test on the emulator in
4 parts: 579 of 601 scenarios as expected, 22 problems; all 232 Android steps have a definition
and ran on the emulator. The run took 24.0 min (design D7, "Round 8"). Grouped by cause as in
round 7; harness faults first.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 9 |
|---|---|---|---|---|
| T3 | Step 252's second share (one-third after half) started Settings and sent `WMShell splitscreen moveToSideStage <task> 1` again for a task already in split screen; the shell refused it (`IllegalArgumentException: taskId is in split`) on its main thread, SystemUI ended, the split screen and its tasks went with it and the app's activity was destroyed: "the app has no window in split screen after the divider's drag". | platform-android "The app runs in split screen on a phone in portrait"; self-test 252 (2) | `EmuWindow.split`: an app already in split screen only gets the divider dragged to the new share. | These get past the second share; the landscape scenario passed already. |
| T4 | Step 81 on the emulator waited for the platform's moves right after the key, but the platform paused the activity only some 30 ms later (key 20.482, `PAUSED` 20.511, `DESTROYED` 21.824), so the launch that followed found it resumed and did nothing. And without a back of the app, API 37 finished the task's root activity (a `CLOSE` transition, `numActivities=0`, the activity destroyed), in round 8 as in rounds 6 and 7, where the JVM's model moved the task to the back as Android 12 does. | self-test 81 "without a back of the app…", 81 "fails when the app is not in the foreground" (2) | The platform decides (round 6's note): the JVM's model finishes the activity when the app has no back of its own, and the scenario is corrected (below). On the emulator step 81 first decides whether the platform takes the back (the activity's window on top, no keyboard, no callback of the app) and then waits, at most 2 s, for the move to begin before it waits for its end (`AppProcess.awaitMoves(leaving)`, a parameter with a default, reported). The app's own back finishes its activity on the map (ANDROID-3), so its scenarios do not meet this default. | Both as expected; `selftest --complete` passes on the JVM. |
| S1 | Step 219 armed the power loss for a tile a second time without the check that step 61 has. | self-test 219 "fails when the loss of power is armed twice" (1) | Step 219 fails on an end already armed for the tile, as step 61 does. | As expected. |
| AD | The day after a pan on flat terrain: stopped at D6.3's 300 s (301.4 s). The lines' upwind walk reached as far as TERR-5's H (4810 m in the Alps) could cast a shadow, over a plain at 500 m. | performance "On flat terrain the day after a pan…" (1) | The app: after `prepare` has the tiles, a second cut from the highest height those tiles hold (`DemTile.highest`, `Terrain.highestHeight`, a new member with a default, reported): each line starts where terrain of that height can no longer reach the sun's edge. It is taken only where every tile has data and no sample lies beyond the map (else H's cut stays), and the walk is the same, so every kept sample is the one read before: a dropped sample is below the sun's edge, as for H's cut (TERR-4). Unit tests: the same cells with fewer reads on a plain and on hills, no cut where the highest height is unknown or at H; the cases (96) pass. On the JVM the scenario took 147 s instead of 211 s (`run.mjs timing`). | About 210 s of its 300 if the emulator gains as the JVM did. What remains is the walk over H's reach (the tiles collected in `prepare`, the samples skipped in the sweep); a walker that seeks its exact knots would cut it, if round 9 still fails. |
| N | The night overlay at zoom 11 at Lauterbrunnen in December, the first timing scenario after the install: the work took 0.86 ms in one counted run and 24 to 58 ms in the others (median 28.3 ms against 20). The log during the measurement: system_server collecting for 3.1 s, Play services suspending its threads for 0.67 s, the package installer started for the install's broadcasts, `pm clear`'s broadcast, SystemUI skipping 212 frames. The work is the same in every run; the device was busy. | performance "The night overlay keeps its budget at map zoom 11 at Lauterbrunnen in December" (1) | Isolation, which STEPS 6.16 gives to the definitions: before each timing scenario `emulator-run.mjs` lets the broadcasts settle (`am wait-for-broadcast-idle`) and waits until at most a quarter of the processors is busy over a second of `/proc/stat`, at most 15 s, never failing; the part's log names the wait (design D6.3). The bound (20 ms) and the measured span stay. | Passes if the device is quiet within 15 s; the log shows how quiet it was. |
| W, X | As in round 7: the coarse position of approximate access (W, a conflict, reported); step 26's withdrawal (D9 gap 1), step 203's heading (R6), step 209 (D9 gap 1), step 27 without an accuracy (R5). | my-location "A tap on the ready button with approximate access…", "A withdrawn access found at a tap…", "An access withdrawn while the app was in the background…", "A reported heading…"; self-test 203 ×2, 235, 209, 27 (9) | Kept. | Fail as now. |
| Z | Step 239's shot after every frame is not built: on the emulator each frame would have to be read back from the window as it is drawn (`PixelCopy` after every frame of the map's view, or a `FrameMetrics` listener with a copy of the surface), which the JVM, whose shots are composed from the views, cannot model, so the self-test's three 239 scenarios could not prove it there. Not built in this round, for time. | sun-and-shade-overlay "Cell edges stay crisp…"; self-test 239 ×3 (4) | Not built. | Fail as now. |
| – | Diagnosed or described below the table, not fixed in this round. | self-test 81 "closes an open dialog", 45, 101, 113, 29 ×2, 256, 204, 213, 245 (10) | – | As now. |

The self-test scenario corrected in this round (the platform decides, group T4): controls "Step 81
without a back of the app moves the app to the background as the platform does" is now "Step 81
without a back of the app ends its activity as the platform does", and its last step reads
`log launched launched` (the launch after the back starts the activity again); its weight keeps
the old one under the new name.

What the artifacts show of the problems not fixed:

- 81 "closes an open dialog": the back closed the stub's task (a `CLOSE` transition, the activity
  `PAUSED` then `DESTROYED`) although the activity's window had registered a back callback of
  androidx (`navigationevent`) at the dialog's opening; the callback never ran and the dialog
  was read as still shown. Decides: the system's back navigation log (`BackNavigationController`,
  `CoreBackPreview`) at the key, or a dump of the windows' callbacks before it.
- 204 "fails when the app asks for location in the background": the platform logged `No
  requestable permission in the request.` and started no dialog. API 37's `requestPermissions`
  drops a permission that the manifest does not declare before the intent that `EmuOpened`'s
  monitor watches, so the request was never recorded. A fix for round 9: record the request where
  the app makes it (`ActivityCompat.setPermissionCompatDelegate`, which the stub's and the app's
  `RequestMultiplePermissions` pass through), without counting it twice.
- 213 "refuses the app's foreground job": the platform logged `Service.startForeground() not
  allowed due to app op` twice, and 0.2 s later a notification of the job (`Downloading offline
  map`, channel `stub-quiet`) was listed. Decides: `dumpsys notification` at the step (which
  package posted it and whether it carries the foreground flag), so that the step can tell what
  the platform shows for a refused job.
- 29 "allows access once, until the app is closed": after the close and the launch the second tap
  started no permission dialog. Likely: the platform keeps a one-time grant until the app has
  been gone for its timeout (about a minute), longer than the scenario's close and launch take.
  Decides: the permission's flags (`dumpsys package`, the one-time flag) at step 8.
- 29 "fails on a choice that the dialog does not offer" and 256 "fails when the app asks only for
  approximate access": no dialog was shown for a request of approximate access alone, as in round
  7. Decides: the request's intent and the permission's state at the request.
- 45, 101, 113, 245: as in rounds 6 and 7 (the display stayed 800 × 1700 px after the return; the
  element lies below the window; only `LOCATION_SOURCE_SETTINGS` was recorded; the foreground
  job's notification was not yet listed, which Android 12 and later may defer by up to 10 s).
- 119 no longer fails; 219 failed only for the check that S1 adds.

Checked without an emulator (package 40, round 3): `unit` (1338, among them the new tests of the
second cut and of the tiles' highest height) and `cases` (96) passed; `selftest --complete`
passed on the JVM, with the corrected scenario of step 81; `timing` passed, the flat-terrain pan
scenario in 147 s instead of 211 s; the JVM scenarios of sun-and-shade-overlay,
screens-and-navigation, platform-android, place-search, network-etiquette and performance
passed; `style`, `apks`, `lint`, `node --test android/scripts/` (230) and
`./scripts/verify-local.sh --quick` passed, and `style` and `unit` on a fresh clone of the branch.
The emulator's own code (steps 81 and 252, the isolation) compiles into the test APK but runs only
in CI: round 9 is its first run.

## Round 9: CI run 49977385866 on 3c97b18 (package 40, round 4)

The report: 1296 tests (1200 scenarios, 96 cases), 8 failed, all scenarios on the emulator; the
cases passed, and the JVM's second shard failed only on group W. The self-test on the emulator in
4 parts: 583 of 601 scenarios as expected, 18 problems; all 232 Android steps have a definition
and ran on the emulator. The run took 26.5 min (04:39:25 to 05:05:52 UTC): the tail was the job
of the other profiles, which got a runner only at 04:56:19, when the self-test's fourth part gave
its runner back, and ran 9.3 min; no job is moved (no replay of rounds 6 to 9 was made). Grouped
by cause; harness faults first.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 10 |
|---|---|---|---|---|
| Z | Step 239's shot after every frame was not built on the emulator. | sun-and-shade-overlay "Cell edges stay crisp…"; self-test 239 ×3 (4) | Built (below): right after each frame of the map that the hook reports, the main thread copies the app's window (`PixelCopy`, which the window's render thread runs after the frame it draws) and judges the copy at once, with the tree read from the activity's views; the next frame waits for it. `Device.Screen.frameShot()` is a new member with a default (the JVM's composed shot, as before; reported). `WindowShot` places the copy of a window that is not at (0, 0) on a transparent screen, so that the tree's boxes in the screen's px fit; unit tests. The JVM's 62 map self-test scenarios and the scenario pass as before. | The four as tagged. If the self-test's blended frame passes, `PixelCopy` read a buffer older than the frame just drawn; if a copy fails, the step's message names `PixelCopy`'s answer. |
| R | The window manager's own user rotation differed from the settings. Step 128's scenario began in landscape: at its launch the window manager logged `rotation changed to 1 from 0 … userRotationMode=1 userRotation=1`, although the scenario before it in shard 13 (a rotation, passed) had put `user_rotation` 0 at its end and `emulator-run.mjs` had put it 0 again; the panel's 32 pt above the window's bottom edge are the navigation bar (24 pt) and the wide layout's margin (8 pt) in an 850 × 400 pt window, not a taskbar. In self-test 45 `user_rotation 1` was written with the launcher in front, and when the app returned no rotation was logged and the display stayed 400 × 850 dp. Why the window manager missed the settings is not decided (a write of the value that the settings already hold reaches no observer). | screens-and-navigation "A resized window keeps the camera, the time and the overlay choice"; self-test 45 "in the background reaches the app when it returns" (2) | `EmuWindow.userRotation`: at the scenario's start, a size, a rotation and the end, the window manager's state is read back with `wm user-rotation` (`lock N` or `free`, Android 11 and newer); where it differs 1.5 s after the settings, `wm user-rotation lock` sets it through the other rotation, up to 3 times; what it found is logged (`EmuWindow` in the app's log). Nothing is written where the window manager and the settings already hold the rotation. Before Android 11 the settings are written as before. | Both pass. If not, the log line names what the window manager held. |
| S | Step 145's shot read the platform's splash screen: all 412623 counted pixels were not shade, e.g. Fog `#E1E6EB`, the splash's background. The splash window (`Splash Screen com.sunshine.app`) got its surface at 05:47:35.304; the app's first frame was slow (`Davey` 1960 ms, `SurfaceSyncGroup: Failed to receive transaction ready in 1000ms`), and the splash's exit animation ran only at 05:47:40.5. The failure's screenshot, taken later, shows the shade. | common-states "The previous overlay stays under the computing notice until the new one is ready" (1) | `EmuAppProcess.start` (a launch and a return) waits, at most 10 s, until `dumpsys window windows` no longer lists the splash screen or the task's snapshot window; after that it goes on and logs it. | Passes. |
| L4 | Step 204: the platform drops a permission that the manifest does not declare before it builds the request's intent (round 8), so `EmuOpened`'s monitor never saw the request for background location. | self-test 204 "fails when the app asks for location in the background" (1) | Round 8's proposal: `EmuOpened` keeps every request where the app makes it, through `ActivityCompat.setPermissionCompatDelegate` (every request of an activity result contract passes `ActivityCompat.requestPermissions`), and the monitor keeps only a request that the delegate did not see, so none is counted twice. | Fails at step 3 as tagged. |
| P | The app: in the split screen's third (a window of 400 × 283.5 pt) the wide layout's panel is 148 × 187.5 pt, to the right of the crosshair's clear area. The date chip wraps (`Sunday 21 Dec`, 124 × 60 pt), so the chips need three rows, 172 pt, and the row had 171.5 pt: Compose's `FlowRow` (overflow `Clip`) did not place `Now`. Its node kept the box of an earlier layout, [484.5, 638.5, 548.5, 686.5] pt, outside the window, and step 132 read it as cut off. | platform-android "The app runs in split screen on a phone in portrait" (1) | The chips' row always takes the height that its chips need (`wrapContentHeight(Alignment.Top, unbounded = true)`); the rest scrolls in what is left, which may be nothing (INFO-3, VIEW-11). Unit test: a panel 148 dp wide and 1 px lower than its chips need keeps `Now` placed and inside the panel; it failed (`Now` not placed) before the fix. | Passes. |
| W, X | As in round 8: the coarse position of approximate access (W, a conflict, reported); step 26's withdrawal (D9 gap 1), step 203's heading (R6), step 209 (D9 gap 1), step 27 without an accuracy (R5). | my-location "A tap on the ready button with approximate access…", "A withdrawn access found at a tap…", "An access withdrawn while the app was in the background…", "A reported heading…"; self-test 203 ×2, 235, 209, 27 (9) | Kept. | Fail as now. |
| – | Described below the table, not fixed in this round. | self-test 81 "closes an open dialog", 101, 113, 29 ×2, 256, 245, 213 (8) | – | As now. |

What the artifacts show of the problems not fixed:

- 81 "closes an open dialog": the back key reached the platform at 05:48:31.141
  (`onBackKeyPressed`). Just before it, from .136 to .139, the activity's window registered its
  default back callback again and the dialog's window its `navigationevent` callback, and the
  keyboard was active on the app: it ended its input view at .142 (`onFinishInputView(true)`) and
  started input again at .157. Likely the key closed the keyboard or went to a window whose focus
  was changing, not to the dialog's callback. Decides: `dumpsys input_method` (whether the
  keyboard was shown) and the focused window right before the key.
- 101 "fails on an element that a later element covers": on the emulator the stage puts
  `#settings-button` at [0, 964.5, 400, 983.5] pt, below the 850 pt window, and `#location-button`
  at 231 to 250 pt, so nothing covers it and the step reports the part outside the window first.
  Decides: the stage `elements-layout`'s positions on the emulator against the JVM's.
- 113, 245, 29 ×2, 256, 213: as in round 8 (only `LOCATION_SOURCE_SETTINGS` recorded; the
  foreground job's notification not yet listed; a one-time grant kept past the close; no dialog for
  a request of approximate access alone; a notification of a refused foreground job in `stub-quiet`).
  Round 8 names what decides each.

Step 239's per-frame shot on the emulator holds the app's window only (no window of the platform,
no dialog of the app, no system bar): 6.12 counts the map's pixels, and the scenarios that use
step 239 show no dialog over the map; D6.2's "every pixel check reads `Screen.shot()`" holds for
every other step (a reading, GEN-6).

Checked without an emulator (package 40, round 4): `unit` (1342, among them `WindowShotTest` and
the panel's new test, which failed before the fix) and `cases` passed; the JVM scenarios of
time-and-sun-information (146), screens-and-navigation (39), platform-android (23),
look-and-accessibility (58) and sun-and-shade-overlay (66) passed; `selftest --complete` passed
on the JVM (559 scenarios, the three of step 239 as tagged); `style`, `apks`, `lint`,
`node --test android/scripts/` (230) and `./scripts/verify-local.sh --quick` passed, and `style`
and `unit` on a fresh clone of the branch. `timing` was not run: no code of a timed path changed
(the per-frame shot runs only in scenarios that use step 239). The emulator's own code (the
frame's copy, the user rotation, the starting window, the permission delegate) compiles into the
test APK but runs only in CI: round 10 is its first run.

## Round 10: CI run 49989691712 on 6a71c72 (package 40, round 5)

The report: 1296 tests (1200 scenarios, 96 cases), 4 failed, all scenarios of my-location on the
emulator (group W, X); the cases passed, the timing passed (25 of 25), and the JVM's second shard
failed only on group W (959 of 960). The self-test on the emulator in 4 parts: 586 of 601
scenarios as expected, 15 problems; all 232 Android steps have a definition and ran on the
emulator. The run took 24.4 min (06:10:34 to 06:34:56 UTC). Round 9's groups Z, S, L4 and P pass,
and so does R's step 128; R's self-test 45 fails for another reason (AH). Grouped by cause;
harness faults first.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 11 |
|---|---|---|---|---|
| AE | The stub lays its elements out in the order of `TestIds`' fields, and reflection lists them in their declaration order on the JVM and by name on ART: the emulator's stub stood in another order. Step 101's covering `#location-button` (offset −12 dp) followed `#first-run-hint-got-it`, and `#settings-button` lay at 964.5 pt, below the window; in 113 the second tap hit `#location-button` drawn over `#first-run-hint-got-it` (the hint's button), so the app opened no settings page. | self-test 101 "fails on an element that a later element covers", 113 "reads the settings page that the app opened" (2) | `StubApp.ids`: the stage's `only` list in its order, then the fixed ids by the name of their constant, then the stage's own; the same on both. The four stages with `only` keep the JVM's order; the others take ART's. `selftest --complete` passes on the JVM. | Both pass. |
| AF | Step 119: the platform hid the stub's keyboard 9 ms after the field asked for it. The window took the focus before the field (`onRequestHide … HIDE_UNSPECIFIED_WINDOW`, the first input with `inputType=0`), and that hiding reached the app after its `show(ime())`. A race: it passed in rounds 8 and 9. | self-test 119 "reads that the keyboard is shown" (1) | A stage whose field shows the keyboard at its first frame keeps the keyboard's state when the window takes the focus (`SOFT_INPUT_STATE_UNCHANGED`, still `adjustResize`); the field asks again once the window has the focus. | Passes. |
| AG | Step 81 sent the back key 25 ms after the dialog opened, while the input dispatcher had no focused window (`Waiting because no window has focus`). The key reached the activity's window, whose keyboard took it (`HIDE_SOFT_INPUT_REQUEST_HIDE_WITH_CONTROL`), and the dialog stayed open. | self-test 81 "closes an open dialog" (1) | On the emulator step 81 waits, at most 2 s and without failing, until the app's top window has the window focus and the keyboard's motion has ended. | Passes. |
| AH | Step 45: the display took the rotation with the app's return (the open transition's fixed rotation, `endFixedRotation=1`), and about 0.5 s after the transition, a `CHANGE` turned it back to portrait. At the scenario's end the window manager and the settings held the rotation 0 again, and no shell command had written it (no `SettingsShellCmd` line); the UI Automation did not connect again. Who set it back is not decided. | self-test 45 "in the background reaches the app when it returns" (1) | `EmuWindow.returned` watches the rotation for 2 s after the return; where the window manager, the settings or the app's configuration let it go, it logs what the window manager holds (`EmuWindow`, with the rotation lines of `dumpsys window displays`), sets the rotation again through the other one and waits for it. | Passes. If not, the `EmuWindow` line says what the window manager held. |
| AI | Step 181: the stub's foreground job left its notification to the platform's delay of up to 10 s (Android 12 and newer), and the step read the list 6.6 s after the start. The app's download notification asks for `FOREGROUND_SERVICE_IMMEDIATE`, and the app's scenarios pass. | self-test 245 "reads the foreground job of the data-sync kind" (1) | The stub's foreground notification asks for `FOREGROUND_SERVICE_IMMEDIATE` too. | Passes. |
| AJ | Step 213 by the app op `START_FOREGROUND ignore` is no failed start: the platform ignored `startForeground` silently (`Service.startForeground() not allowed due to app op`, twice), WorkManager's `setForeground` succeeded, and 0.2 s later the platform listed the ignored job's notification (`stub-quiet`). STEPS.md row 213 asks for the start to fail as the platform fails it. The app's scenario passes under the app op, likely because its notification permission comes only after the start. | self-test 213 "no notification of it is shown" (1) | Risk R6's documented fall-back is now step 213's default on the emulator: `EmuApplication` fails `startForegroundService` with `ForegroundServiceStartNotAllowedException`, as Android 12 and newer fail it in the background and Android 15 after the daily time. The app op stays as `sunshine.foregroundRefusal=appops`. Design D6.2's table still names the app op (reported). | Passes; the app's scenario "A download goes on without the notification where the platform refuses the foreground job" passes too (the app takes the failed start as a refusal, `DownloadWorker`). |
| AK | No location dialog came. (1) 29 "allows access once": the permission controller tracked the grant once (`OneTimePermissionUserManager`, `timeout=60000 killedDelay=5000`), the app's process stayed alive, and after the close and the launch the request was granted without a dialog (`granted:coarse,fine`). The platform keeps a grant once while the app's process lives and ends it about a minute after the app has gone; on the emulator the app's process is the instrumentation's and lives until the scenario's end. (2) A request of approximate access alone: the permission controller started, logged `result=5` (`AUTO_GRANTED`, granted without the user) and closed, with no dialog. Why the platform held approximate access there is not decided. | self-test 29 "allows access once, until the app is closed", 29 "fails on a choice that the dialog does not offer", 256 "fails when the app asks only for approximate access" (3) | (1) A platform limit of the emulator's run (design D9, gap 1); kept as a fall-back. (2) Diagnosis: `EmuOpened` keeps the app's location access at each request (`EmuOpened` in the app's log), and steps 29, 31 and 256 add to a message of a dialog that did not come what the platform held: a grant once (D9 gap 1), or the access before the request. `DialogChoices.whyNotShown` is a new member with a default (null on the JVM, reported). | (1) Fails at step 8; its message names D9 gap 1. (2) Fail as now; their messages say what the app held before the request. |
| W, X | As in round 9: the coarse position of approximate access (W, a conflict, reported); step 26's withdrawal (D9 gap 1), step 203's heading (R6), step 209 (D9 gap 1), step 27 without an accuracy (R5). | my-location "A tap on the ready button with approximate access…", "A withdrawn access found at a tap…", "An access withdrawn while the app was in the background…", "A reported heading…"; self-test 203 ×2, 235, 209, 27 (9) | Kept. | Fail as now. |

What stays red after this round, by what is known now:

- The app (4 scenarios): my-location "A tap on the ready button with approximate access…" (W, a
  conflict of the coarse position, reported); "A withdrawn access found at a tap…" and "An access
  withdrawn while the app was in the background…" (step 26's withdrawal: the platform ends the
  app's process, and with it the instrumentation, D9 gap 1); "A reported heading…" (step 203: the
  emulator's compass is set only from its console, R6).
- The self-test (6 problems expected): 27 without an accuracy (R5); 203 ×2 and 235 (the heading,
  R6); 209 (D9 gap 1); 29 "allows access once" (AK, D9 gap 1). Two more remain open: 29 "fails on a
  choice that the dialog does not offer" and 256 "fails when the app asks only for approximate
  access" (AK, not decided; round 11's messages and `EmuOpened` lines decide). AH's fix is a
  repair without a known cause; if 45 fails again, its `EmuWindow` line decides.

Checked without an emulator (package 40, round 5): `unit` (1342) and `cases` passed;
`selftest --complete` passed on the JVM (559 scenarios, the stub in its new order); `style`,
`apks`, `lint`, `node --test android/scripts/` (230) and `./scripts/verify-local.sh --quick`
passed, and `style` and `unit` on a fresh clone of the branch. No JVM model of a capability
changed (the stub, the emulator's parts and the emulator's path of step 81 did), so no JVM
scenarios were run. The emulator's own code (the back's wait, the rotation after the return,
the permission state at a request, the injected refusal by default) compiles into the test APK
but runs only in CI: round 11 is its first run.

## Round 11: CI run 50000131493 on 7e304d3 (package 40, round 6)

The report: 1296 tests (1200 scenarios, 96 cases), 5 failed, all scenarios on the emulator; the
cases passed, the timing passed (25 of 25), and the JVM's second shard failed only on group W
(481 of 482). The self-test on the emulator in 4 parts: 590 of 601 scenarios as expected, 11
problems; all 232 Android steps have a definition and ran on the emulator. The run took 27.9 min
(07:22:34 to 07:50:27 UTC); the tail was shard 2, which got a runner only at 07:35:52. Round 10's
groups AE, AF, AI and AJ pass (101, 113, 119, 245, 213); AG and AH do not and are now reported
(GEN-15: two attempts each). Grouped by cause; harness faults first.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 12 |
|---|---|---|---|---|
| AL | Two causes. (1) Group R again (its second attempt): the scenario began in landscape. The scenario before it in shard 7, "The panel is shown in the wide layout with the same order", rotates to landscape and passed. At this scenario's start `EmuWindow.userRotation(0)` wrote nothing and logged nothing, so `wm user-rotation` said `lock 0` and the settings held 0; yet at the launch the window manager logged `rotation changed to 1 from 0, lastOrientation=-1 userRotationMode=1 userRotation=1` (the app's insets 1700 × 800), and when the launcher came to the front at the end, `rotation changed to 0 from 1, lastOrientation=5 … userRotation=1`. The launcher asks for no sensor (`lastOrientation=5`). Likely the platform keeps the user rotation that held when such an activity came to the front and puts it back when an app comes to the front, over what was set meanwhile (AOSP's rotation reversion of `NOSENSOR` activities); the scenario before ended its app (`process.end()`) before it set the rotation 0, so the launcher came to the front with the rotation 1. Not confirmed: no platform source here. (2) Step 92 in landscape: the dialog placed its list of years at 92.5 to 427.5 pt but showed only its band from 200 to 320 pt (`Year picker visible`, two rows); 2026 was placed above the band and hidden. The step chose the direction from the placed years (2022 the least, so on to later years) and never showed 2026: "the date dialog's list of years has no year 2026". | time-and-sun-information "OK in the date picker sets the date and keeps the wall-clock time" (1) | (1) `EmuDevice.finish` sets the rotation 0 first, while the app may still be in front (`EmuWindow.leaving`, which never fails), then ends the app. After a launch or a return with no rotation pending, `EmuWindow.returned` checks the display against the scenario's rotation; where it shows the other one it logs what the window manager holds (`EmuWindow`, with the rotation lines of `dumpsys window displays`), sets the rotation again through the other one and waits for it; the launch fails if the display does not take it. (2) `Controls.yearScroll`: a placed entry is brought to the middle of the band that the dialog shows, also when it lies outside it; an entry that is not placed is approached by 0.8 of the list's own height. Unit tests with round 11's geometry (`ControlsTest`): the old rule's move for 2026 (on to later years by 0.8 of the band, 96 pt) leaves the entry outside the band, which the first test rejects. A self-test scenario "Step 92 picks a day of another year in the date dialog in landscape" (`@emulator`: on the JVM, Robolectric lays the landscape dialog's window out again at every frame once its list of years is open, and the wait for idle never ends; seen in this round's JVM run and not pursued). | Passes; the new self-test scenario passes. If a launch finds the other rotation, the `EmuWindow` line "at the app's launch the display is …" says what the window manager held. |
| AM | The instrumentation's process was killed as it started. The scenario before, 204 "holds when the app asks only while in use", passed and left the platform's permission dialog (`GrantPermissionsActivity` of the permission controller, translucent) in the app's task; `pm clear` removed the task (`CLOSE` transition of task 90 at 08:37:05.159), the next `am instrument` started at .488, and at 06.175 the platform's `Destroy timeout of remove-task, attempt to kill Task{… #90 … A=10234:com.sunshine.app}` killed the app's process 27994 forked at 06.156 for the instrumentation (`Killing 27994 … remove task`): "failed to attach". The permission controller was busy (a frame of 1292 ms). | self-test 205 "holds for a request of the GPS provider" (1) | The resets before each scenario (`emulator-run.mjs`) wait, at most about 5 s (25 looks 0.1 s apart), until `dumpsys activity activities` lists no task of the app (`A=<uid>:com.sunshine.app`), before the log is cleared; a task left is the warning `reset failed: the app's task`. Tests: the command's place and form, and the loop run in a shell against a fake `dumpsys`. | Passes. |
| AG | Reported (GEN-15; its two attempts were rounds 9 and 10). Round 11: the dialog opened at 10.858; at 10.962 the activity's window registered its callbacks again (the activity's and `ImeBackAnimationController`), at 10.964 a hide `HIDE_UNSPECIFIED_WINDOW`, and at 11.007 and 11.022 the keyboard started input on the dialog's window (`inputType=0`). The back key came at 11.022, the same ms as `onStartInputView`; the keyboard took it (`HIDE_SOFT_INPUT_REQUEST_HIDE_WITH_CONTROL`, `fromUser` true, 11.033), and the dialog's `navigationevent` callback was the top one again only at 11.034. AG's wait watched the activity window's keyboard motion and the window focus, not the keyboard's attaching to the dialog's window: the stage `controls` shows the keyboard at its first frame, and AF's `SOFT_INPUT_STATE_UNCHANGED` likely carries it to the dialog. | self-test 81 "closes an open dialog" (1) | None (reported). | Fails as now. |
| AH | Reported (GEN-15; its attempts were R in round 9 and AH in round 10). Round 11: the shell wrote `accelerometer_rotation` 0 and `user_rotation` 1 at 08:32:57.778 and .804 with the launcher in front, and `wm user-rotation` took it (no `EmuWindow` line); the app returned at 58.026 with no `rotation changed` line at all. `returned` first awaits the rotation, which failed with step 56's message (the display 800 × 1700 px, expected 1700 × 800), so AH's watch of 2 s never ran. Round 10's "who set it back" fits AL's likely cause: the platform put back, at the app's return, the user rotation that held when the launcher came to the front (a write by the system, so no `SettingsShellCmd` line). AL's fix does not touch a rotation that waits for the app's return. | self-test 45 "in the background reaches the app when it returns" (1) | None (reported). | Fails as now. |
| W, X, AK | As in round 10: the coarse position of approximate access (W, a conflict, reported); step 26's withdrawal (D9 gap 1), step 203's heading (R6), step 209 (D9 gap 1), step 27 without an accuracy (R5); 29 "allows access once" (AK, D9 gap 1). AK (2), now named by the messages: before the request the app held neither precise nor approximate access (flags `0x300`); after it the platform had granted approximate access as set by the user (`user set`) without a dialog, in 29 "fails on a choice…" and in 256. Why is not decided. | my-location "A tap on the ready button with approximate access…", "A withdrawn access found at a tap…", "An access withdrawn while the app was in the background…", "A reported heading…"; self-test 203 ×2, 235, 209, 27, 29 ×2, 256 (12) | Kept. | Fail as now. |

The delivered app's own start (review finding A-R5): `android/scripts/app-start.mjs`, at the end
of `android-device-cases` after the cases' report check, installs the delivered APK alone, turns
the network off and waits until no network is the default one (QA-6), starts the app by its
launcher intent without instrumentation, and checks within 30 s that its process lives and the
map screen is shown (`uiautomator dump`: the resource id `map-screen`), that the same process lives
5 s later, and that the log has no `FATAL EXCEPTION` of the app and no ANR of it; the job fails if
not. Design D7 and `android/README.md` describe it; `scripts/verify-local.sh` runs it beside the
emulator's steps (with KVM). Round 12 is its first run: expected to pass in about 30 s, its record
in `android/reports/emulator/app-start.*`.

What stays red after this round, by what is known now:

- The app (4 scenarios): W, the two withdrawals of step 26 (D9 gap 1), step 203's heading (R6).
- The self-test (10 problems expected of 602 scenarios): 81 (AG) and 45 (AH), reported; 27 (R5);
  203 ×2 and 235 (R6); 209 and 29 "allows access once" (D9 gap 1); 29 "fails on a choice…" and
  256 (AK (2), not decided).

The resets now cost about 0.1 to 0.3 s more a scenario (one `dumpsys activity activities`; one
`wm user-rotation` at the end), about 0.5 min a shard.

Checked without an emulator (package 40, round 6): `unit` (core 194, applib 792, harness 302,
app 56; among them `ControlsTest`'s two new tests; a first run lost its Gradle daemon to the
machine's memory limit and a second failed once on `OverlayEngineTest`'s 20 ms bound at 32 ms
while another build ran, and passed again alone) and `cases` passed; `selftest --complete` passed
on the JVM (558 scenarios; the new landscape scenario is `@emulator`); `style`, `build` (both
APKs with the test APK's code, Lint, Licensee), `node --test android/scripts/` (250, among them
`app-start.test.mjs` and the task wait's two) and `./scripts/verify-local.sh --quick` passed, and
`style` and `node --test android/scripts/` on a fresh clone of the branch. actionlint is not
installed here; the workflow file parses. Step 92 changed for the JVM too: the five Android
scenarios with the date dialog passed on the JVM, round 11's failure among them.
The emulator's own code (the rotation before the app's end, the check of the rotation at a
launch, the task wait, the app's start) runs only in CI: round 12 is its first run.

## Round 12 and 13: CI runs 50021376888 on c8d531a and 50039687485 on 38e78e5 (package 40, round 7)

Round 12 (PR run 50021376888 on `c8d531a`, 09:31:42 to 09:57:36 UTC, 25.9 min): 5 of 1296 tests
failed (1200 scenarios, 96 cases), the southern limit's scenario (AN) and the 4 known ones; the
timing passed (25 of 25); the JVM's second shard failed only on W. The self-test on the emulator:
591 of 601 as expected, 10 problems. Round 13 (PR run 50039687485 on `38e78e5`, 11:13:29 to
11:40:06 UTC, 26.6 min): 6 of 1296 failed, AN again and the least recently used tile's scenario
(AO) beside the 4 known ones; the timing passed (25 of 25); the JVM's first shard failed on the
self-test's 52, 33 and 35 (AQ), the second on W. The self-test on the emulator: 590 of 603 as
expected, 13 problems; all 232 Android steps ran on the emulator. No app code changed between
round 11 and round 12 (only CI's split of the unit tests). Self-test 45 (AH) passed in rounds 12
and 13 after round 6's rotation fix (the rotation set before the app's end); 81 (AG, reported)
passed in round 12 and failed in round 13 as in round 11. Round 11's AM (205) came back in round
12 and passed in round 13.

| Group | Cause | Scenarios (problems) | Fix | Expected in round 14 |
|---|---|---|---|---|
| AN | Step 52 was not idle within 60 s, the work in progress "point: horizon" (round 13: 63.3 s; the requests 2262 elevation tiles of zoom 10, 350 of 11, 93 of 12, 94 of 14, none twice). The spec asks for this volume: a horizon at 85.05° S on a plain of 500 m reads 3216 tiles (2680, 350, 92, 94) in about 735 batches (in the Alps 157 tiles in 22); no tile is read twice, no ray can stop early with H = 8849 m, and no cut by the sun's path is allowed, since a change of date keeps the horizon (INFO-2). Two things made it slow. (1) The device: the scenario was the first of shard 2 in rounds 11 to 13 (51.5 s, 70.7 s, 69.6 s; third in round 10, 42.8 s). In round 12 the boot's `BOOT_COMPLETED` completed about 15 s into it (after 43.7 s), in round 13 9 s into it (after 37.7 s), the processors 99 % busy (`/proc/pressure/cpu` some avg10 94 %) and Play services' persistent process not answering (an ANR). (2) The app: every answered tile waited for its file's sync and the index's commit before its waiters went on, and the next batch's io queued behind those writes (a collection every 0.35 s freeing about 30 MB of decoded tiles; `TileStore.write` waited 426 to 489 ms for its lock). Also the bands' sample spacing took the pixel size up to 89°, beyond the map's limit (111.0 M samples). | earth-and-coordinates "A stored view beyond the southern limit opens at the nearest valid latitude" (1 in each round) | `ElevationStore`: an answered tile (200 or 404) decides its waiters at once; one io task writes the answered tiles in their order; until written a tile stays at hand, so it is never requested twice (NETW-3; a unit test). `HorizonTrace`: the spacing stops at the map's limit (EARTH-2): 89.7 M samples, the same 3216 tiles (a unit test). `emulator-run.mjs`: the first scenario of every part waits as a timing scenario does (broadcasts idle, at most a quarter of the processors busy), for at most 30 s, never failing (`SETTLE`; design D6.3; a test with a fake adb). On the JVM, back to back, step 52's wait for idle took 17.2 and 15.3 s against 18.3 and 19.2 s before. | Passes, its log line "first scenario of the part: …" naming the wait. Its two attempts (GEN-15) were rounds 12 and 13: if it fails again it is reported with these numbers. |
| AO | Two map tiles of 40 MiB (step 17 pads a PNG with a private chunk of zeros before `IEND`) took the platform's decoder minutes: on the JVM 116 s and 49 s; on the emulator the first launch waited 147 s for the stored `13/4274/2891` (12:26:36 to 12:29:03) and the second launch more than 148 s for the answered `13/4275/2894`, until D6.3's 300 s stopped the scenario. The same decode of the image's chunks alone took 5 ms. The scenario took 161, 197 and 194 s in rounds 10 to 12, by how busy the processors were; in round 13 shard 1 ran 12 % slower as a whole (918 s against 740 s). | offline-regions "Over the limit the least recently used browsed map tile is removed, and no tile of a region" (1, round 13) | `MapTiles.imageChunks`: the decoder gets a PNG's chunks up to its last `IDAT`, then its `IEND`; the chunks between carry no pixel; bytes that are no PNG or whose chunks do not add up are decoded as they are. The tile is kept as the server sent it (KEEP-2). Unit tests: the padded tile shown, decoded from its image's chunks, kept whole; bytes with nothing to leave out unchanged. On the JVM the scenario takes 8.4 s instead of 178.5 s. | Passes in about 20 s. The shards' weights still count 188 s for it (`weights.json`); round 14's timings can rebalance them (`weights.mjs`). |
| AP | Step 92 in landscape (the self-test scenario of round 11's fix): the dialog's calendar shows a band of two rows of its month (248 to 320 pt in a window 400 pt high); the first two rows lie hidden behind the row of the toggle `December 2026`, and their days are buttons right of it and level with it. The step took the leftmost of them, `Thursday, December 3, 2026`, for the previous month's button: "cannot be tapped: no part of it is on the screen, also after scrolling". | self-test controls "Step 92 picks a day of another year in the date dialog in landscape" (1, round 13) | `Controls.monthButtonsIn`: the month buttons are the buttons that the window shows, right of the toggle and level with it, that select nothing. A unit test with round 13's geometry, which the old rule fails. | Passes. Days of the hidden rows (1, 2, 5, 6 of a month) cannot be tapped in that landscape window at all: Material 3's date picker, in the stub and in the app's date dialog alike, clips them, and only its text input reaches them. The self-test's 2026-06-21 lies in row 4; no scenario of the specs picks a date in landscape. |
| AQ | The stub's stages read the last view and the hint where the app no longer kept them (round 11's A-R3 moved them to `local.xml`): `#coordinates-text` and the headline showed `none`. On the JVM too (the first JVM shard's job failed on its self-test). | self-test 52 "stores the last view…", 33 "stores the settings…", 35 "stores the dismissed hint" (3, round 13) | `3cea83d` (the stub reads `local.xml`). | Pass, on the emulator and the JVM. |
| AM | Again in round 12 (the fix's attempt): the platform's `Destroy timeout of remove-task` for the app's task came 50 ms after the instrumentation started and killed its process ("failed to attach"); the task wait had found no task of the app listed. Passed in round 13. | self-test 205 "holds for a request of the GPS provider" (1, round 12) | None in this round. | Passes most runs; if it comes back it is reported (its two attempts are used). |
| AR | Once, round 12: the harness proof saw `log A:200 B:200 A-work` where it expects `A:200 A-work B:200` (each answer handled before the next). Passed in round 13; not diagnosed. | self-test base "Harness proof: two answers due at one instant arrive in the order of sending…" (1, round 12) | None. | Passes most runs; a second failure needs a look at `Idle`'s wait between two answers on the emulator. |
| AG, W, X, AK | As in round 11: 81 (AG, reported); W; step 26's withdrawals (D9 gap 1); step 203's heading (R6); 209 (D9 gap 1); 27 (R5); 29 ×2 and 256 (AK); 235. | the 4 app scenarios; self-test 81, 209, 27, 29 ×2, 203 ×2, 235, 256 | Kept. | Fail as now. |

What stays red after this round, by what is known now:

- The app (4 scenarios): W, the two withdrawals of step 26 (D9 gap 1), step 203's heading (R6).
- The self-test (9 problems expected of 603 scenarios): 81 (AG, reported), 209, 27, 29 ×2, 203 ×2,
  235, 256; 205 (AM) and the harness proof (AR) if they come back.

The wait before each part's first scenario costs 0 to 30 s a job (most boots should be quiet
within a few seconds of it); AO's fix saves about 3 min in its shard.

Checked without an emulator (package 40, round 7): `unit` of core (198), applib's other packages
(546), the harness (306) and the app (60), with the new tests; `style`, `build` (both APKs, Lint,
Licensee), `cases`, `node --test android/scripts/` (251), `node tools/checks/trust.mjs --check`
and `./scripts/verify-local.sh --quick` passed; the self-test feature `controls` on the JVM (57
as expected; the landscape scenario is `@emulator`); on the JVM AN (12.9 s) and AO (6.5 s) and
every scenario with step 92 (principles' one, screens-and-navigation's rotation, the whole of
time-and-sun-information, 146) passed. The emulator's side (the first scenario's wait, the
timings on the device, the landscape dialog) runs only in CI: round 14 is its first run.

## Round 14 and the final runs: CI run 50059357679 on 3533052, run 50068221377 on 9d46c64 (the lead)

Round 14 (PR run 50059357679 on `3533052`, 13:03:58 to 13:33:19 UTC, 29.4 min): 4 of 1296 tests
failed, the 4 known ones (W, step 26 twice, step 203); the timing passed (25 of 25); the JVM's
second shard failed only on W. The self-test on the emulator: 595 of 603 as expected, the 8
documented limits. AN, AO, AP and AQ passed; 81 (AG) and 45 (AH) passed. Its second attempt
failed in a unit test (AS) and was cancelled by the push of the fix.

Run 50068221377 on `9d46c64` ran three times. Attempt 1 (13:50:20 to 14:27:14 UTC): the same 4,
the same 8 limits of the self-test, the JVM 959 of 960, cases 96, timing 25 of 25; but shard 9
ran on a slow runner (AT) and reached its job's limit of 30 min after 17 of its 76 scenarios.
Attempt 2 (14:29:26 to 14:55:17 UTC, 25.9 min): the same 4 of 1296; the self-test the 8 limits
and the harness proof (AR) again. Attempt 3 (14:57:18 to 15:23:39 UTC, 26.4 min): the same 4 and
the southern limit's scenario (AN, its third failure: 97.9 s for the scenario, against 51.2, 59.9
and 83.5 s in round 14 and attempts 1 and 2); the self-test the 8 limits and step 253 once (AU);
the proof (AR) passed. In all three: cases 96 of 96, timing 25 of 25, the JVM 959 of 960 (W).

| Group | Cause | Scenarios (problems) | Fix | Expected next |
|---|---|---|---|---|
| AS | A unit test's end: `ElevationStore` handed the task that keeps answered tiles to the pools after `RealTasks.shutdown()`, and `RejectedExecutionException` reached the test (round 7's change, AN). | `PointAltitudeTest` (unit test, round 14's second attempt) | `02dd0dc`: the store ends its keeping when the pools refuse it; `ElevationStoreTest` refuses the task and failed before the fix | passes |
| AT | A slow runner: shard 9's emulator booted in 211 s (21 to 48 s on every other runner of rounds 6 to 14) and each scenario took 5 to 10 times as long as in round 14 (the attribution card's scenarios 35 to 45 s against 6 to 7 s); the job's 30 min ended after 17 of 76 scenarios; on it the swatch of unknown on Fog exceeded step 79's 60 s (`overlay background`, 140 s against 11 s in round 14). | shard 9 of attempt 1 | none: nothing in the code; the other attempts ran on normal runners | – |
| AR | Second time (attempt 2 on `9d46c64`, after round 12): `log A:200 B:200 A-work`. Cause: `Idle.waitFor` fires the next due timer of S before it reads `Busy`, so B's answer (due at the same instant) is delivered while the computation that A's handling started still runs on the pool; it shows only when that thread starts late. STEPS 5.4 asks only that answers due at one instant arrive in the order of sending, each complete before the next, which the harness does; design D5.4 ("each followed by a wait for idle") and the proof ("each handled before the next") say more. | self-test base "Harness proof: two answers due at one instant …" | Tried, not kept (the lead, not committed): with the stub's computation taking 300 ms the proof failed on the JVM on every run; with the wait firing a due timer only when `Busy` counts nothing it passed, and the whole JVM self-test passed; but answers then also wait for the elevation store's writes and the calculations between them: on the JVM the southern limit's scenario took 22.4 s instead of 5.9 s and the region downloads' scenarios 5.0 to 7.0 s instead of 1.3 to 3.3 s, which would take AN far past 60 s on the emulator. Reported for the product owner: keep the harness as STEPS 5.4 asks and correct D5.4 and the proof, or make the wait as D5.4 says and give the tile-heavy scenarios the time | comes and goes (2 of 7 runs) |
| AN | Third failure (attempt 3 on `9d46c64`): step 52 not idle within 60 s, `point: horizon`. Its two attempts at a fix are used (rounds 12 and 13: the wait for a quiet device, then each tile written after the calculation has it). On the emulator the scenario took 51 to 98 s in the last four runs; the spec asks for about 3216 elevation tiles there | earth-and-coordinates "A stored view beyond the southern limit …" | reported (GEN-15) | comes and goes |
| AU | Once (attempt 3): step 253's `am start --windowingMode 5` answered `Activity not started, intent has been delivered to currently running top-most instance`, so the window stayed 1280 × 800 dp on the tablet profile | self-test platform "Step 253 shows the app in free windows on a tablet" | none (first time) | comes and goes |
