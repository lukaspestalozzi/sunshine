# Preparation of the iPhone app's generation

State on 22 December 2026. The run has not started: it waits for the product owner's go
(GEN-12). This file holds what phase 1 checked by trying, the plan that follows from it and the
product owner's answers. The run copies the answers into its report (GEN-16) and
resumes from `progress.md`.

## Where it runs

The product owner decided on 22 December: in the cloud session, because the Mac is not always on.
That Mac could not have done it well either: it is an Intel MacBook Pro of 2020 (MacBookPro16,3) on
macOS 15.8.4 without Xcode. macOS 26 does not support that model, so it stops at Xcode 26.3.

| Work | Where |
| --- | --- |
| Calculations, the 96 cases, everything without Apple's UI frameworks, their unit tests | Swift on Linux in the session, and in the fast CI jobs |
| Building the app, its scenarios, timing tests, the simulator build | GitHub's macOS runners |

The run therefore keeps as much code as possible in a Swift package that builds on Linux (the
calculations, search, network rules, stores, the state behind each screen), and sends only the
views and the platform seam to macOS.

## Checked by trying

| What | Result |
| --- | --- |
| Repository: clone, push of a branch, CI results through `gh api` | Works. |
| Swift 6.4.4 on Linux | Installs from swift.org in 26 s; a small package builds and its test passes in 8 s. |
| Shared tools for iOS | `tools/spec/generate.mjs --platform ios` writes 22 feature files, and the scenario check passes on them. iOS has 994 behaviour scenarios (25 timing), 96 cases and 39 manual checks; 62 scenarios and checks are iOS only. |
| GitHub's macOS runners | Work, with the limits below. |

### The macOS probe

A throwaway app and its UI tests ran once on each of GitHub's images `xcode-27` (Xcode 27.1, iOS 27)
and `macos-26` (Xcode 26.6, iOS 26.5) (run 51022885088; commit
`b001c8e` holds the code, which is no longer in the tree). Both runners have 3 cores and 7 GB. Each value is from one run.

| Measured | iOS 27 | iOS 26 |
| --- | --- | --- |
| Wait for a runner | 4 s; one job dropped by GitHub after 15 min without a runner | 1 min and 21 min; one job dropped the same way ("capacity constraints") |
| Clean build / build after one change (small app) | 37 s / 7 s | 27 s / 7 s |
| Boot of a new iPhone / iPad simulator, restart | 179 s / 71 s, 116 s | 140 s / 71 s, 47 s |
| Start of the app by a UI test, one tap, two reads; most of it is XCTest's own setup | 14 s | 9 s |
| A tap / a read / a screenshot from outside the app | 0.4 s / 0.02 s / 0.2 s | 0.4 s / 0.03 s / 0.2 s |
| A fresh screen built inside the running app | 0.05 s | 0.04 s |
| Two simulators at once on one runner | Worked, 14 s and 19 s per start | Failed: both timed out while reading the screen |

| Platform behaviour | In the simulator |
| --- | --- |
| Location dialog, positions, access granted and withdrawn (steps 25, 26, 29, 31) | Real. The dialog's switch for the precise location was not found by the probe's query, so approximate access is unproven. |
| The system ends the app in the background, the app returns (steps 58, 59) | Real: the scene's state came back after an end by XCTest, by `simctl` and by SIGKILL. |
| The user closes the app (step 54) | **Open.** On iOS 26 a swipe in the app switcher ended the app, but the next start, made by XCTest, still had the scene's state. APPLE-3 and STEPS 4.6 (16) expect iOS to discard it. On iOS 27 the swipe did not close the app. Wave 1 checks this again with a start from the app's icon; if the state stays, the app cannot tell the user's close from the system's, and the product owner hears of it. |
| Text size (step 46), rotation, iPad window by dragging its corner (step 251) | Real. |
| Device restart (step 60) | Real, about 2 min each, for 4 scenarios. |
| Continued-processing task (APPLE-3, step 255) | Not available on either version: the scheduler refuses the task (on iOS 27 with "BGTaskScheduler is not available on this platform"). The 5 scenarios with step 255 use the seam of STEPS 4.6 (17); the real task needs a manual check on an iPhone. |
| Compass heading (step 203) | Not available; through the location seam, as step 203's scenario allows. |

### What follows for the scenarios

- **One start of the app for each scenario is too slow.** 994 starts at 9 to 14 s are 2.5 to 3.9 h
  before any other step. GitHub's Free plan runs 5 macOS jobs at once; with 4 of them for the
  scenarios that is about 37 to 58 min for the starts alone (calculated).
- **One simulator per runner.** Two at once failed on iOS 26.
- **So the harness keeps the app running** and builds a fresh app graph, store and screen inside it
  for each scenario. Only scenarios that observe the process itself (steps 54, 58 to 61, 209, 219
  and the like) start it anew. The harness proof must show that nothing carries over between two
  scenarios (STEPS 4). The architect decides, after a spike in wave 1, whether the touches come
  from XCUITest outside the app or from inside the test build.
- **Aim: a pull request's iOS jobs within 20 min (DX-3), without the wait for a runner.** Unproven until
  the first full run.
- **A job that got no runner is not a failure of the code.** It is started again and noted as such.

## The plan

The run is one OpenSpec change, `ios-app`, in work packages like `android-app`, on one branch with
one pull request. It never reads `web/` or `android/` (GEN-7); it reads `docs/`, `openspec/`,
`spec/` and the shared tools.

| Wave | Work | Gate |
| --- | --- | --- |
| 0 | The architect's design: stack, seam, harness, CI jobs, package briefs | Strict validation |
| 1 | Project, Swift package, seam, CI jobs; spikes for the harness, approximate access and the close in the app switcher | Builds on Linux and macOS; the spikes are measured |
| 2 | Scenario harness, case runner, app skeleton | GEN-13 point 2: the harness proves itself |
| 3 | Step definitions against a stub; calculations, search, network and stores on Linux | Every iOS step runs once in the self-test |
| 4 | Overlay and sunshine, map, time panel, search, settings, location | All 96 cases pass on Linux and macOS |
| 5 | Offline regions, debug box, iPad windows | First full scenario run |
| 6 | Closing the failures by cause, in rounds from CI | Only reported conflicts are left red |
| 7 | Release, documents, stability runs, review with a fresh context | GEN-15 |

Android took about 40 hours of wall clock. This run should take 40 to 60 hours (an estimate: the
same number of packages, but every UI loop goes through a macOS runner).

Choices the run takes unless the product owner objects:

- Xcode 27 and its SDK, lowest version iOS 26 (APPLE-1). The scenarios run on the iOS 27
  simulator; one smaller job runs on iOS 26. Apple requires the iOS 27 SDK for the App Store from
  April 2027.
- Swift and SwiftUI. The architect decides on the map: a renderer of its own or MapLibre Native.
- WebP elevation tiles are decoded by a bundled libwebp, because Apple's decoder converts colours
  (TERR-1); the case runner then uses the app's own decoder on Linux too (QA-4).
- After a device restart the app starts as the platform's scene restoration gives it; the spec
  leaves this open and no scenario depends on it.
- Bundle identifier `com.sunshine.app`, as the scenarios expect. Whether it is free shows only when
  it is registered with an Apple Developer account.

## The spec

Draft 0.14 holds what this run needs: GEN-19 (the run in a cloud session with GitHub's macOS
runners), GEN-9 and the first prompt (the pull request opens as a draft; decided on 18 December)
and GEN-11 (what `main` may take during the run, answer 3). For iOS, the local loops of DX-2 and
DX-3 hold for what builds on Linux.

## The product owner's answers (22 December 2026)

| # | Question | Answer |
| --- | --- | --- |
| 1 | Spec 0.14 before the run? | Yes, merged before the go. |
| 2 | How to try the app? | No Apple Developer account for now: CI's screenshots and the simulator build. The 39 manual checks stay open, and so does whether `com.sunshine.app` is free. |
| 3 | `main` during the run? | Merges that concern only the website or Android are allowed. The run merges `main` into its branch at the end of each wave. |
| 4 | The other terms | As for Android: no cap on usage, Opus helpers with Fable for the design and the final review, version 0.1.0, one pull request. |

Still needed: the merge of draft 0.14 and the go.
