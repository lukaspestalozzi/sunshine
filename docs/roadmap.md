# Roadmap

Ordered list of the planned work of the generation from spec draft 0.12. Each row becomes one or
more OpenSpec changes under `openspec/changes/` (propose, apply, verify, archive); a row may be
split into several changes when it is proposed. Open decisions are taken in the change's
`design.md` by the run itself, which records the reading it took (GEN-6, GEN-12); the product
owner reviews them in the pull request. The change names, the capability names and the questions
under "Open decisions" are drafts until the change is proposed. What is done, in progress and
next in the running generation is in `docs/generation/progress.md`.

| # | Change | Capabilities | Scope | Open decisions | Status |
|---|--------|--------------|-------|----------------|--------|
| 1 | `requirements-and-scenarios` | every capability of `openspec/specs/` (new); not named yet | The shared requirements and scenarios of every rule of sections 1 to 6 of the spec, apart from 4.2, for all three platforms, written with the step vocabulary of `openspec/STEPS.md` from the spec alone, before any code, and checked by agents that did not write them; they pass OpenSpec's strict validation and the rule check (QA-1, GEN-13 point 1). | How the rules are grouped into capability files. | done: written into `openspec/specs/` directly (24 capabilities), not as a change |
| 2 | `test-harness-and-checks` | none (tooling) | The test harness and the checks, proven before any feature code: the rule check, the scenario check and the generator of runnable scenarios (QA-1), the report check (QA-3), the lock (QA-5), the list of manual checks (QA-7) and of trust-critical files (QA-8), in CI and in `scripts/verify-local.sh`; a wrong calculation fails a case, a scenario missing from a report fails the report check, a changed case fails the lock (GEN-13 point 2). | Where each check lives and in which language. | done: `tools/spec/`, `tools/checks/`; the website's harness proof is part of row 3 |
| 3 | `web-app` | none new: it implements the capabilities of `openspec/specs/` | The website (sections 1 to 5 and 6.3), generated first (GEN-7), as one OpenSpec change in work packages: its build, case runner, step definitions and test report, CI jobs and the published site (DX-6), until GEN-15 holds. | Taken in the change's `design.md`: the website's stack (GEN-2, D1); its host (DX-6, D7). | implemented (0.2.0); release checked by package 35; the review (task 7.2) and the archive are left |
| 4 | `android-app` | none new: it implements the capabilities of `openspec/specs/` | The Android app (sections 1 to 5 and 6.1), with the offline regions, generated after the website without reading its code (GEN-7): build, case runner, step definitions on the JVM and the emulator (GEN-19), test report, CI jobs and the APK as a CI artifact (ANDROID-1, DX-6), until GEN-15 holds. | Taken in the change's `design.md` (D1 to D10): Kotlin and Jetpack Compose, a map renderer of its own, WorkManager, Robolectric on the JVM, the emulator in CI. | implemented (0.1.0) in `android/`, 8 waves, 41 packages; release checked by package 41 and a fresh review (task 8.2), its findings fixed or reported (`docs/generation/android-report.md`); W, the harness's wait between two answers (AR) and the archive are left |
| 4a | `steps-position-accuracy`, `emulator-probe`, `emulator-dialog-providers`, `emulator-compass`, `emulator-overhead`, `emulator-keyboard-dialog`, `emulator-driver` | none (tests) | The Android emulator tests the platform itself: a driver outside the app's process runs every scenario, and the known limits are gone (the product owner's decisions of 2026-12-18 to 2026-12-21; STEPS.md 1.5 and 1.6). | Taken in each change's `design.md`. | done (pull requests 50 to 56); archived 2026-12-22 |
| 4b | `test-tiers` | none (tests) | What CI runs when: a pull request runs only the platforms it touches, the emulator runs Android's device scenarios in a pull request and every scenario on `main`, and the emulator's self-test runs when its inputs change (the product owner's decisions of 2026-12-24; spec draft 0.15, STEPS.md 1.7). Followed by `device-journeys`. | Taken in the change's `design.md`. | done (pull request 62); archived 2026-12-25 |
| 4c | `device-journeys` | none (tests) | Only a few journeys, user stories that cross several features in one launch, and the timing scenarios run on a device; the run without a device gives every other result (the product owner's decisions of 2026-12-24; spec draft 0.16, STEPS.md 1.8 and 1.9). First on Android, then on the iPhone; then the emulator's definitions that no journey uses go. | Taken in the change's `design.md`. | both apps done (pull request 64); left: the emulator's definitions that no journey uses, after three green runs on `main` |
| 5 | `ios-app` | none new: it implements the capabilities of `openspec/specs/` | The iOS app (sections 1 to 5 and 6.2), with the offline regions, generated last (GEN-7), in a cloud session with GitHub's macOS runners (decided 2026-12-22, `docs/generation/ios-preparation.md`; GEN-19); a simulator build until signing is decided (DX-6). | Taken in the change's `design.md` (D1 to D10): Swift 6 and SwiftUI, a map renderer of its own, a portable package tested on Linux, the simulator in CI. Open: another bundle identifier if `com.sunshine.app` is taken (APPLE-1). | in progress since 2026-12-22: the app is built (0.1.0) in `ios/`, 7 waves, 43 packages, tested on the simulator and reviewed (`docs/generation/ios-report.md`); the product owner's review and the archive are left |

What follows after `ios-app`. None of it has a change yet; each waits for something outside the
repository:

- **The main run on iOS 27.** The simulator's jobs run on iOS 26.5, APPLE-1's lowest version, and
  the journeys of the iPhone 17 also on iOS 27 in the job `ios27`, because GitHub's runners with Xcode 27 mostly did not
  start in December 2026. When they do, the main run can move to iOS 27 and the small job to the lowest
  version (design D7 of `ios-app`).
- **An iPhone for the manual checks.** 39 checks of QA-7 are open, and the background download has
  never run on a device (`ios/README.md`, "The manual checks (QA-7)").
- **An Apple Developer account.** Signing, TestFlight and the App Store need it, and it shows whether
  `com.sunshine.app` is free (APPLE-1). The project builds without signing until then.

v1 is not decided. The product owner decides signing, the icon, the channel and version 1.0.0
before a public release (ANDROID-1, APPLE-1); until then a generation delivers the version
`0.<generation>.0`.

Decided while drafting (given in the setup's brief, 2026-12-14):
- **The rows and their order.** Given as decided; it follows the order of GEN-13 (requirements
  and scenarios, then the harness, then the implementation) and of GEN-7 (the website, then
  Android, then iOS).

Drafted by the setup, not decided by the user (2026-12-14). Check each when the change is
proposed:
- The change names, the capability column and the questions under "Open decisions".

## Open, not assigned to a change

No planned change needs the answer before a public release:

- Mapterhorn's maintainers are asked before a public release (SRC-1).
