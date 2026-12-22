# Preparation of the iPhone app's generation

State on 22 December 2026. The run has not started: it waits for the product owner's go
(GEN-12). This file holds what phase 1 checked by trying, the plan that follows from it, the spec
wording it needs and the questions. The run copies the answers into its report (GEN-16) and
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

A throwaway app and its UI tests ran on GitHub's image `xcode-27` (run 51022885088; commit
`b001c8e` holds the code, which is no longer in the tree). The runner has 3 cores and 7 GB.

| Measured | Value |
| --- | --- |
| Wait for a runner | 4 s, 1 min and 21 min; twice GitHub dropped the job after 15 min without a runner ("capacity constraints") |
| Clean build / build after one change (small app) | 37 s / 7 s |
| Boot of a new iPhone / iPad simulator, restart | 179 s / 71 s, 116 s |
| Start of the app by a UI test, one tap, two reads | 14 s each; most of it is XCTest's own setup |
| A tap / a read / a screenshot from outside the app | 0.4 s / 0.02 s / 0.2 s |
| A fresh screen built inside the running app | 0.05 s |
| Two simulators at once on one runner | About the same time per start as one, so nearly twice the work |

| Platform behaviour | In the simulator |
| --- | --- |
| Location dialog, positions, access granted and withdrawn (steps 25, 26, 29, 31) | Real. The dialog's switch for the precise location was not found by the probe's query, so approximate access is unproven. |
| The system ends the app in the background, the app returns (steps 58, 59) | Real: the scene's state came back after an end by XCTest, by `simctl` and by SIGKILL. |
| The user closes the app (step 54) | The probe's swipe in the app switcher did not close it. STEPS 4.6 (16) already allows discarding the restoration data instead. |
| Text size (step 46), rotation, iPad window by dragging its corner (step 251) | Real. |
| Device restart (step 60) | Real, about 2 min each, for 4 scenarios. |
| Continued-processing task (APPLE-3, step 255) | Not available: "BGTaskScheduler is not available on this platform". The 5 scenarios with step 255 use the seam of STEPS 4.6 (17); the real task needs a manual check on an iPhone. |
| Compass heading (step 203) | Not available; through the location seam, as step 203's scenario allows. |

The same probe on the image `macos-26` (Xcode 26.6, iOS 26.5) had not finished when this was
written.

### What follows for the scenarios

- **One start of the app for each scenario is too slow.** 994 starts at 14 s are 3.9 h before any
  other step. GitHub's Free plan runs 5 macOS jobs at once. With 4 jobs of 2 simulators that is
  about 30 min for the starts alone (calculated).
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

## Proposed spec wording (draft 0.14)

GEN-19 puts an iPhone run on the product owner's Mac, which the decision above replaces. GEN-9's new
wording was decided on 18 December and is not in the spec yet.

**GEN-19**, the sentence "An iOS generation runs where Xcode runs: on the product owner's Mac,
directly or through Remote Control." becomes:

> An iOS generation runs in a cloud session too: the code that needs no Apple framework builds and
> is tested there with Swift on Linux, and GitHub's macOS runners build the app and run its
> scenarios on the simulator. The step definitions say which steps the simulator cannot perform and
> what they model instead.

**GEN-9** becomes:

> GitHub Actions runs on every pull request and on `main`, and builds and tests every
> implementation, iOS on its macOS runners. One script runs locally every check of CI that the
> machine can run, with the same pinned tools and browser builds. An agent opens a pull request as a
> draft once the checks of what it changed pass locally (the quick check and the targeted tests of
> the touched parts); CI on the draft runs every check. The agent marks a pull request ready for
> review only when CI passes on its last commit. Branches are pushed often.

The first prompt (GEN-20) changes with GEN-9: the pull request opens as a draft and is marked ready
once CI passes. For iOS, DX-2's and DX-3's local loops hold for what builds on Linux.

## Questions for the product owner

1. **Spec 0.14 first?** a) Yes: a pull request with the wording above, merged before the go
   (recommended). b) Run on 0.13 and report the difference.
2. **How do you want to try the app?** A simulator build does not install on an iPhone, and your
   Mac has no Xcode (it could take 26.3 at most; whether that runs this app is not checked). a) Apple Developer Program (USD 99 a year): CI signs the app
   and TestFlight installs it on your iPhone; needed by the end of the run, not at its start
   (recommended if you have an iPhone). b) No account for now: you get CI's screenshots and the
   simulator build, and the 39 manual checks stay open.
3. **`main` during the run.** GEN-11 keeps it unchanged until the iOS pull request is merged.
   a) Keep to that (recommended). b) Allow merges that touch only `web/` or `android/`.
4. **The rest as for Android?** No cap on usage, Opus helpers with Fable for the design and the
   final review, version 0.1.0, one pull request. a) Yes (recommended). b) Other terms.
