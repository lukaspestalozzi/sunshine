# iOS: the harness on the simulator, round by round

Each round of the jobs `ios-build` and `ios-selftest` (since round 4 the self-test is a step of `ios-build`; and later of the scenario jobs) on GitHub's
macOS runners: the run, the commit, the counts, the causes of what failed, and the fixes. A
self-test problem is a scenario that did not end as its tag `@expect-fail` says. What the spikes
measured is in [`ios-spikes.md`](ios-spikes.md).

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

## What the next round should look at first

1. `ios-build`: errors in `ios/Apple/Sources/SunshineAgentApple/StubScreen.swift`, then in
   `AgentController.swift`, `ScreenReadings.swift` and `ios/Apple/Sources/SunshineApple/DeviceClock.swift`.
2. `ios-selftest`: whether Hands connects and the first scenario starts, then the failures by cause.
