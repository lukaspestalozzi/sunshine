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
