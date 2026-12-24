# iOS: the harness on the simulator, round by round

Each round of the jobs `ios-build` and `ios-selftest` (in rounds 4 and 5 the self-test was a step of
`ios-build`; and later of the scenario jobs) on GitHub's macOS runners: the run, the commit, the
counts, the causes of what failed, and the fixes. A self-test problem is a scenario that did not end
as its tag `@expect-fail` says. What the spikes measured is in [`ios-spikes.md`](ios-spikes.md).

## Rounds 1 and 2: the build alone

| Round | Run | Commit | `ios-build` | `ios-selftest` |
|---|---|---|---|---|
| 1 | 51074013661 | `53c9c3cf` | green (`xcode-27`) | got no runner |
| 2 | 51082849442 | `79fbd937` | green (`xcode-27`) | got no runner |

Since `aed99a6f` the jobs ask for `macos-26` with Xcode 26.6 and iOS 26.5.

## Round 3: run 51093992027 on `aed99a6f`

**No result of the simulator: no job got a runner.** Attempt 1 was cancelled after 6 s. In attempt 2
`ios-build` waited from 15:21:58 to 15:55:09 UTC on 22 December 2026; then GitHub gave it up ("The job
was not acquired by Runner of type hosted even after multiple attempts", with a note on the capacity
of macOS arm64 runners), and `ios-selftest` was skipped. So the label `macos-26` can fail as
`xcode-27` did, and no scenario of the self-test has run on a simulator yet. The next round should
run on a commit that has the repairs below, not on `aed99a6f` again.

The run's jobs on Linux:

| Job | Result | Cause | Fix |
|---|---|---|---|
| Self-test on the model | 152 passed and 138 failed as they must, 4 with another outcome, 32 not run | The agent seeded and read the saved places by a layout of its own, not by the tables of the app's store (4 scenarios of `location-storage.feature`). | `Handlers/LocationStorage.swift` goes through `PlacesTables`. |
| Unit tests of the harness | `RunnerTests.swift:91` and `:93` failed | On a slow runner a step met its limit before the app's work had begun, so the error named nothing busy. | `World/Clock.swift` reads once more at the limit what is busy; the test's short limit begins with its second step (`Runner.Options.stepMsFrom`). |
| The scenarios on the model, both parts | green, but nothing ran | `ios/harness/ci.json` does not switch the job `model` on: 84 steps have no definition yet. | The packages that write the steps. |

After the fixes the self-test on the model has 154 passed and 140 failed as they must, none with
another outcome and 32 not run (they need the simulator).

## Round 4: run 51105241989 on `43f84c93`

`ios-build` got a runner (`macos-26`) after 15 min and failed after 3 min: the stub's screen, never
compiled before, named a property `focused` as `UIView` does. Everything else compiled: the platform
of package 19, the fonts and motion of 18, the map view of 22. No scenario ran. Fixed: the property
is `focusedRow`.

`ios-runners.yml` (run 51105135203) asked for each macOS label once: `macos-15-intel` and
`macos-26-intel` started within 6 s, `macos-15` and `macos-26` got no runner in 15 to 20 min. The
Intel image has the same Xcode 26.6 and iOS 26.5. So from round 5 on the jobs ask for
`macos-26-intel`, and the build makes the simulator's programs for the architecture of its Mac.

## Repaired before the simulator's first self-test

Found by reading the code against `openspec/STEPS.md` and the design, not by a run. **What is under
`ios/Apple/` has not been compiled since round 2**: the next `ios-build` is its first check.
`StubScreen.swift` was only type-checked on Linux against a hand-written stand-in for UIKit's
declarations, which finds mistakes of the language and not of the real interface.

| Cause | Steps | Fix |
|---|---|---|
| The transitions of pages, dialogs and details moved the simulated time (STEPS 5.1, 5.2; D5.2). | every step that opens or closes one, such as 79, 81 and 82 | `Clock.transition`: drawn frame by frame, without simulated time. |
| The agent gave the map and the tape touches in the window's points; the app had no frames of its floating elements, no swipe for a notice and no Return in a field. | 62 to 69, 74 to 78, 83, 86 | `HostedApp.hostedTouch(_:_:in:)` with the view's bounds; `GraphApp` answers the others. |
| When the system asked for the scene's state, the agent paused the app's services. | 55, 58, 59 | `HostedApp.hostedSavedState()` only reads it. |
| A usual start left the clock's form to the simulator's region. | every start | The driver always passes `-AppleICUForce24HourTime YES` or `-AppleICUForce12HourTime YES`. |
| The driver took the middle of a list's whole frame, also where its insets or its end hid it. | 79, 80, 84, 86, 88, 89 | The scrolling element's visible area (`Scroll.area`). |
| The stub's screen had no page edge, no dialog card, no pickers, no notice to swipe and no keys, and each change built it anew, so its field lost the focus. | 62 to 69, 81 to 84, 86, 92, 93, 95, 96 | `StubScreen.swift` has them, replaces only the rows that changed, and gives the field its focus once it is in a window. |

## Round 5: run 51117209155 on `e09bfbda`

`ios-build` got a runner (`macos-26-intel`) after 33 s and ran for 16 min. **Everything under
`ios/Apple/`, the app, the harness app and Hands compiled, and the checks of the delivered app were
green.** Then the driver `sunshine-test` did not compile, so no scenario ran.

| Part of `ios-build` | Time |
|---|---|
| Wait for the runner | 33 s |
| Tools, Xcode, project | 91 s |
| `xcodebuild` of the app | 305 s |
| `xcodebuild` of the harness app and Hands | 294 s |
| `swift build` of the driver, until its errors | 283 s |

| Cause | Fix |
|---|---|
| Xcode 26.6's compiler is older than the 6.4.4 that Linux uses: three expressions took it too long to type-check (`LayoutPixelsColour.swift:52` and `:99`, `NetworkFiles.swift:146`), and in `Snapshot.swift:65` it took a closure's `parents` for the constant being declared. | The expressions have types and fewer parts; the constant has another name. The whole driver now also builds with Swift 6.3.3 on Linux, with `swift build -c release --product sunshine-test` and a `--scratch-path` of its own: worth doing before a round, since a round finds such an error only after 16 min. |

Changed with it, found by reading and **not yet seen on a simulator**:

| Cause | Fix |
|---|---|
| The self-test in the build's job made a round's first result wait for the whole of both. | `ios-selftest` is a job of its own again, in four parts (`selftest --shard i/4`); the first one also runs the XCTests of `ios/Apple`. |
| An app that hangs would have held a step without end. | Every message to the agent has a limit in real time (`SimulatorSide`). |
| A process start, and the wait for Hands after a restart of the device, counted against the 60 s of a step. | A start has its own limit (`World.startProcess`); the restart waits until Hands answers. |
| The agent took the window that the driver assumes, 400 × 850 pt, for the real one, 402 × 874 pt, so points on the stub's map were off by up to 12 pt. | The agent reports the screen's own window. |
| XCTest gives a button's label a second time as its child text. | Such a text counts as empty (`SimulatorScreen`). |
| The cursor of a text field blinks, so the screen would never have been still. | `ScreenAgent.animation(in:)` leaves the cursor out. |
| Two scenarios of `layout-pixels.feature` (steps 128 and 130) expect a message that names the window, and named the model's 400 × 850 pt. | They state the window that they mean, 402 × 874 pt with its own insets, on both devices; the failures that they demand are the same. |

## Round 6: run 51122854684 on `1b75598a`

**The first scenarios on a simulator.** `ios-build` (`macos-26-intel`) waited 14 min for its runner and
was green after 10 min; the four parts of the self-test got theirs within 1 to 5 min.

| Part of the self-test | 1/4 | 2/4 | 3/4 | 4/4 |
|---|---|---|---|---|
| Scenarios | 124 | 124 | 136 | 123 |
| As expected | 16 | 16 | 15 | 13 |
| With another outcome | 107 | 107 | 121 | 109 |
| Not run | 1 | 1 | 0 | 1 |
| Boot of the simulator | 270 s | 281 s | 235 s | 320 s |
| Install of the app, right after the boot | 110 s | 149 s | 180 s | 80 s |
| Whole job | 31 min | 32 min | 27 min | 33 min |

**Seconds per scenario:** 1.0 s in the median (0.6 to 2.4 s) for the 19 that ran in the process that was
there and did not change the device; 9.4 s in the median (4.4 to 82 s) for the 28 that got a new process
because the one before had left something behind; 4 to 21 s for the 8 that turn the device, leave the app
or change what a process reads at its start, or that came early on a busy Mac. The first scenario of each
part waited for Hands: 38 s after the XCTests, else 2 to 8.5 min. Two starts from the icon that never came
took 6 min each, in every part.

Of the 507 scenarios, 60 ended as expected and 444 did not. Nearly all of the 444 did not run at all:
the harness gave the app up after two starts that had failed (first row below).

The causes are read from the logs, the last screen and the code; that a fix works is for round 7 to show.

| Cause | Fix |
|---|---|
| After an end by the system (steps 58, 59, 61, 219) the app is started from its icon. Hands took the icon for reachable by its frame, which an icon of another page of the Home Screen has too, and tapped beside it. Spike S4 had asked XCTest whether the icon can be hit. | Hands answers `hittable`, and the driver turns the pages until it is. A start that fails says where the taps went, after 1 to 4 min instead of 6. |
| Every later scenario of the job then also started from the icon, failed twice, and the harness gave up. | A new scenario starts its process by `simctl`; starts from the icon are counted apart. |
| Most scenarios left "the app's graph is still alive", and each such finding costs a new process, 7 to 12 s. The agent looked after two turns of the main thread; UIKit lets go of a screen only when the main thread comes to rest. | The agent waits for the graph, at rest, up to the 5 s of the other parts of the teardown. A graph that stays is still a finding. |
| Step 79 found no link in the stub's line: XCTest calls the stub's link a button and hangs it on a view without an identifier. | The agent also reads the links that the app declares in a line, with their places (`ScreenReading.Item.links`). |
| Step 48 waited for the app to hear of the dark mode; the app declares the light appearance alone. | The driver asks the device (`simctl ui appearance`). The self-test reads the screen's appearance; whether iOS gives the device's there is open. |
| Part 4: Hands ended with "Timed out while loading Accessibility" and was started again, 8 min later. | None: the Mac is busy after the boot, and the second start came. |
| 2 of the 19 XCTests of `ios/Apple` failed (`HttpTests`): the test's server stated no content type, and URLSession then holds the headers back until it has seen more of the body. | The server states a type, as the app's servers do. |
| A job's log had every line of the driver at its end. | The driver writes each result at once; the self-test keeps a picture of the screen for a failure that nobody expected. |

## Round 7: run 51138048946 on `330b7271`

Has the fixes above and packages 25 and 27 to 30. `ios-build` (`macos-26-intel`) waited 30 s and was
green after 12 min: **the Apple files of those packages compiled at the first try**, and so did the driver.
All iOS jobs on Linux were green.

| Part of `ios-build` | Time |
|---|---|
| `xcodebuild` of the app | 349 s |
| `xcodebuild` of the harness app and Hands | 139 s |
| `swift build` of the driver, beside them | 617 s, 129 s of them after the last `xcodebuild` |

The job `scenarios` is switched on in `ios/harness/ci.json`, so that the round shows the time and the
failures of the real scenarios too. The simulator's jobs waited 10 to 15 min for their runners; those
that found none started when others ended. **The run was cancelled 48 min after its build**, to free the runners for
round 8 with the fixes below. The jobs that were running uploaded their reports all the same; the scenarios
1/4 and 4/4 and the self-test 4/4 have no result.

| Part | Ran | Outcome | Seconds per scenario |
|---|---|---|---|
| Self-test 1/4 | 124 | 115 as expected, 8 with another outcome, 1 not run | 0.8 in the median, 90 % within 9.6 |
| Self-test 2/4 | 124 | 111 as expected, 12 with another outcome, 1 not run | 0.7, 90 % within 5.3 |
| Self-test 3/4, cut short | 67 | 62 as expected, 5 with another outcome | 1.0, 90 % within 11.4 |
| Scenarios 2/4, cut short | 116 | **90 passed, 26 failed** | 7.2, 75 % within 12.9, 90 % within 25.3 |
| Scenarios 3/4, cut short | 71 | **54 passed, 17 failed** | 9.2, 75 % within 18.3, 90 % within 37.9 |

**Seconds.** The real scenarios took 3114 s for 187, **16.7 s in the mean**: 969 would take 4.5 h of one
simulator, and five jobs of 30 min hold about half of them. A scenario that only starts the app takes 1.2 to
2.5 s. Of 1486 s in the log of Hands of part 2/4, about 1000 s are gaps of more than 1 s, in which Hands had
nothing to do: the driver waited for the app, 3 to 4 s after an action. The first opening of the time's
dialog took 17 to 26 s. Before its first scenario a job spent about 14 min: 5 to 6 min for the boot, 1 min for
the status bar, 0.5 to 2 min for the install and 5 to 6 min until Hands answered.

| Cause (scenarios that failed) | Fix, seen on the model only |
|---|---|
| A list's position was given to the whole page, so the header above the list counted as clipped by it: "`#settings-back` does not come into view" (about 10). In the self-test, taps landed on clipped rows (92, 94, 96, 114, 116). | The position belongs to XCTest's own list in the same place. |
| Texts read twice: a button's name and the texts it is drawn of, the badge's hidden sizes, a line and its links, a dialog's title (about 6). | What an element is drawn of is not read again (`SimulatorScreen`, `Snapshot`). |
| XCTest does not say which field has the keyboard's focus (4). | The agent says it (`ScreenReading.focus`). |
| A list flew on after a short drag, and the corrections did not end. | After such a flight the next drag is slower. |
| A turn by XCTest also pinches (69). | The turn is sent as touch samples, as the pinch and the tilt are: **modelled**, and no longer real as D6.6 says. |
| `URLSession` holds back the headers of `application/octet-stream` (2 XCTests). | The test's server states another type and `nosniff`. |
| The job's preparation. | The status bar is set beside the rest, and `xcodebuild` alone installs the app. |
| A job that runs out of time would lose what it had. | The driver knows the job's end (`--minutes`), counts the scenarios that did not begin and fails; `run.mjs` ends a program that hangs. |
| Nothing said what a scenario waits for. | `<part>.times.txt` beside the report: per scenario, its steps and the time in Hands, in the app's idle and in `simctl`. |

**Failures without a fix**

| Class | Example |
|---|---|
| The download of regions, about 11: that work is merged since | `#region-1-status`, `#download-info` |
| A link of 18 pt height, where 24 pt are asked (`ElementLinkLine`) | "The links of the attribution lines" |
| The app does not leave the front within 20 s | "On iOS a region downloads in the background" |
| Not idle within 60 s: "timer page, a display frame" | "A search without results says No places found" |
| Self-test 58 after 55: the state is not kept | found `launched`, not `restored` |
| Self-test: the clock where nothing is stated | found `12-hour` |
| Self-test 67, 86 and 89 | a double tap seen as a tap; `-` for `ei-`; a slider that stays at 10 % |

## Round 8: run 51156077434 on `aa3e26bc`

Has the fixes of round 7. Read from the artifacts of the scenarios 1/4 and 4/4 and of the self-test 3/4 and
4/4. GitHub lost the runner of the self-test 2/4 ("The hosted runner lost communication with the server").

| Part | Ran | Outcome | Seconds per scenario |
|---|---|---|---|
| Self-test 3/4 | 137 | 135 as expected, 1 with another outcome, 1 not run | 0.8 in the median, 90 % within 7.8 |
| Self-test 4/4 | 123 | 117 as expected, 6 with another outcome | 0.7, 90 % within 7.3 |
| Scenarios 1/4, out of time | 146 of 243 | **139 passed, 7 failed** | 8.1, 75 % within 13.4, 90 % within 30.6 |
| Scenarios 4/4, out of time | 222 | **214 passed, 8 failed** | 6.1, 75 % within 10.5, 90 % within 18.3 |
| Self-test 1/4, read later | 123 | 115 as expected, 7 with another outcome, 1 not run | |
| Scenarios 3/4, read later, out of time | 199 | **195 passed, 4 failed** | 6.2, 75 % within 11.8, 90 % within 23.8 |

**Seconds.** The 368 scenarios took 4753 s; without the waits for Hands and the first start of the app
10.4 s each in the mean. Before its first scenario a job spent 12 to 14 min.

| Where the 4753 s went | Seconds | How often, how long |
|---|---|---|
| the app's idle | 851 | 19 680 × 43 ms |
| the wait for Hands, not a scenario's own | 796 | 5 × |
| taps | 705 | 426 × 1.65 s |
| readings of the screen | 550 | 1368 × 0.4 s |
| drags | 297 | 137 × 2.2 s |
| deliveries of the servers' answers | 224 | 59 351 × 4 ms |
| the clock's wheels | 169 | 60 × 2.8 s |

| Cause (scenarios that failed) | Fix, **not seen on a simulator yet** |
|---|---|
| The slider's drags (3). In the log of Hands a drag by one stop moved the thumb by none or by two. A likely reading: at 1000 pt/s the finger had arrived before the list around the slider gave the slider the touch (150 ms), and iOS 26 lets a thumb go on that is let go in motion. | The thumb's real places come from UIKit (`harness-slider`). The finger rests 350 ms on the thumb, moves at 200 pt/s and rests 500 ms. After a miss it is slower; only what two drags miss alike is made up for, by whole stops. |
| "Not idle within 60 s", where XCTest itself waited 60 s after a tap (1), or 63 s for the system's question (1). The app's main thread stood still for 66 s in UIKit's first load of the keyboard (the app's log, 20:36:36 to 20:37:42); the first look at SpringBoard's alerts took over a minute. Neither an animation nor a display link kept XCTest waiting. | The first process after a boot loads the keyboard and both pickers before it connects (`--warm-up`), and Hands looks at SpringBoard before it greets. The step's limit counts only the waits for idle, since `e434a0f4` and what followed it. |
| Self-test 67 (2): the stub's map handed over each tap alone. | A tap on it waits 0.6 s for a second one, and is busy so long. |
| Self-test 140 (1): the stub's controller takes Tab before the system would move the focus, and only noted it. No scenario of the app uses Tab or step 140 on iOS. | Tab takes the focus from the stub's field and Shift+Tab gives it back; the field has a border while it has the focus, because its cursor blinks. |
| Self-test 115 (1): "the list is not there any more" after three drags. **The cause is not found**: the log shows no touch on a control. | The list is looked for by its place when its number among the elements has changed, and the message says what scrolls. |
| Self-test: the clock where nothing is stated (1), and the text of step 79 under a dialog (1). | Repaired before this package. |

**Changed for the time**

| What | Expected |
|---|---|
| The display frame is waited for at a step's last idle alone (`e434a0f4`), and not at all after a step that only read. | 350 s of 4753 |
| The answers of one instant, and the connections of the requests that came together, go in one message, in the same order. | 180 s |
| The screen's tree is read again only after a message, a touch, a `simctl` call or a wait in which the app worked (`Stillness`), or when the app's process says something else than before. | 220 s |
| A list is dragged at 500 pt/s, rests 500 ms, and the 10 pt that UIKit keeps are added to the first drag: until now most ways took three drags. | 80 s |
| A wheel that stands at its value is not turned. | 50 s |

So about 8 s per scenario. The scenarios run in **five** parts and the self-test in two (design D7.1): by the
durations of round 8 a part has 31 min of scenarios, by the expected ones 24 min, after 14 min of preparation.

**Repaired beside it** (packages of the app after round 8, not seen on a simulator yet)

| Cause (scenarios that failed) | Fix |
|---|---|
| The debug box's line `Horizon tiles` wrapped and had no room, so the box was not drawn (5). | Smaller text and padding; its lines without room are read as not shown. |
| What the layout had hidden stayed in the accessibility tree at (0, 0) (2), and so did the marks of the map, such as the position's dot (2). | A hidden element is no element. |
| The swipe back from the edge lost against the row under the finger (2). | The other recognisers wait for it to fail. |
| Near the pole a horizon reads 3200 elevation tiles (1), about a minute on these Macs. | A step waits up to 120 s for idle (STEPS 5.5 asks for 60 s at least). |
| `#details-toggle` was read with the name that VoiceOver says (1). | What is drawn is the text. |
| Self-test 130 and 144: the frames were stated for a window 850 pt high. | They fit both windows. |

**Failures without a fix**

| Class | Example |
|---|---|
| The keyboard is there and the results are not (1): iOS typed 8 s late, probably for the keyboard's first load. | "An entry chosen below map zoom 13 is shown at zoom 13" |
| Self-test 115, 92, 93, 95 and 117 (5): the list of the stub's `controls` is lost while it is dragged. | "Step 95 selects a date" |
| Self-test 116 (1): the wheels show 12:00 and not the stated 15:30. | "Step 116 reads the clock dialog" |
| Self-test 64 (1): the map did not move in six rounds of drags. | "Step 64 converges where a drag loses its first pt" |
| A lost runner | self-test 2/4 |

**A run by hand between the rounds** (51170573809 on `6e74c3b5`, capability `look-and-accessibility`): the
Apple files of the VoiceOver, link and scene work compiled at the first try; 48 of 50 passed, 6.7 s in the
median. The two failures were readings (a link counted for its line and for the view that holds it, and
`#details-toggle`), repaired.

## Round 9: run 51177349697 on `5bcf8187`

On `macos-26-intel` with Xcode 26.6 and iOS 26.5; every job but `ios26`.

| Job | Began to end (UTC) | Passed | Failed |
|---|---|---|---|
| `ios-build` | 21:42 to 21:55 | the first Apple files with links, wheels and warm-up compiled | |
| Scenarios 1 to 5 | 21:56 to 23:24, 27 to 52 min each | 176, 176, 177, 179, 178 of 892 | 6 |
| `ios-process` | 21:56 to 22:44 | 54 of 63 | 9 |
| `ios-timing` | 21:56 to 22:15 | 24 of 25, and the 96 cases in the simulator's build | 1 |
| `ios-devices` | 21:56 to 22:58, ended by its limit | 5 of 14: the four restarts of the device and the smallest iPhone | the other 9 did not run |

A scenario took 6.5 s in the mean (10.4 s in round 8), half of them under 3.6 s: the kept readings
(`Stillness`) and the joined answers. No failure points to a reading that was out of date.

| What failed | Cause | Fix |
|---|---|---|
| "The debug box does not scroll … in a low window" | The drag on the box also moved the map, and the element stood at another place of the next snapshot: the step looked for it by its number. | It is found by its id again. |
| "The row of date, time and Now stays in place …" | The details, scrolled out of the panel's list, still have a frame, which "lay over" the date chip. | What a list hides covers nothing. |
| "On flat terrain the day after a pan …" (timing) | 314 s of work: the limit of a scenario was 240 s. | A timing scenario has 600 s. |
| "A stored view beyond the southern limit …" | 3200 elevation tiles took over 120 s, the limit of a step. | 240 s for a step, 360 s for a scenario. |
| "A clear button appears …" | The step with Backspace went on before the app had heard of the key. | The driver waits until the field has lost a character. |
| "The selected segment of the overlay toggle is Sun …" | The pixels were read while SwiftUI still showed the button pressed. | Pixels are read 500 ms after the last touch at the earliest. |
| "A download pauses while storage is low …" | XCTest waited four times 60 s for "animations complete" in a process that it had lost sight of. Once in about 1300 taps. | The longer limit covers it. |

The restarts take 5 to 7 min each until Hands is back, and each new device 8 min until its first scenario:
the devices and the restarts are now two jobs, and the gallery is made on the simulators that they have.
`ios-process` runs in two parts.

The self-test had 105 as expected, 39 with another outcome, 3 not run. One hang made 31 of the 39.

| Self-test | Cause | Fix |
|---|---|---|
| 31 scenarios in a row, from step 60 on (part 2) | The simulator's SpringBoard was gone after a start from the icon: 22:58:27 the last sign of it, then a white screen. No end or start reached the app any more. | The driver restarts such a simulator, twice at most in a run, and says so in the log. |
| 58 after 55, and 59 (3): `launched` | As in the scenarios below. | |
| Step 60: a stored setting was gone after the restart | `simctl shutdown` ends the system's processes at once, and they had not written the setting. | As before an update, the driver waits until the setting is on the disk. |
| "The clock has 24 hours where nothing is stated": `12-hour` | The launch argument `YES` is a text; Foundation asks for a boolean. Read in its source, not measured. | `<true/>`. |
| Step 48: `light mode` | UIKit keeps the device's appearance from an app that declares the light one alone. That answers the question of round 6. | The self-test asks the device. |
| Step 116: the wheels show 12:00 | The wheels were read from their accessibility texts. | Read from the picker (merged before). |
| Step 64 "where a drag loses its first pt" | The drags began beside the stub's rows, on its list, which took them. | It pans the other way. |
| 2 XCTests of `DeviceHttp` | URLSession says nothing of an answer until some of its body has come, whatever its type. So "no data, headers included, for 10 s" (NETW-6) counts headers without any body as nothing. | The test's server sends a part of the body with the headers. The app stays as it is: only a server that sends its headers, then nothing for seconds, is given up too early by the time that the headers took. |

### Round 9: the failures of the process

Read from the app's log of the parts `process` and from the self-test of round 8. The fixes have **not been
seen on a simulator**, and their Apple files have not been compiled.

| Cause (scenarios that failed) | Fix |
|---|---|
| **Not settled.** After step 59 and a start from the icon the app behaves as at a launch (7). At each of these starts UIKit logs the task "Persistent SceneSession Map Update"; at the starts that got their state back (round 8's self-test) it does not. We read it as: UIKit did not find the scene's record. Until 22:11:43 the record was found, and from the start after the third process that the driver had ended in front it was missing nearly always, until the device restarted. Round 8 shows the same change once. The log says nothing of what iOS had stored, so it cannot tell a lost activity from one that the app did not read: a decoding error was swallowed. | The most likely repair, a guess: the driver presses Home before its own ends, because spike S4 saw the state come back only after ends in the background. A decoding error is loud. The step that starts the app names the place of the loss (below). |
| Settings were gone after the update (2); the last view, the places and the tiles were there. `simctl install` moves the app's data to another folder, seconds after the app had set the values, and `cfprefsd` writes them later than the app sets them. It fits; the log has no line of `cfprefsd` that proves it. | Before the install the driver waits until the preferences file holds what the app had at its end, at most 60 s, and then fails with the names of the missing settings. The app does not flush: a user's update comes long after. |
| "Choosing a recent place centres the map on it" (1): the field shows `eiger`, and no search began. S had moved on by 1 s before the app's model heard of the text (`app nextDue` twice, in the runs that pass four times or more). | The driver waits after the typing, at most 10 s, until the app's model has the field's text. |

What the message "the system did not give the app its state back: ..." means in the next run:

| The message says | Then |
|---|---|
| "the system asked the process before for nothing", or it gave "no activity" or "no state" | The app or the harness's agent did not hand the state over. |
| It gave N bytes, but after the end "the system had no file", or only files "without the activity" | iOS did not store it. |
| "with the activity" after the end, but not before the start | Something removed it after the end. |
| "with the activity" before the start, and the scene "came with no activity" | UIKit did not take it at the start. |
| The scene came with "the activity X with no state" | The type or the key of our `SceneActivity` is wrong. |

"The app cannot read its saved state of N bytes" is another message: the state came, and the decoding failed.
If all seven pass, that speaks for the end in front as the cause; it does not prove it. If nothing of this is said and a return still looks like a
launch, the state came and was read, and the fault is in what the app does with it.

## Round 10: run 51199138705 on `10032f26`

On `macos-26-intel` with Xcode 26.6 and iOS 26.5, and `ios27` on `xcode-27`.

| Job | Began to end (UTC) | Passed | Failed |
|---|---|---|---|
| `ios-build` | 23:35 to 23:51 | the app is built and its files are checked | |
| Scenarios 1 | 23:51 to 00:46 | 155 of 176; the other 21 did not begin before the limit | 0 |
| Scenarios 2 | 23:51 to 00:34 | 178 of 179 | 1 |
| Scenarios 5 | 23:51 to 00:33 | 178 of 179 | 1 |
| `ios-timing` | 23:51 to 00:26 | 24 of 25, and the 96 cases in the simulator's build | 1 |
| Self-test 1 | 23:51 to 00:37 | 260 of 264 as expected, 2 for the iPad did not run | 4 |
| `ios-devices` | 00:37 to 00:38 | nothing ran | |
| `ios-process` 2 | 00:33 to 00:49 | 27 of 32 | 5, all of them returns after an end by iOS |
| Scenarios 4 | 00:46 to 01:17 | 179 of 179 | 0 |
| `ios-restarts` | 00:49 to 01:03 | the delivered app starts twice without a network and shows its screen | the scenarios of the restarts did not begin (below) |
| `ios-process` 1 | 00:31 to 01:20 | 19 of 31, one return among them; the other 12 did not begin before the limit | 0 |
| Scenarios 3 | 00:38 to 01:22 | 179 of 179 | 0 |
| Self-test 2 | 00:34 to 01:25 | 239 of 247 as expected, 1 for the iPad and 2 at the limit did not run | 8 |
| `ios27` | 01:03 to 01:27 | 65 of 66 | 1 |

Of the 892 scenarios of parts 1 to 5, 869 passed, 2 failed and 21 did not begin.

| What failed | Cause | Fix |
|---|---|---|
| "A tap goes on as a tap with access when the user allows access in its dialog" (part 2); step 31 twice in the self-test | The app asked, and the harness did not ask the system: its location manager still had the access that the user had allowed a scenario before. `simctl privacy reset` had taken it back, and the manager was not told. | The harness asks a new manager each time, and repeats the reset until the app finds the access undecided. |
| "Surfaces are Paper and icons are Ink" (part 5, the first scenario of the run) | XCTest took 17 s for the tap, said that it was done, and the app had the finger 2.4 s later. The step had gone on. | After a tap or a drag the driver waits until the app's window has seen the finger leave. |
| "On flat terrain the day after a pan …" (timing) | 16 whole days take over 300 s on this Mac, the limit of a step. | A step that measures has 600 s. |
| Step 250 "a list that has room": a drag moved it | Not known: the step did not say what moved. It ran for the first time. A guess: a scroll bar, which XCTest gives as a part of the list. | It looks only at what has an id or a text, and says what moved. |
| "The return restores …" (5) | Below. | |
| Step 48: `light mode`; `24-hour`; step 64 to Longyearbyen; 2 XCTests of `DeviceHttp` | As in round 9; repaired after this commit. | |
| Step 59 (2) | Below. | |
| Step 67 (2): the stub saw two fingers in place of a double tap | The app's log has the four touches one after the other, the end of the first tap 2 ms before the start of the second. The stub compared the times of the touches, and XCTest had given both the same. | The same time counts as after. The app itself goes by the order of the touches. |
| Step 60 "is seen when the data must be gone" | The restart of the device took 12 min: 4 min for the boot, 8 min until XCTest reached it. The limit of such a scenario was 10 min. | 20 min. |
| Step 250 "fails for a list that does not move": it passed | As the row of step 250 above: something moved, and the step did not say what. | As above. |
| "A download that the platform stopped reads Paused …" on iOS 27 | In the background, after 10 simulated minutes, the app did not answer a reading of the screen for 40 s, and iOS ended it. Its main thread wrote to the log in that time. Not known why. It passes on iOS 26.5. | The driver now writes what every thread of the app does when an answer takes over 8 s. |
| `ios-devices`, `ios-restarts` | `run.mjs` refused the new option `--gallery` that CI gives. | It takes it, and a test reads CI's commands. |
| 12 scenarios of `ios-process` 1 did not begin | The first touch waited 11 min: XCTest's test ended twice before it answered, and was started again. A restart of the device took 9 min more. | As the row below. |
| 21 scenarios of part 1 did not begin | The machine was slow: 584 s for the boot (251 and 302 s in parts 5 and 2), 11 s for a scenario (8 s). | The limits of the jobs are longer. |

### Round 10: why the state does not come back

The new message gave the same answer five times: iOS had stored the scene's state with our activity, the
files were there before the start, and the new process's scene came without an activity. So neither the app
nor the harness lost it. Round 9's guess was wrong in one point and right in the other: an end in front is
the cause, but not each one, and Home before the driver's own ends left the ends of steps 54 and 58.

We put every process of the simulators of rounds 8 to 10 side by side: how long it lived, whether it ended
in front, and whether UIKit logged "Persistent SceneSession Map Update" at the next start. That line means
that UIKit takes the scene for a new one, and then the state does not come back. Only processes count that
were in order themselves, because after a first loss nearly every later start lost it too:

| The process ended | Its life | The next start had the scene's record |
|---|---|---|
| in the background | 5.9 to 68 s | 11 of 11 |
| in front | 3.6 to 12.0 s | 0 of 9 |
| in front | 15.5 to 1028 s | 6 of 7; the seventh lived 224 s, and the start after it behaved as after a new installation |

We conclude that iOS takes an end in front soon after the start for a crash at the launch. An older guide
of Apple's said that the system deletes the state "if the app crashes twice during launch" (we have it only
as Mozilla's bug 1159754 quotes it). That iOS goes on dropping the state at every later start, until the app
is installed again or the device has a new scene, is what the logs show; we found no document that says it.
An app that ends in the background is not concerned, so the app stays as it is.

The driver now waits before an end in front until the app has been there for 16 s of real time (steps 54,
58 and 61). S does not move meanwhile. A targeted run (51214276866 on `34b2ff61`) repeated the failures of
`ios-process` 2 and of parts 2 and 5 alone: all 7 pass, the five returns among them.

## Round 11: run 51220169859 on `d31c3a0b`

Started by hand, with the repairs of round 10. On `macos-26-intel` with Xcode 26.6 and iOS 26.5.

| Job | Began to end (UTC) | Passed | Failed |
|---|---|---|---|
| `ios-build` | 01:37 to 01:56 | the app is built and its files are checked | |
| `ios-process` 2 | 01:56 to 02:41 | 32 of 32, the five returns among them | 0 |
| `ios-timing` | 02:08 to 02:42 | 25 of 25, and the 96 cases in the simulator's build | 0 |
| Scenarios 1 | 02:58 to 04:15 | 99 of 176 | 77, all after an `Allow Once` |
| Scenarios 2 | 01:56 to 02:52 | 110 of 179 | 69, all after an `Allow Once` |
| Scenarios 3 | 02:36 to 02:58 | 179 of 179 | 0 |
| Scenarios 4 | 03:46 to 04:40 | 179 of 179 | 0 |
| Scenarios 5 | 02:43 to 03:32 | 179 of 179 | 0 |
| `ios-process` 1 | 03:18 to 03:56 | 31 of 31 | 0 |
| `ios-restarts` | 02:52 to 03:46 | 3 of 4, the gallery's 28, and the delivered app's two starts without a network | 1, the background |
| `ios-devices` | 03:33 to 04:22 | 9 of 10, and the gallery's 14 | 1, the iPad window's corner (below) |
| Self-test 1 | 01:56 to 03:18 | 159 as expected | 38 after an `Allow Once`; 67 not begun when the time was over |
| Self-test 2 | 02:41 to 03:15 | 249 as expected | 0 |
| `ios27` | 03:15 to 03:50 | 18 of 66 | 48, all after an `Allow Once` |

All 969 behaviour scenarios ran: 821 passed and 148 failed, 146 of them after an `Allow Once`.

**Every scenario after an `Allow Once` failed**: "the app's access to the location was not reset within 20 s".
In part 2 that was "A tap goes on as a tap with access when the user allows access once" at place 110. Once
the user has allowed access for one session, `simctl privacy reset` does not take it back from the running
process: up to 30 resets changed nothing, and iOS told each new location manager of the process that it
has access. Since round 10 the driver waits until the app finds the access undecided, so it waited in vain
before each later scenario. Before, it had gone on without a word. Now the driver ends the process between the
two scenarios when it does not find the access undecided within 3 s. With the process the session ends,
and the next one is asked again (gap G6).

**The app that stops answering in the background is found**, and it was round 10's open question too. "The last
view is kept across a restart of the device" failed in `ios-restarts`: `simctl terminate` found no process.
The system's log of that run:

| Time | What |
|---|---|
| 03:13:36 | Home; the app is in the background. |
| 03:13:38.3 | iOS gives the process the role `Background`, the lowest priority that the kernel has. |
| to 03:14:07.4 | The app's main thread does nothing for 29 s. |
| 03:14:07.408 | iOS changes the role to `NonUserInteractive`. The app goes on 1 ms later. |
| 03:14:16 | The time that the app may have in the background is over. iOS tries to stop the process, which the simulator cannot do, and ends it (code `0x2182BAD2`). |

In round 10 the same went on for 42 s. So the app did not hang: a busy Mac gave it no processor time. Of some
305 ends in the background in rounds 9 to 11, about five show such a pause, of 12 to 29 s, and two or three of
them failed. Now the driver looks at the role four times a second while the app is in the background and gives
it back that of an app out of sight (`BackgroundPriority.swift`). The app itself stays as it is. How much time
an iPhone gives it in the background is a question for the manual checks. The driver also writes what the Mac's processes do when an answer takes over 8 s, and says so when it
cannot look; in this run its look at the app's threads had failed without a word.

**The gallery's pictures**, 42 for the first time, showed two faults of the app that no scenario looks for:

| Seen | Cause | Fix |
|---|---|---|
| On the smallest iPhone, held sideways, the date dialog ended below its fourth week: `Cancel` and `OK` could only be reached by scrolling, and nothing said so. | A dialog higher than the window scrolled as a whole. | Its content scrolls and its buttons stay in view (`DialogBody.swift`). |
| In an iPad window of half the width the window's three buttons lay over the corner of the search pill. | The app kept clear of 43 pt, which is what UIKit's safe area with `cornerAdaptation: .vertical` said on both systems. The buttons stood from 43 to 65 pt, below the status bar. | The app asks for the window style `.minimal`, whose buttons stand in the system's bar. |

The pictures with the map were nearly empty, on the simulated plain. Those of the map screen now show the real
terrain of Interlaken from the pinned tiles.

### Round 11: `platform-ios` on iOS 27.2

Two targeted runs on `xcode-27` looked for the app that had stopped answering in round 10. In the first,
51219800368 on `d31c3a0b`, it answered: "A download that the platform stopped reads Paused …" passed in 7 s.
26 of 36 scenarios passed. The other ten had two causes, both in the driver:

| What failed | Cause | Fix |
|---|---|---|
| Every scenario after "Access allowed once holds while the session lasts" (9) | As in part 2 above. | As above. |
| "The app runs in half the width of an iPad in portrait": `#coordinates-label` at −214.5 | The picture shows the window right, 375 pt wide in the middle of the screen. XCTest gave the elements' places from the window's corner, and the driver took the corner's 222.5 pt off once more. | The corner is that of the window in XCTest's own snapshot. |

The repeat with both repairs (51231050700 on `21493afd`, 03:50 to 04:37): 34 of 36 pass, the iPad's three
windows among them, where XCTest gave the window's corner as (0, 0). "A download that the platform stopped
reads Paused …" failed, and the scenario after it could not begin. The app's log has the pause of the
background again: its answer to XCTest took 14.9 s from 04:08:19 on, then nothing came for 20 s, and at 04:09
the process had ended. This driver did not yet keep up the priority.

### Round 11: the repairs repeated on both systems

`platform-ios` on `1bfff6db` (51242734993, 03:59 to 05:11): 36 of 36 pass, on all four windows. The driver's
log says ten times that the app in the background had the lowest priority, and each time the system took the
higher one.

On iOS 27.2 with `9b524802` (51248869789, 04:39 to 05:19): 36 of 36 pass, "A download that the platform
stopped reads Paused …" among them. The log has the priority eight times.

The other failures of round 11 were repeated on `f7a4e899` (51247271806), without a result: GitHub lost the
runner after 47 min of scenarios ("The hosted runner lost communication with the server"), as in round 8.
Round 12 runs them all.

## Round 12: run 51250980328 on `b10159b6`

The pull request's own run, 23 December, 04:53 to 07:38: complete, 5 of 1275 tests failed. Five macOS jobs
at once, other runs beside it; the longest job, scenarios 5/5, took 61 min.

| Part | Result |
|---|---|
| All Linux jobs, `ios-build` | green |
| Timing 25 of 25, cases, restarts 4 of 4 and the delivered app's start | green |
| Self-test 264 and 249; process 31 and 32; scenarios 3/5: 179; iOS 27.2: 66 of 66; the iPad, the largest and the smallest iPhone: 10, with 14 pictures | green |
| Scenarios 1/5; 2/5; 4/5; 5/5 | 175 of 176; 178 of 179; 178 of 179; 177 of 179 |

| What failed | Cause | Fix |
|---|---|---|
| "The date chip writes the full weekday …" took over 360 s | From 05:58 on, after "Type 'eiger'", XCTest missed the end of every animation in this process and waited 60 s before and 60 s after each touch: 12 times in four scenarios. Rounds 9 and 12 show it, about once in a thousand touches. The app was idle, as it had told the driver before each touch. | `ios/Hands/Waits.swift`: XCTest waits in vain once in a process, then no more. |
| "iOS shows no notification of the app while a region downloads": the app did not leave the front within 20 s | The Mac, 15 min after its start, had hardly any time for the simulator: SpringBoard sent the scene to the background at 05:39:16, the app got it at 05:39:52, and at 05:42 and 05:43 the logs of both almost stop. | The driver waits 60 s for what iOS has to do. |
| "The debug box does not scroll or cover the crosshair in a low window": "a drag moves … `Overlay: none yet` from -252 to 34" | No scrolling. With the attribution card open the box has room for one line only. The step's drag is short, 15 pt, and this time the map took it for a gesture; the card closed, as VIEW-13 says, and the box got all its lines. The step took a line without room for one at height 0 of the window. In round 10 the same drag did not move the map. | The step looks only at what is shown. |
| "On iOS a region downloads in the background and with the screen off …": a tap on `#settings-button` "did not reach the app within 20.0 s" | The app was active again at 06:28:54.24, XCTest made the tap at about 06:28:55, and no touch came to the app, then or later. SpringBoard's own change from one app to the other had ended only at 06:28:54.75. Probably the tap went to the system; the logs do not show where. | A touch of which the app's window has seen nothing in 30 s is made once more, with a note; if both come, the scenario fails. |
| "Choosing an entry closes the page and centres the map on it at once": "no text field has the focus" | The part's first real keyboard. The field had the focus at 06:35:21.15; loading the keyboard then held the main thread until 06:35:36, and at 06:35:42 SpringBoard's keyboard service lost its connection to the app, upon which UIKit took the focus away. The driver's preparation had loaded a keyboard that writes capitals, the app asks for one without, and that one was loaded anew. | The preparation asks for the keyboard of the app's own fields. |

The pictures of this round show the map with the real terrain, and at Interlaken on 21 December 2025
`Sunshine 10:09–14:51, 15:11–15:52`. One fault of the app: at the largest text size the date dialog's `OK` and
`Cancel` were half below the edge of the screen. The first repair took `ViewThatFits` for the cause: `DialogBody`
now measures its content whenever it changes and scrolls it above the buttons, and the gallery's views of the
dialogs check that `OK` is fully visible. They showed that the cause was another (run 51277151891): the small
clock dialog stood too low as well, by about 85 pt, and in landscape the date dialog by about 345 pt. An element
over the map that finds no room stays in the page, not drawn, to be measured at its full height, which at 310 %
is more than the window's. The page grew with it, and the dialog was placed in the middle of what was then
higher than the window. A page now has the window's size whatever it holds (`ElementPage` in
`ios/Apple/Sources/SunshineUI/Look/Surfaces.swift`). The last commit's own run takes the pictures again.

## The audit of isolation: run 51272575410 on `8a575cfb`

Every scenario of the five parts in a process of its own (`value=fresh-process`), on 23 December, 07:07 to
09:07.

| Part | Result |
|---|---|
| Scenarios 1/5 to 4/5 | 176, 179, 179 and 179: all |
| Scenarios 5/5 | 178 of 179 |

`compare-reports.mjs` finds 6 of the 892 scenarios with another result than in round 12: its five failures,
which now passed, and one that now failed. So no scenario depends on the one before it. The new failure is no
difference between the two ways to run either: part 5's first scenario did not begin, because Hands did not connect within 720 s. The simulator had booted in
396 s, XCTest needed 9 min more to start, then gave up ("Timed out waiting for AX loaded notification"), and
xcodebuild took 4 min to end after that. `simulator.mjs` now ends xcodebuild at this message and starts Hands
again at once, and the driver waits 900 s.

## The first last run: 51300651959 on `ccc015a2`

Stopped at 11:15 on 23 December for one repair of the driver. Until then the web, Android and Linux jobs, the
process scenarios, the timing tests, the cases and the self-test 2/2 had passed, and one job was red: the
picture "smallest phone sun and shade" asked for an elevation tile outside the pinned sets. The phone lay on its
side. The last of the smallest iPhone's scenarios had turned it, and the gallery is a run of its own on the same
simulator, which took it for upright. The order of the scenarios is random, so the picture had been right before. Round 12's four
pictures of the largest iPhone lay on their side for the same reason, and nobody had noticed. A
run now gives the simulator back as it found it: upright, with the usual text size, settings and access
(`putBack` in `ios/Sources/SunshineHarness/Devices/Simulator/SimulatorSystem.swift`).

## The last run before draft 0.15: 51318963869 on `e1a516aa`

Everything passed, on 23 December: all 1179 scenarios (994 behaviour scenarios on iOS 26.5, 25 of them timing
scenarios, and 185 case scenarios) and all 96 cases, both parts of the self-test, 66 of 66 scenarios on
iOS 27.2, the 47 pictures, and the website's and Android's jobs.

Four jobs had to be started again, none because of a test: one shard of the website hung while it installed the
browsers; on one Mac `simctl` did not answer for 300 s; one Mac hung after its self-test had passed; and
`ios27` got no Mac with Xcode 27 six times.
