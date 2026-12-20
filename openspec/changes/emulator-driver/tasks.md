## 1. Stage 1: the spike

- [x] 1.1 `:agent` module, build type `agent` of `:app`, `AgentApplication`; `apk.mjs`: the delivered APK holds no class of `:agent`, `:harness`, `:driver`.
- [x] 1.2 `:driver`, self-instrumenting; its provider and the attach (D3); an agent without a driver ends its process.
- [x] 1.3 Compose's test clock in the agent (`WindowRecomposerPolicy`); one snapshot of the semantics tree.
- [x] 1.4 The spike green on CI on API 37 and 31 (run 50495012035): attach, the agent's recomposer took the window, T moved by 2 s on the driver's call, `#location-button` read through the agent.
- [ ] 1.5 The probe of step 54's task removal and of the job scheduler (D6): moved to stage 4.

## 2. Stage 2: `AppSide` (design-stages-2-3.md S2-D7, ten commits)

- [x] 2.1 Interfaces, `LocalUiSource`, `LocalNode`.
- [x] 2.2 Readers of bounds and entries.
- [x] 2.3 `A11y` and the walks in the steps.
- [x] 2.4 Text and fonts.
- [x] 2.5 Actions.
- [x] 2.6 Input.
- [x] 2.7 Time and idle.
- [x] 2.8 `AppProbe`, `AppStore`.
- [x] 2.9 `LocalDevice`; `ScenarioRun` over `Device` and `AppSide`.
- [x] 2.10 The boundary rule; strict mode; the strict self-test (every scenario as meant) and the strict JVM run (977/977) green; the codec moved to 3.1.

## 3. Stage 3: the remote side (design-stages-2-3.md R13)

- [x] 3.1 3a: `Rpc` 2, the codec, `RemoteAppSide`, the agent's core, the seam, one queue of S, in a loopback on the JVM; the JVM suite green in loopback.
  - [x] 3a.1 `Rpc` 2 with its loopback through a `Parcel`, the three kinds of failure, large payloads in shared memory; the codec (S2-D3) and its two unit tests.
  - [x] 3a.2 `AgentCore` serving `ui`; `RemoteUiSource` (snapshot, generations, `StaleNode`); the self-test in loopback.
  - [x] 3a.3 `AppTime`, `AppProbe`, `AppStore` remote; errors; the JVM suite in loopback.
  - [x] 3a.4 The remote seam; the JVM suite with the seam in loopback.
    - [x] First part: S as one queue with the app's timers as calls, HTTP, the hook's reports, the storage's conditions; the self-test and the JVM suite with side and seam in loopback.
    - [x] Second part: the app's uncaught exceptions, the horizons (asked before each creation of the activity), `close`, the graph's rebuild and end across the seam; the connectivity crosses in 3b (design-stages-2-3.md, "Stage 3a as built").
  - [x] 3a.5 The view-based parts on Robolectric as far as it carries them: the roots from the views (`WindowInspector`) and `ViewTouch`; the self-test and the JVM suite with side and seam in loopback and `--touch view`; the agent's clock, keys and back are 3b.3's.
- [x] 3.2 3b: the driver's runner and the host's run; a capability without lifecycle green on the driver; the budget measured. What stays red from the driver belongs to stage 4 (the process's steps 51 on a running app, 54, 55, 57 to 61, 209, 252, 254) or is a fact of API 31 (step 141).
  - [x] 3b.1 The attach with the start state (S, attach number, network, stage) applied before the platform; "no run" at once, the task removed and the process ended; the windows through `WindowInspector` without `hidden_api_policy`; the spike's test green on API 37 and 31 (design-stages-2-3.md, "Stage 3b as built").
  - [x] 3b.2 The agent's side over the views and `TestClock`; `DriverDevice` and `DriverScenario` over `RemoteAppSide` with the seam; the creations as reports; the shared source set; three `map-screen` scenarios without input green from the driver on API 37 and 31 (design-stages-2-3.md, "Stage 3b as built").
  - [x] 3b.3 Input from the driver (design-stages-2-3.md, "Stage 3b as built", 3b.3).
    - [x] Keys and back through the driver's injection (`world.platformKey`), the moves after them in the agent, the keyboard's motion in the agent, the insets and the touch mode through the probe, the agent's default handler for the app's exceptions; taps, drags, typing and back green from the driver on API 37 and 31, 15 of 15 scenarios with the keyboard shown when Search opens (CI run 50581664659).
    - [x] The map's gestures and a double tap told apart from a single tap, over the last view stored before the launch (3b.5's store): 14 `map-screen` scenarios green from the driver on API 37 and 31 (CI run 50592770446).
    - [x] The window's size and rotation in `DriverDevice`: `EmuWindow` shared over `WindowApp`, the app read through the probe (`windowState`, `drainMain`, the zone's broadcast); rotation, dark mode and zone scenarios green from the driver on API 37 and 31 (design-stages-2-3.md, "3b (window)"). Open: step 49's language on API 37, step 44's wide windows on API 31 without `emulator-run.mjs`.
    - [x] Harness failures from the driver named as the harness's, not as the app's end (`AppSide.appInThisProcess`).
    - [x] `Device.Positions` on the driver (step 118): `EmuPositions` and `EmuDialog` shared over `LocationApp`, the app's requests of permissions reported by the agent, the driver's providers, the step's wait on the app's taking (the driver's own listener is throttled as a background process's); 36 of 60 `my-location` scenarios green from the driver on API 31, 37 on API 37 (CI run 50613125131; design-stages-2-3.md, "3b (location)").
    - [x] The app's taking of a position from the driver (steps 157, 206), the approximate notice (step 100) and the pulsing (step 159): green on API 31 and 37 since the warning that location is off is closed; the driver's shots wait for a still screen (step 139) (design-stages-2-3.md, "3b (location, continued)").
    - [x] The platform's dialog that asks to allow notifications from the driver (`DriverNotices`; step 118 in "A location notice does not block the map" green on API 31 and 37, CI run 50619061321).
    - [x] Approximate access on API 31 (step 141: a fact of API 31, whose location service checks FINE_LOCATION's app-op for an approximate registration; stays red and is reported, design-stages-2-3.md "3b (location, continued)").
    - [x] What the app opened (`Device.Opened.all`, steps 111 to 113: the agent's application reports a start outside the app instead of making it; 11 of 11 on API 31 and 37, spike run 50621818898), the app's notifications, channels and foreground job (`EmuNotices` shared over `NoticesApp`) with the job scheduler (`AppJobs` in the agent, `DriverJobs`; the six notification scenarios green where their device tags put them, spike run 50623531193), the compass (step 203: `EmuCompass` shared over `CompassApp`, the mode's package a substring of both packages; 4 of 4 on API 37, spike run 50622374901) (design-stages-2-3.md, "3b (opened, notices)").
    - [x] The bundled fonts (step 138) cross as names and bytes (design-stages-2-3.md, "3b (fonts)").
    - [x] `emulator-run.mjs --driver` starts the scenarios and the self-test from the driver, with a node test (design-stages-2-3.md, "3b (host)"); run on CI for my-location: 53 of 60, the rest stage 4 and the known limits (spike run 50625201351).
    - [x] The app's files and the storage's conditions (`DriverFiles`: steps 38, 42 by `pm clear`, 43) and the installed app (`EmuInstalled` shared over `InstalledApp`: steps 183, 184, 212, 259, 263) from the driver; the agent build without AndroidX Test's `REORDER_TASKS`; `privacy` 7 of 7, the low-storage and cache scenarios green, the rest of `storage` and `platform-android` stops at stage 4's steps (spike run 50629303688; design-stages-2-3.md, "3b (files, installed)"). Open for stage 4: a process of the app that attached before any launch ("the agent is not ready", step 257).
    - [x] Step 259 in the in-process run: the settings' file read before the platform wrote it (`apply()` is written 100 ms later or more); the step flushes the app's preferences first (design-stages-2-3.md, "Investigation: step 259").
    - [x] Typing over a composing region: on API 31 a second typing's first commit replaced `eig` (step 163 saw 1 request, 4 of 24 runs); each commit ends the composing text first: 20 of 20 (design-stages-2-3.md, "Investigation: step 163").
  - [x] 3b.4 The seam on the device: the watchdog (`AgentLink`), the death link, one-way reports with flow control and the barrier, the network while the app runs; the request and network scenarios that launch without stored files green from the driver on API 37 and 31 (design-stages-2-3.md, "Stage 3b as built", 3b.4). `map-screen`'s request scenarios and the self-test stage whose tap throws follow with 3b.5.
  - [x] 3b.5 The app's files while it does not run (`StoreProvider` in the process `:store`, `DriverStore`; the fallback of the main process with a flag not taken, design-stages-2-3.md "Stage 3b as built", 3b.5); the self-test's stub through `AgentComponentFactory`, its stage with the start state, its plan and release through the seam (`StubWorld`); `map-screen`'s gesture and request scenarios over a stored view and 36 of `selftest-base`'s 38 scenarios on the stub as meant from the driver on API 37 and 31 (the two others are lifecycle stages: stage 4).
  - [x] 3b.6 The budget: `map-screen` and `time` in-process and from the driver on one emulator; the driver 0.70 s and 0.05 s a scenario faster over the scenarios that pass in both, every scenario that fails only from the driver stops at a stage-4 step; the Binder calls counted in the phases; candidates for change 7 listed (design-stages-2-3.md, "3b.6: the budget"; spike run 50628583453).

## 4. Stage 4: the lifecycle for real

The steps follow design-stages-4-5.md section 6 (L1 to L11), adjusted by its section 5a.

- [x] 4.0 The probes P1 to P7 on API 37, 31 and 29 (design-stages-4-5.md section 5a).
- [x] 4.1 Arrivals (L2: `world.arrived` held until the step thread takes the process, the expected starts, an unexpected start named by its hosting type), the end window (L3: `expectEnd(reason)`, the death notice, `exit-info`), the cleanup by attach number (S's timers, requests, the snapshot's generation by process), `seam.die`. Built (design-stages-4-5.md 5b); the arrivals are proven on CI with 4.2's steps, the end window and `seam.die` by 4.3's steps (5c).
- [ ] 4.2 Steps 51 on a running app, 55, 56, 57 and 252 from the driver; the freezer off (L8). The steps are built and pass on CI (API 37 all; API 31 all but the split screen's, which needs 12L); the freezer is not off: the setting applies only after a reboot (5b), which 4.7 decides.
- [x] 4.3 Steps 54, 58, 59, 61, 254 with the exit-reason checks. Built and on CI (5c): every scenario that needs only these steps passes on API 37 and 29 (step 54 on API 29: run 50660288792) and on API 31 but two one-off failures (5c). The self-tests that read the stub's log across a real end (D9) and step 42 on API 29 and 31 (`POST_NOTIFICATIONS`) are built with 4.4 (5d); step 177's read-only check after an interrupted write (5c) goes to 4.5.
- [ ] 4.4 L6: the real WorkManager over the scheduler; `AppJobs` and `AgentJobs` removed. Built (5d): the agent's real WorkManager, `DriverJobs` with the job id from `dumpsys jobscheduler`, airplane mode, the components reset, the stub's state in the world (D9), step 42 below API 33; `AgentJobs` reports WorkManager's record (no `AppJobs` on the driver; the in-process runner keeps them). Proven on CI (API 31): the D9 self-tests but step 61's, step 42, the time zone scenario. Second round (5e): WorkManager's `SystemForegroundDispatcher` stopped the forced work (reason 7), so the device's network is on, validated, while the driver runs the app's work in an online world; WorkManager's clock is S and a forced run waits for the work's due time; the screen is woken by `PowerManager.isInteractive` (the API 29 OutOfMemoryError was `dumpsys power` read whole); step 177 reads after an interrupted write. Spike run 50672452028: API 31 76 of 89 (was 70), the downloads pass but the two resumes after a process end, which get their forced run only after the step's advance (the S timer at the due time is built, 5e third round). Third round (5e): a cut run is owed at once, the forced start's mark comes before the start, a process end clears a given-up start; spike run 50681373296: the first resume passes on API 37, no download scenario regressed. Open: the resumes on 31 and 29 and the platform's resume on 37 (WorkManager's `ForceStopRunnable` reads S's clock and takes every start for one after a force stop; the platform trims the app's empty process on API 31), step 61's self-test and its "after part of it" race on 31 and 29. Revised design (5g, N1–N7): probes N-a to N-c, N-e measured (spike run 50685848984, 5g.11); N6 (the force-stop stamp in real time) and N5 (WorkManager's delayed starts on S) built; the driver's device validated with no probe and nothing leaving it, set up by `emulator-run.mjs` (5g.12). N-d (runs 50687788757, 50689687372): the 11 work scenarios pass on API 37 and 31 (31: but the notification permission's, which needs API 33), both resumes among them; no force stop detected after step 58. `DriverDevice.mirror` built (5g step 4): the scenarios of steps 5 and 7 without work pass on 37 and 31. `DriverJobs` by 5g.5's table built (5g step 5): the soft run, no `-f`, no `timeout`; 36 of 36 on API 37, 35 of 36 on 29 (the one of API 33), 34 of 36 on 31 (one race of the soft run after step 5, answered by a bounded retry that awaits its run; one scenario of API 33). Open: the retry on CI (run 50692272567); the mirror's non-work scenarios on API 29 by their own profile; 5g steps 6 to 8.
- [ ] 4.5 Step 26 after the launch, L7 (grant once) with its self-test, L9; three known limits removed. Built (5f): step 26 after the launch through the settings (background, change, return; a withdrawal is an expected end, `PERMISSION CHANGE`), the wait for a grant once's end before each start of the app (L7's first end). Spike run 50679667191: the three my-location scenarios pass on API 37, 31 and 29, step 29's once self-test on 37 and 31. Open: L7's 60 s timer and its self-test, the waits before a forced job, step 52 and `:store`, L9, P7; the entries stay until the driver's job gates them (4.7) or 4.8, since the in-process runner still fails them.
- [ ] 4.6 L10: the update build (version code 101) and step 209; the fourth known limit removed.
- [ ] 4.7 The lifecycle set (D8) in its own CI job.
- [ ] 4.8 L1: everything on the driver after the full A/B, as the product owner decided (2026-12-20); the in-process runner and the ghosts deleted.
- [ ] 4.9 L11: the known-limits gate removed.

## 5. Stage 5: restarts

- [ ] 5.1 D7: the driver's world saved, the host's reboot and resume; steps 60 and 219 green.

## 6. Stage 6: close

- [ ] 6.1 STEPS.md 1.6 (D10), approved by the product owner in the pull request.
- [ ] 6.2 With the list empty, the known-limits gate removed (decision 4).
- [ ] 6.3 CI on the pull request passes.
