# Generation report: the iPhone app (GEN-16)

The iPhone and iPad app of Sunshine, version `0.1.0` (build 100), generated from spec draft 0.14 by
the change `ios-app`. Generation branch `claude/project-thread-c05k33`, pull request
[60](https://github.com/lukaspestalozzi/sunshine/pull/60), from `main` at `f90e60e`.
The run used the shared requirements, scenarios, steps and checks and changed none of them. Its
helpers may not read the code of the website or of the Android app (GEN-7).

Written on 22 and 23 December 2026. On 24 December `main` with draft 0.15 (pull request 62, change
`test-tiers`) was merged into the branch and the iOS jobs were connected to its job `plan`; the app did not
change. The last commit's own run is in the pull request's checks.

**In short**

- The whole app is written, with every rule of sections 1 to 5 and 6.2 of the spec.
- On Linux 1121 unit tests and 96 of 96 cases pass, and on the model of the device 784 scenarios, with none
  failed. The model leaves out 185 that need the simulator. All 25 timing scenarios pass there too.
- The model is no evidence for the app on an iPhone. In CI's round 12 on the simulator
  964 of 969 scenarios passed, all 25 timing scenarios and all 96 cases. The five failures came from the
  test tools or the simulator, not from the app. They are repaired. In the last run before draft 0.15, on
  `e1a516aa`, every scenario and case passed, and 66 of 66 scenarios on iOS 27.2.
- No iPhone was used. All 39 manual checks are open. The code that asks iOS to go on with a download
  in the background has never run, because the simulator refuses it.
- At Interlaken on 21 December 2025 the app on the simulator shows `Sunshine 10:09–14:51, 15:11–15:52`
  with the pinned tiles.

## 1 State against GEN-15

| Point of GEN-15 | On Linux, in a fresh clone of `818baea8` | In CI, on the simulator |
| --- | --- | --- |
| Every scenario and case passes, apart from conflicts (QA-2) | 96 of 96 cases. iOS has 994 behaviour scenarios, 25 of them timing scenarios. On the model 784 of the 969 others pass, 0 fail, and 185 need the simulator; the 25 pass. No conflict with the spec is known. | Round 12 (`b10159b6`): 964 of 969, the timing 25 of 25, the cases 96 of 96. No failure of the app; the five are in section 7. On `e1a516aa` all passed. |
| Strict validation, scenario check, rule check, report check, lock | Strict validation, the scenario check and the rule check pass. The report check of the cases and of the model's run passes. | All pass; the report check finds the test report complete, in round 12 red for the five, on `e1a516aa` green. |
| The tests are shown stable in CI's configuration | – | Round 12, and the 892 scenarios of the five parts once more with a new process for each (section 7). What came and went has its cause and a repair. |
| The app shows the two sun periods of `ref-60` at Interlaken on 21 December 2025, on the pinned tiles | Passes on the model. | Passes, and the pictures show it (`ios-gallery-restarts`). |
| A review with a fresh context, each finding fixed or reported | An early review (r1) of the app's code found six defects; all are fixed (section 6.3). | Eight reviews of the finished code; every finding is fixed or reported (section 6.4). |
| CI has built the deliverable (a simulator build) | – | The job `ios-build` makes the artifact `ios-simulator-app`. CI also starts it without a network. |
| The documents match the implementation | A helper compared every statement with the code (section 6.4). | – |
| The pull request is ready for review, CI green apart from conflicts | – | Marked ready on 23 December after the run on `e1a516aa`, and again only after the run on the merge of draft 0.15. |
| The generation report is written | This file. | – |

## 2 Time and usage

Times are UTC, on 22 December 2026 where no date is given, from the merge commits (`merge: ios package NN`). A helper's
start is not recorded, so a step runs from the merge before it to its own last merge.

| Step | When | Wall clock | Packages | Usage |
| --- | --- | --- | --- | --- |
| Design D1 to D10, tasks, 43 briefs (architect i00, Fable) | 10:45–11:24 | 39 min | 1 | not recorded |
| Wave 1: toolchain and seam (01), spikes (01b) | 11:24–12:12 | 48 min | 2 | not recorded |
| Wave 2: harness, case runner, skeleton (02 to 04) | 12:12–13:05 | 53 min | 3 | not recorded |
| Wave 3: simulator run, steps, calculations, network, look, Apple platform (05 to 19, 42), harness round h1, in five batches; wave 4's 20 and 22 beside it | 13:05–16:00 | 2 h 55 min | 17 | not recorded |
| Rest of waves 3 and 4: map and timing steps, engine, settings, time, chrome (13, 21, 23, 24, 26) | 16:00–16:54 | 54 min | 5 | not recorded |
| Wave 5, first part: search, sunshine at the crosshair, overlay, location, debug box (25, 27 to 30) | 16:54–17:52 | 58 min | 5 | not recorded |
| Wave 5, second part: download, `Offline maps`, windows and restoration (31 to 33); the early review's repairs | 17:52–18:55 | 1 h 3 min | 3 | not recorded |
| Wave 6: closing on the simulator (34 to 40), rounds 7 to 12 | 22 December 18:55 – 23 December 07:38 | 12 h 43 min | 7 | not recorded |
| Wave 7: release (41), the final review, the audit of isolation; from 21:45 beside wave 6 | 23 December, from 07:38 | the last run is open | 1 | not recorded |

To the merge of 18:55 the run took 8 h 10 min of wall clock. The app has about 40 000 lines of Swift
with its harness, and 19 000 lines of unit tests.

Waiting for macOS runners cost more time than anything else on the simulator's side. GitHub runs at
most 20 jobs of the account at once, 5 of them on macOS. Three of the first seven rounds got no
runner for the self-test (`docs/generation/ios-simulator-rounds.md`).

## 3 The questions of phase 1

Asked before the run; answered by the product owner on 22 December 2026. The full text is in
`docs/generation/ios-preparation.md`.

| # | Question | Answer |
| --- | --- | --- |
| 1 | Spec 0.14 before the run? | Yes, merged before the go. |
| 2 | How to try the app? | No Apple Developer account for now. CI gives pictures and the simulator build. The 39 manual checks stay open, and so does whether `com.sunshine.app` is free. |
| 3 | What may `main` take during the run? | Merges that concern only the website or Android. |
| 4 | The other terms | As for Android: no cap on usage; Opus for helpers, Fable for the design and the final review; version 0.1.0; one pull request. |

The go came at 10:45 UTC. During the run you were asked nothing. At 12:15 UTC you asked for an hourly
report with an estimate of the end.

### What the spikes decided

Six measurements on GitHub's macOS runners chose how the harness works on the simulator. The rules
and the numbers are in `docs/generation/ios-spikes.md`.

| Spike | Decision |
| --- | --- |
| S1 touches | Real touches by an XCUITest outside the app. A tap takes 0.52 s, a drag 0.76 s. A pinch goes into the app as touch samples, because XCUITest's pinch was 5 pt off its centre. |
| S2 pixels | Read inside the app. On the iPhone 17 every colour was exact. |
| S3 location | iOS's own permission dialog is real, 20 of 20 times on both systems. Approximate access is simulated: its switch could not be used in the dialog. |
| S4 closing the app | The scene's activity restores the app, 10 of 10. After a user closes the app its state is gone, 5 of 5, as APPLE-3 expects. |
| S5 settings and windows | Text size, Reduce Motion, bold text and contrast are set for real. The iPad's window of 590 × 820 pt is simulated, the others are real. |
| S6 timing | One value can be 4 times another on the same Mac, so a timing scenario takes the median of 5 runs. |

## 4 Contradictions and everyday gaps

The website's report lists those that hold for every platform. Below are iOS's own. "Who meets it"
is the user or the tests.

### 4.1 Gaps found by the design, with their outcomes (G1 to G16)

| # | Gap | Who meets it | Reading and outcome |
| --- | --- | --- | --- |
| G1 | A trial had seen iOS keep an app's state after the user closed it, against APPLE-3. | user | Settled by S4: the state is gone after a user's close. The step "the app is closed" uses a launch flag, because no command performs the swipe. |
| G2 | The simulator refuses the background task that APPLE-3 asks for. | user | The app's side runs against a simulated task. The real task has never run. |
| G3 | No command gives approximate access. | tests | Simulated (S3). |
| G4 | The simulator gives positions without accuracy or age. | tests | Positions are simulated, the permission is real. |
| G5 | "Clears the app's data" and "the device restarts" have no exact meaning on iOS. | tests | The first removes the app and installs it again. The second restarts the simulator and opens the app from its icon. |
| G6 | "Allow Once" ends when iOS decides. | user | Confirmed by S3: the next launch asks again, 5 of 5. |
| G7 | A window's size may have no device on a version of iOS. | tests | 375 × 667 has a device on both versions tried. The rule stays: without a device the scenario counts as not run. |
| G8 | DX-1 wants the app to run locally; that needs a Mac. | developer | `ios/README.md` gives the commands for Linux and for a Mac, and how to open CI's build. |
| G9 | The local check cannot run the macOS jobs on Linux. | developer | It runs every Linux step and names the skipped ones. |
| G10 | VoiceOver does not run in the simulator. | user | The tree that VoiceOver reads is tested. VoiceOver itself is a manual check. |
| G11 | UIKit's own clock cannot be simulated. | tests | The app times nothing through UIKit. |
| G12 | 16 steps have no scenario on iOS. | tests | They have definitions and self-test scenarios. |
| G13 | Some keys assume a hardware keyboard. | tests | Return is tapped on the screen's keyboard. Enter, Escape and Backspace go into the app as input (S5). |
| G14 | A real touch cannot reach a point under a floating element. | tests | The step fails and names the element that covers the point. No scenario does this. |
| G15 | The simulator has the Mac's time zone. | tests | The zone is simulated. |
| G16 | DX-3's 20 min for a pull request's checks. | developer | Not met, as the design expected (section 9). |

### 4.2 Readings taken while building

| Rules | Gap | Reading | Test |
| --- | --- | --- | --- |
| VIEW-8, OVL-7 | OVL-7 lists when the whole day's computation stops, and does not name a moving camera. VIEW-8 says that nothing is computed while the camera moves. | The day pauses while the camera moves. | `OverlayEngineTests` |
| INFO-8, CLOCK-3 | A day can end at 01:00 where a clock change skips midnight. | The last sun period still ends at `00:00`. | `PointModelTests` |
| INFO-3 | A zone can skip a whole date (Apia, 30 December 2011). | The date dialog's choice gives the next day at the same time. | `SelectionTests` |
| INFO-3 | A clock change can fall exactly on the start of a day (Beirut, 30 March 2025). | The time chip does not mark it. | `PanelTests` |
| STATE-2, NETW-6 | iOS can report a network that reaches nothing. | Two silent servers of three count as offline. In front, one request then goes out every 4 s, to the three servers in turn. | `ConnectivityTests` |
| NETW-8 | Waits should grow, but STATE-2 wants the return of the network noticed within 5 s. | The 4 s of the row above do not grow. | `ConnectivityTests` |
| POS-4, POS-5 | With approximate access iOS gives a new position only rarely. | A first position up to 20 min old is accepted. That iOS behaves so is an assumption that no test could check. | `LocationStateTests` |
| NETW-6 | URLSession says nothing of an answer before some of its body has come. | Headers without any body count as no data. A server that sends its headers and then waits for seconds is given up too early by the time that the headers took. | `HttpTests` |
| REG-4 | The margin around a region has no shape. | A region takes every elevation tile that holds a height within the margin of the area's rectangle. | `RegionsTests` |
| REG-3 | The estimate gives a duration; the servers' limits hold for each kind of tile. | A small region can take longer than the estimate, because its elevation tiles follow its map tiles. | – |

### 4.3 Conflicts (QA-2)

None is known, neither on Linux nor on the simulator.

## 5 Decisions a user could notice

All are in [`../implementation-overview.md`](../implementation-overview.md): the column iOS for the
website's 40 decisions, and the table "iOS's own decisions" (I1 to I39).

Decisions of earlier generations that iOS does not follow, because the platform or the draft
differs: 1 (version), 8 (date and clock dialogs), 10 (keys, panning by assistive technology), 13
(compute threads), 14 (one message that cannot occur), 15 (three lines of the debug box), 20 (chips
at large text), 24 (memory and storage), 25 (location switched off), 36 (timing records). Of
Android's own, A13 (the opacity acts while its slider moves) and A18 (how tiles are stored).

The two you may want to look at first:

- For assistive technology the map offers zooming but no panning. Android offers both.
- The notice for approximate location has no `Settings` button. Android's has one.

## 6 What was not run, and what a test does not prove

### 6.1 Checks not run

- **The 39 manual checks** (QA-7, `docs/manual-checks.md`) are all open. They need an iPhone, and an
  iPhone needs a signed app. How to run them: `ios/README.md`, "The manual checks (QA-7)".
- **The background download on a real device.** The code asks iOS for the task and is tested up to
  that call. What iOS then shows and when it stops the task is unknown.
- **Most scenarios on iOS 27.** The report's scenarios run on iOS 26.5 with Xcode 26.6 (runner
  `macos-26-intel`), which is APPLE-1's lowest version. The job `ios27` builds with Xcode 27 and runs
  about 65 of them on iOS 27. The design had planned it the other way round; the runners with Xcode 27
  mostly did not start. On iOS 27.2 all 66 pass (round 12), and so did the 36 of `platform-ios`
  (run 51248869789).
- **The delivered app with its state given back by iOS.** `Sunshine.app` itself is only started twice,
  without a network, and must live and show something (`sim start` in the job `ios-restarts`). The
  scenarios, also those in which iOS gives the state back, run the harness's app.
- **Three self-test scenarios** for the iPad's full-screen window run in no job.
- **Android's emulator run** cannot run in this container, which has no KVM. CI runs it. All other
  Android steps of the local check run here since the SDK was installed.

### 6.2 What the simulator models

The full list of what is simulated, or read in the app instead of on the screen, is the table of design
D6.6 (`openspec/changes/ios-app/design.md`, GEN-19); [`../../ios/README.md`](../../ios/README.md), "What
the simulator cannot show", has it shorter. The most important:

- **Simulated:** the network, positions, approximate access, low storage, the background task, a
  screen reader, a pinch or turn with two fingers, the user closing the app.
- **Read in the app:** the readable states (the strip, the tape, the position's dot, the location
  button), the camera, the counts of computations and of tiles read, stored data, separate lines of
  text, the keyboard's focus. A view that draws something else than its model says can pass such a step.
  Colours and texts are read from what is drawn or from what assistive technology gets.
- **Text** is the label that assistive technology gets: text that is drawn cut off passes.
- **The harness's app** stands for the delivered app in every scenario. Its code is the same but for the
  start and the platform behind it.
- **Touch targets** are the accessibility frames of the controls: a hit area smaller than its frame
  passes.
- **Short drags** (under 24 pt) and drags that leave the window are touch samples given to the app.

The model of the device on Linux is a fast check for the developer. No result of it is in the test
report.

One step proves less than its words: on the simulator, step 256 checks that the app does not ask for
reduced accuracy by default, not what iOS answers.

### 6.3 Findings of the early review (r1)

A reviewer read the app's code at the end of wave 5. All six findings are fixed, each with a test.

| Finding | Rule | Fixed in |
| --- | --- | --- |
| The overlay's day kept computing and asking for tiles while the camera moved. | VIEW-8 | `46a8058d` |
| The last sun period ended at 01:00 where a clock change skips midnight. | INFO-8, CLOCK-3 | `2328e775` |
| Resizing the window pushed computed days out of memory. | OVL-8, BUDGET-4 | `d6f2082c` |
| While the map moved, the strip of a new date showed the last step of the day before. | PRIN-2, INFO-6 | `76879a78` |
| A long pan queued the altitude tiles of every place it passed. | NETW-4, PRIN-4 | `054a1b94` |
| On a network without internet each elevation tile waited for its own timeout. | NETW-6, STATE-2 | `748721a8` |

Four more repairs came from other packages at the same time: a failed tile of a region keeps its own
wait (`ec7d35b6`); nothing on the map covers another element at the largest text (`ca8c6aa0`);
`Offline maps` no longer holds on to an app that ended (`595289f5`); the harness reads stored data
while the app is closed (`1fd06a84`).

### 6.4 Findings of the final review

Seven reviewers with a fresh context (Fable) read the app and its tests in the night to 23 December, at
`5bcf8187`, `77c0f083`, `d32c2497` and `a34ee58c`: four read the app, two the tests, one both. They found no wrong result, loss of data
or crash in the app, and two test steps that proved nothing. Every finding was fixed or is listed under
"left as it is".

| Finding in the app | Rule | Fixed in |
| --- | --- | --- |
| One server down and one lost request to another put the app offline until the first server came back. | STATE-2, NETW-8 | `adc6d2ea`, `217fb9ad` |
| Every request told the servers the languages of the device, and Photon named the places in the first of them. | NETW-7, PRIVACY-2 | `6748c753` |
| At 310 % text in small and low windows the offline notice lay over the crosshair or ran out of the window, buttons lay over the toggle, and in landscape the panel showed only its chips. | LOOK-5, VIEW-11 | `d6bb0276` |
| A slow answer on a kept connection counted as a missing connection after 10 s. | NETW-6 | `1a8d8e04` |
| Waits did not count the time that the device slept. | NETW-8, NETW-9 | `512487d8` |
| A flung time tape stopped within half a second. | INFO-5 | `678680a5` |
| The background task's names did not follow the bundle identifier. | APPLE-1, APPLE-3 | `1f046c90` |
| Offline, a search text with a saved answer used up one internet check. | STATE-2 | `550c136b` |
| At 310 % the notice line of `Search` left the list almost no room in a low window. | LOOK-5 | `c265a9ca` |
| A finger that landed during a double tap's zoom ended it between two levels. | VIEW-6 | `977737c2` |
| Where two states of the strip met inside a pixel, that pixel was lighter than both. | LOOK-1 | `bef38a9d` |
| At the largest text sizes `Cancel` and `Delete` would break inside the word. | LOOK-5 | `bef38a9d` |

| Finding in the tests | Fixed in |
| --- | --- |
| The steps for the drawn frames, the turn and the tilt read what the model had asked for, not what the view drew; one of them could not fail. | `25174ddb` |
| The overlay's expected colours came from the app's own setting. | `25174ddb`, `6b416aee` |
| The date and clock dialogs were judged by the model's value. | `73589d03` |
| No test sent two real fingers or a short drag through the map view. | `900b1f49` |
| A question for notifications passed unseen. | `1a5bc46d` |
| The delivered app never started in a check. | `519a2c20` |
| A pull request could be green while a test job was switched off. | `fcb6538f` |
| Two-finger steps looked for cover only in the middle of the fingers. | `731f49c3` |
| From the 16th change on, a changed map tile had the same picture. | `6b416aee` |
| Modelled steps were missing in the documents (GEN-19). | `231d533c`, `77c0f083` |

Left as it is:

- A tap that stops a fling also centres the map on that point (decision I39): VIEW-6 names no exception
  for it.
- Touch targets are read as accessibility frames (6.2).
- The timed calculations that end on the main actor share it with the harness's messages. That can only
  make a time longer.
- A scenario's tolerance for a time of day also holds across midnight.
- With `Sun & shade` the progress counts a step of the night only when the day's work has reached it,
  although the strip shows the night at once. So it stays low while the daylight steps are computed and
  then jumps, and in that time a drag into the night shows `Computing sun and shade …` for a moment.
  Counting the night at once was tried and taken back: approved scenarios count these steps among the
  computations of the day ("exactly 48 Sun & shade computations have started", and "at most 1" while only the
  selected step is due).

A last reviewer read what had changed after these reviews, `a34ee58c` to `21493afd`: nothing serious, six
small faults of the driver and of CI. Four were repaired (`7b7f0476`). One of the others is a guess about
the order of the windows that XCTest lists, and one would give a clear error by itself.

The pictures that CI takes showed three faults of the app that no scenario and no reviewer had found, all under
LOOK-5 or VIEW-11: in a low window the date dialog's buttons were out of view, an iPad window's own buttons lay
over the search pill, and at the largest text the date and clock dialogs stood too low, `OK` half below the edge
of the screen. All three are repaired. No shared scenario opens these dialogs at the largest text, so the views of
the pictures now check on iOS that `OK` is fully visible (`ios/harness/gallery.json`).

A ninth helper compared the documents with the code: 29 statements were wrong or stale, all
corrected (`8fd6773b`). One of them was a fault of the code: CI's jobs for the other windows and the
restarts called an option that `run.mjs` refused (`5f9a2f82`).

### 6.5 Known limits

- **Memory (BUDGET-6).** 256 decoded elevation tiles of 1 MiB stay in memory. The day of an iPad in full
  screen at zoom 11 needs up to 584; for such a view the app keeps up to 672, until iOS warns of low
  memory. Whether iOS then ends the app shows only on an iPad (manual check).
- **A tile can be fetched twice** when the map and a region need it at the same moment (NETW-3).
- **After a suspension** a request that iOS cut off may end by its timeout. Only a device shows it.
- **`Agreement check`**: while it is on, each check forgets which tiles had failed, so the overlay
  may ask for them again.
- **Timers**: a cancelled timer's system timer still runs out, without effect. The timer for New
  Year adds one more at each return to the app.

### 6.6 Tests thought wrong

No approved scenario and no case was thought wrong, and none was changed. Some of the generation's own
tests had a wrong expected value. These were corrected, and each is listed here because rule QA-2 forbids
to bend a test to the code:

| Test | Before | Now | Why |
| --- | --- | --- | --- |
| `PhotonTests`, `SchedulerTests` | no `Accept-Language` header | `Accept-Language: *` | Without the header URLSession adds one with the device's languages (`6748c753`). |
| `TapeGesturesTests`, a fling of the tape | stops after half a second | slows down as a list of the platform does, for about 3 s | INFO-5 and the reviewers' finding in 6.4 (`678680a5`). |
| `LayoutTests`, `ChromeModelTests`, the debug box | 4 lines in 96 pt | as many lines as fit above the crosshair | A line that had room was left out (`37b8e7d8`). |
| `HttpTests` (Apple), two tests | an answer from its headers alone | an answer from its first bytes | URLSession does not report headers without a body (section 4.2, NETW-6). |
| Self-test, step 48 | the app says that it is dark | the device says so | iOS keeps the dark appearance from an app that is always light (`bf804b70`). |
| Self-test, step 64 | a pan to Longyearbyen | a pan to Cape Town | The finger began on the stub's list, which took the drag. |
| Self-test, steps 128 and 130 | a window of 400 × 850 pt | 402 × 874 pt | The iPhone 17's real window. |
| `check-boundaries.test.mjs` | one more file that may animate | that line is gone | The exception itself was removed, so the rule is stricter (`0ed2604e`). |

## 7 Stability, timing, and failures that came and went

- **Stability**: the 892 scenarios of the five parts ran twice on nearly the same code. Round 12 took one
  process for many scenarios: 887 passed. Then each scenario had a process of its own: 891 passed, among them
  round 12's five failures, and one did not begin. No scenario depends on the one before it. The six failures
  are in the table below. The last commit's own run is the third.
- **Timing scenarios**: a scenario takes the median of 5 runs, in a job of its own (S6). All 25 pass on
  the simulator, in rounds 11 and 12. In round 12 the horizon at Interlaken took 22 ms, one time of the
  overlay 69 to 164 ms, and the sun's position with its events 0.1 ms. These are the times of a Mac's
  processor, not of an iPhone's.
- **The timing run on the model crashed, repaired.** All 25 scenarios in one process ended by SIGSEGV
  after the 15th, in each of four runs: a closure that lies bare in a `Mutex` is wrapped once more by
  every access, here once for every tile. It is held in a box now (`Guarded.swift`, with a test), and
  all 25 pass on the model.
- **Failures that came and went.** Each was read in the logs until its cause was known. None came from
  the app:

  | What | Seen | What was done |
  | --- | --- | --- |
  | A busy Mac gave the app in the background no time for up to 29 s, and iOS ended it. | rounds 10 and 11, two or three times in about 305 | The driver gives the process its priority back. |
  | iOS did not give the app its state back. It takes an end in front within some 12 s of the start for a crash, and drops the state from then on. | rounds 8 to 10 | The driver ends no process in front before 16 s. |
  | After `Allow Once` the running app kept its access, and every later scenario waited in vain. | round 11 | The driver ends such a process. |
  | XCTest reported a tap as done 2.4 s before the app had the finger. | once, round 10 | The driver waits until the app has seen the finger leave. |
  | XCTest missed the end of the animations in a process, for good, and waited 60 s before and after every later touch. | twice, rounds 9 and 12 | XCTest waits in vain once in a process, then no more (`ios/Hands/Waits.swift`). |
  | A tap 0.7 s after the app's return to the front never came to the app. | once, round 12 | A touch of which the app's window has seen nothing in 30 s is made once more, with a note in the run's output. |
  | iOS took 36 s to send the app to the background on a Mac that had just started. | once, round 12 | The driver waits 60 s for what iOS has to do. |
  | The first keyboard of a part held the app for 15 s, and iOS then took the focus from the search field. | once, round 12 | The driver loads the same keyboard before the first scenario. |
  | XCTest could not reach the simulator after its start, and gave up after 9 min. | twice, round 6 and the run with single processes | CI ends it at its message and starts it again; the driver waits 15 min. |
  | A short drag moved the map, or did not, and the lines of the debug box came or stayed away with it. | once in three rounds, round 12 | Step 250 looks only at lines that are shown. |
  | The simulator's own system hung, and no start reached the app any more. | once, round 9 | The driver restarts such a simulator, twice at most in a run. |
  | GitHub lost a runner, or a job got none. | rounds 2, 3 and 8, and one repeat of round 11 | The job is started again. |
- **Runners**: a throwaway workflow measured which macOS runner starts. Only the Intel ones did so
  within seconds, so the jobs ask for `macos-26-intel`; `ios27`
  alone needs `xcode-27`. `node ios/scripts/ci-rerun.mjs <run>` starts
  a job again that got no runner, and refuses when a job really failed.
- **Not iOS's own**: the website's property test for the sun's position (SKY-3,
  `web/src/core/sun.test.ts:205`) failed once in CI (run 51074002456, seed 417391757, latitude
  −79.996°). The website's timing job hung once for 30 min. Both are `main`'s code and were left as
  they are.

Rounds 1 to 6 gave no result for a scenario of the app: the runners did not start, then the app or the
driver did not compile, then nearly all scenarios stopped before their first step. From round 7 on, on iOS
26.5:

| Round, commit | Behaviour scenarios that ran | Passed | Failed | Timing |
| --- | --- | --- | --- | --- |
| 7, `330b7271` | 187 | 144 | 43 | – |
| 8, `aa3e26bc` | 567 | 548 | 19 | – |
| 9, `5bcf8187` | 960 of 969 | 945 | 15 | 24 of 25 |
| 10, `10032f26` | 922 of 969 | 915 | 7 | 24 of 25 |
| 11, `d31c3a0b` | 969 of 969 | 821 | 148, of them 146 from one fault of the driver (`Allow Once`, above) | 25 of 25 |
| 12, `b10159b6` | 969 of 969 | 964 | 5 | 25 of 25 |
| A process for each scenario, `8a575cfb` | 892 of 892 | 891 | 1 | – |
| The last run before draft 0.15, `e1a516aa` | 969 of 969 | 969 | 0 | 25 of 25 |

Each round's failures with their causes and repairs are in `docs/generation/ios-simulator-rounds.md`.

## 8 What you must still do

1. Review the trust-critical files (`docs/trust-critical-files.md`) and the changed scenarios that
   the job `Trust-critical files and scenarios changed` lists.
2. Try the app. On a Mac open CI's simulator build (`ios/README.md`). Without one look at the
   pictures in the artifacts `ios-gallery-restarts` (iPhone 17) and `ios-gallery-devices` (the smallest and
   the largest iPhone, an iPad).
3. Decide about an Apple Developer account. TestFlight and the App Store need one, and only it shows
   whether `com.sunshine.app` is free.
4. Run the 39 manual checks once an iPhone and a signed app are there. The project builds without
   signing; `ios/README.md` says what to set. No one has tried that yet.
5. Replace the placeholder icon if you want another one.
6. Review and merge pull request 60.

## 9 Where section 7 of the spec was not fully met

| Rule | What | Numbers |
| --- | --- | --- |
| DX-3, a pull request's checks in 20 min | Not met. GitHub runs 5 macOS jobs at once, there are 14 of them, and the simulator takes 4 to 7 min to start. | The whole run: 2 h 45 min (round 12, with other runs beside it). The longest job: 61 min. |
| DX-3, the fast jobs in 5 min | Met on a push: 15 jobs of the three platforms, done after 4 min 13 s (run 51250975630 on `b10159b6`). In the pull request's run beside it `ios-unit-core` took 5 min 6 s. | – |
| DX-3, a clean build on CI in 10 min | Not met. `ios-build` builds two apps, the UI test and the driver twice: 12 to 24 min on the Intel runners (24 min in round 12). | – |
| DX-3, the quick local check in 1 min | Not met: 163 s and, once Gradle is running, 123 s on an idle machine with 4 cores. The shared tools' tests take 64 s of it, Android's part 34 s and iOS's 22 s, one after the other. | – |
| DX-3, one scenario run locally in 30 s | 11 s on the model, with the app's start. The simulator needs a Mac. | – |
| DX-3, a local build after one change in 1 min | Met for most changes, not for one in `SunshineCore`, on which every module depends: 97 s. After a change in `SunshinePresentation` 32 s (2 jobs, an idle machine with 4 cores). | – |
| GEN-9, the local check runs what CI runs | On Linux without the macOS jobs (G9). | – |

Draft 0.15 gives a pull request with the simulator's jobs 60 min (DX-3) and lets it run only the
scenarios that need the device (DX-4). The iOS jobs already run only when a pull request touches iOS;
the rest is the follow-up `ios-test-tiers` of `docs/roadmap.md`.

## 10 Suggestions for the spec and the first prompt (GEN-20)

The product owner decided on 24 December 2026 to apply none of them; the spec stays as it is. DX-3's own
time for iOS came independently with draft 0.15.

- **OVL-7**: name the moving camera among the things that stop the whole day's computation, as VIEW-8
  implies.
- **NETW-8 and STATE-2**: say how often an app may ask whether the internet is back. Growing waits
  and a return noticed within 5 s do not fit together.
- **REG-4**: give the shape of a region's margin.
- **POS-4**: say how old a first position may be with approximate access.
- **INFO-3, INFO-8**: name the days that begin or end with a clock change, and dates that a zone
  skips.
- **INFO-6**: say whether a step of the night is "ready to show" with `Sun & shade` before its turn in the
  day's work, as it is without the overlay.
- **NETW-6**: URLSession does not tell when headers alone have arrived. Say whether an app may count an
  answer from the first byte of its body.
- **STEPS 4.6**: say for each platform what "the app is closed" and "the app's data is cleared" mean.
- **GEN-19**: macOS runners are scarce. A run should ask first which runner starts, and start the
  iOS jobs alone while only iOS changes.
- **DX-3**: give an app on the simulator its own time for a pull request's checks. 20 min cannot be met with
  5 macOS jobs at once.
