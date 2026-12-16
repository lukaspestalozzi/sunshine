# Sunshine for Android

The Android app of Sunshine (ANDROID-1 to ANDROID-3), built by the change `android-app`
(`openspec/changes/android-app/`, design D1 to D8). Kotlin and Jetpack Compose, one activity,
Android 10 (API level 29) and newer. This file says how to install, build, run and test it
(DX-1) and what is where.

Every Gradle command goes through `node android/scripts/run.mjs`, which prints the command it
runs, adds `--offline` once `setup` has filled Gradle's cache, and lets one Gradle build at a
time run in a worktree (a second command waits for the first).

## Install

You need Node in the version of `.node-version` (the repository's), JDK 21 and the Android SDK
with its command-line tools (`ANDROID_HOME`, else `/opt/android-sdk`).

```
pnpm install --frozen-lockfile            # once, in the repository root
node android/scripts/run.mjs setup        # checks JDK 21 and the SDK, installs the SDK platform
                                          # android-37.2 when it is missing, fetches the Gradle
                                          # wrapper and every pinned dependency
```

`setup` marks Gradle's cache (`~/.gradle`, or `GRADLE_USER_HOME`) complete for the current pins;
later commands then run offline. When an offline build misses something, the mark is removed and
the build runs once more online. Run `setup` again after a change of a version or a lock file.

Every version is pinned in `gradle/libs.versions.toml`, and every configuration of every module
is locked in a `gradle.lockfile` beside its build file. After a change of a version, write the
lock files again with `node android/scripts/run.mjs locks` and commit them.

## Build

```
node android/scripts/run.mjs build         # apks and lint in one Gradle run
node android/scripts/run.mjs apks          # both APKs and the APK's checks (CI: android-build)
node android/scripts/run.mjs lint          # Android Lint, Licensee, the notices (CI: android-lint)
```

Builds the APK `android/app/build/outputs/apk/release/app-release.apk` (the release build type,
signed with the debug key, not minified: ANDROID-1) and the test APK
`android/app/build/outputs/apk/androidTest/release/app-release-androidTest.apk`, runs Android Lint
(every warning fails) and Licensee (the libraries' licences: Apache-2.0, MIT, BSD-2-Clause,
BSD-3-Clause), checks that `applib/src/main/assets/licences.json` matches the libraries, then
checks the APK with `android/scripts/apk.mjs`: the application id `com.sunshine.app`, the name,
the version, Android 10 and newer, the permissions of ANDROID-2 and nothing else, no class of the
harness. After a change of a library, `node android/scripts/run.mjs licences` writes the notices
again. CI runs the two halves in two jobs (design D7): the emulator's jobs wait only for the APKs.

CI's job `android-build` uploads the APK of each push as the artifact
`sunshine-android-<version>.apk` (DX-6). Each CI run signs it with its runner's own debug key, so
an APK of another run installs over an earlier one only after that one is uninstalled.

## Run

```
node android/scripts/run.mjs app          # starts the emulator profile `default` when none runs,
                                          # installs the APK and starts it (needs KVM)
```

On a phone: install the APK with `adb install -r <apk>` or by opening the file on the phone.

## Test

| What | Command | Notes |
| --- | --- | --- |
| Boundaries and style | `node android/scripts/run.mjs style` | `check-boundaries.mjs` (design D5.6), then ktlint (`.editorconfig`). `style --fix` formats. |
| Unit tests | `node android/scripts/run.mjs unit` | The unit tests of `core`, `applib`, `harness` and `app` (Robolectric, offline), then `node --test android/scripts/`; prints the counts. |
| Cases | `node android/scripts/run.mjs cases [--case <name>] [--failed]` | The cases of `spec/cases/` on the JVM (QA-4); writes `android/reports/cases.json`. |
| Self-test | `node android/scripts/run.mjs selftest [--complete] [--feature <name>]` | The harness against its stub (`harness/src/main/assets/selftest/`): each scenario passes, or fails at its `@fails-at-<n>` step with its `# fails with:` sentence; then the checks after the suite. Writes `android/reports/selftest.json`. About 30 s. |
| Scenarios on the JVM | `node android/scripts/run.mjs scenarios [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed] [--shard n/m] [--forks n]` | Robolectric; writes `android/reports/jvm.json`, with `--shard n/m` `jvm-shard-<n>.json`, and for each failed scenario `android/reports/artifacts/<scenario>/` (the failure, a screenshot, the semantics tree, the request log, the app's log). One scenario: about 5 s with Gradle's daemon running, 20 s without. The suite is one test class, and Gradle gives a whole class to one JVM: `--forks` changes nothing yet. `--failed` runs the scenarios that failed in the parts that the last run left. |
| The JVM's parts | `node android/scripts/verify-jvm-report.mjs [--timing] [<part.json> …]` | Every JVM scenario (no `@emulator`, no case, no timing scenario) ran once and passed (design D6.2); the shared report check cannot judge the JVM's parts. |
| Timing on the JVM | `node android/scripts/run.mjs timing` | The timing scenarios for the local loop; their numbers are not the report's. Writes `android/reports/jvm-timing.json`. |
| Scenarios on the emulator | `node android/scripts/run.mjs emulator [--profile <p>] [--shard n/m] [--rule <ID>] [--name "<scenario>"] [--timing]` | The Android test report (QA-3); needs KVM. See [The emulator](#the-emulator) for every option. |
| Every CI check | `./scripts/verify-local.sh` | With `BASE_REF=origin/<base>` also what CI runs for a pull request (GEN-9). `--quick`: the quick check (DX-3). |

A suite or a command that a later package of the change brings says so ("suite selftest comes
with package 02") and exits 1. A unit test reads nothing from the network (QA-6): Robolectric
runs offline from the jar that Gradle's cache holds, copied to `android/build/robolectric/`.

## The emulator

The emulator's run is the Android test report (design D6.3, docs/test-report.md 6.5). It needs
KVM (`/dev/kvm`) and the SDK's command-line tools; CI runs it for pull requests and `main` (jobs
`android-emulator`, `android-emulator-selftest`, `android-emulator-selftest-complete`,
`android-devices`, `android-device-cases`, `android-timing`, `report-android`). Without KVM,
`./scripts/verify-local.sh` says so in a `[NOTE]` and leaves it to CI.

```
android/scripts/emulator.sh <profile>          # installs the image, makes the AVD, starts it
                                               # headless, returns once it has booted, sets it up
android/scripts/emulator.sh stop
node android/scripts/emulator-run.mjs [--profile <p>] [--shard n/m] [--timing]
     [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed] [--part <name> [--append]]
node android/scripts/emulator-run.mjs --selftest [--complete] [--feature <f>] [--summary <file>]
node android/scripts/emulator-run.mjs --selftest --shard n/m      # part n of the self-test
node android/scripts/emulator-run.mjs --selftest-union --complete # the union of the parts
node android/scripts/emulator-run.mjs --cases [--case <name>]
node android/scripts/emulator-run.mjs --plan   # the shards, the profiles, the self-test's parts
```

Every command takes `--dry-run`, which prints what would run and each `adb` or SDK command
without a device. `run.mjs emulator` passes its options to `emulator-run.mjs`.

- **Profiles** (`scripts/emulator-images.json`): `default` (`android-37.0`, Google APIs, 800 × 1700
  px at 320 dpi, 4 GB), `android-10`, `android-12`, `android-13` and `no-play` (AOSP, without
  Google Play services). A scenario runs on the profile whose device tags are exactly its own
  (`@android-10`, `@no-play-services`, …), on `default` without one; a `@window-<w>x<h>` scenario
  gets that size by `wm size` at the profile's density. The file also holds the number of
  shards of `android-emulator` (13), the real limit of a scenario (300 s) and of the cases (900 s),
  the seconds that size the self-test's parts (`selftest`: 5 s a scenario, at most 900 s of
  scenarios a part), and the images' and the emulator's revisions: null until the first CI run
  prints them as notices; a pinned revision that differs fails `emulator.sh`.
- **A run**: the scenarios are compiled (`features.mjs`; `--compiled` takes `build/` as it is),
  the device is checked against the profile (API level, Google Play services), both APKs are
  installed, and the compiled files, the self-test's files and the pinned tiles that the
  scenarios name are pushed to `/data/local/tmp/sunshine/`. Each scenario then runs in an
  instrumentation of its own after `pm clear` and the profile's resets (window, density, font
  scale, rotation, dark mode, the location switch, the log): `am instrument -e class
  sunshine.emulator.ScenarioOnDevice -e sunshine.scenario64 <id in base64url> …
  com.sunshine.app.test/sunshine.emulator.HarnessRunner`. The device sends the scenario's entry as
  an instrumentation status; the script joins the entries into the part. An instrumentation that
  ends without one is a failure at the step that ran last: "the process died: <the crash from the
  log>", or the real limit. Nothing is retried.
- **The self-test** (design D6.2, D7): `--selftest` runs the self-test's scenarios on the
  stub, each judged by its `@fails-at` tag: the log says `as expected` or `NOT AS EXPECTED` with
  what differs (a `@fails-at` scenario that fails at its step with its sentence is as expected).
  Then the checks after the suite run on the device over the run's scenarios (the failing step's
  name in the part, the emulator's steps of STEPS.md 4.8 against the definitions marked
  emulator-only), and the run writes its record, `reports/emulator/<part>.record.json` (each
  scenario's verdict and the steps it ran, the device's checks, the steps that have a
  definition). The whole self-test takes 45 to 80 min on one emulator, so CI runs it in parts
  (`--shard n/m`, the job `android-emulator-selftest`; the plan sizes them from `selftest` of
  `emulator-images.json`), and `--selftest-union --complete` (the job
  `android-emulator-selftest-complete`, whose summary shows the result) checks once over the
  union of the parts' records: every self-test scenario ran in exactly one part and as expected,
  no part's checks found anything, and every Android step of the vocabulary has a definition and
  ran on the emulator, the emulator's steps included (`selftest --complete`). Locally
  `--selftest [--complete]` is the whole self-test followed by the same union over its one
  record. The self-test's runs push the tiles of the sets and the case folders (with their `dem`
  sets' tiles) that its scenarios name (steps 22 and 199).
- **Parts** (`reports/`): `shard-<n>.json`, `timing.json`, `device-<profile>.json` (CI writes the
  four other profiles into `shard-<shards + 1>.json`, today `shard-14.json`, with `--part
  shard-14 --append`), `targeted.json` (a
  selection), `emulator.json` (a whole profile without a shard), `emulator-selftest.json` (the
  whole self-test, or the union of its parts `emulator-selftest-<n>.json`; never in the report),
  `device-cases.json` (checked with `report-check.mjs --only cases`, not part of the report).
- **What a failure leaves** (DX-5): `reports/artifacts/<scenario>/` with the device's files (the
  failure with its steps, the screenshot, the semantics tree, the request log, the app's log),
  `logcat.txt` and `instrumentation.txt`, and a screenshot by `screencap` when the process died
  (in the self-test, for each scenario that is not as expected);
  `reports/emulator/<part>.log` (every instrumentation's output), `<part>.timings.json` (each
  scenario's real time, for the shards' weights: `node android/scripts/weights.mjs <round>…`
  writes `harness/weights.json` again from the downloaded artifacts of CI runs) and `emulator-<profile>.log` (the emulator's
  output). CI uploads them as `android-emulator-*` artifacts, also when tests fail.
- **The device's side** (`app/src/androidTest/`): `HarnessRunner` (the instrumentation's runner:
  the harness's application, the arguments as system properties, the statuses),
  `ScenarioOnDevice` and `CasesOnDevice` (the instrumentation's tests), `device/` (the emulator's
  `Device`: the app's process through `ActivityScenario`, the screen through `UiAutomation`, the
  shell; the parts that package 32 brings throw "comes with package 32"). The test APK's own
  activities would run in another process, so the self-test's stub is shown in the app's own
  activity.
- **If an app cannot read `/data/local/tmp`** on an image, `--device-root` names another folder
  that the app can read; the run pushes there.

## What is where

| Path | What |
| --- | --- |
| `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties` | The four modules, the repositories (Google, a mirror of Maven Central, Maven Central), locking, ktlint, Robolectric's offline jar, the settings of every test JVM. |
| `gradle/libs.versions.toml`, `gradle/wrapper/`, `gradlew`, `*.lockfile`, `*/gradle.lockfile` | Every version and every locked dependency; the Gradle wrapper with its checksum. |
| `.editorconfig` | ktlint's rules (the Android Studio code style). |
| `core/` | `sunshine.core`: the calculations, pure Kotlin, no Android, no clock, no I/O (design D3). |
| `applib/src/main/kotlin/sunshine/app/platform/` | The seam (design D5.1): `Platform` and one file per part, each with its interface and its real implementation. The only code that touches time, threads, the network, storage, positions, background work and other apps. |
| `applib/src/main/kotlin/sunshine/app/testhook/` | `TestHook` (what the app reports to a harness), `TestIds` (the test ids of STEPS 10.2), `SunshineSemantics` (the readable states of STEPS 10.3). |
| `applib/src/main/kotlin/sunshine/app/` | `SunshineApplication` (builds the platform, then `AppGraph`), `AppGraph` (the app's services), and the layers `data/`, `engine/`, `state/`, `ui/`, `work/` (design D3). |
| `applib/src/main/assets/licences.json` | The libraries of the APK and their licences, from Licensee's report. |
| `applib/src/main/res/font/`, `applib/src/main/assets/notices/` | The bundled faces of LOOK-2 (Atkinson Hyperlegible Next, with the marks `′` and `″` of Noto Sans, and Mono) and the notices of the faces and of Material Symbols Rounded, with their sources and checksums (`fonts-and-icons.json`). |
| `app/` | The delivered app: its manifest (identity, permissions, WorkManager's service, backup rules), resources and build file. Its test source sets hold the JVM's suites (`src/test`) and the emulator's runner (`src/androidTest`). |
| `harness/` | The test harness (design D6). Test code: the APK holds none of it. |
| `harness/src/main/kotlin/sunshine/harness/app/` | The simulated clock, the harness's application and platform, and the parts of the platform that the world drives: HTTP, connectivity, storage, the hook, WorkManager's executor. |
| `harness/src/main/kotlin/sunshine/harness/run/` | The runner (design D6.2): the compiled scenarios (`Compiled.kt`), the parameter types of STEPS 3 (`Params.kt`), the step registry, a scenario's run with idle and S's advance (`ScenarioRun.kt`, `Idle.kt`, `Advance.kt`), the limits, the selection, the suites and the self-test's checks. |
| `harness/src/main/kotlin/sunshine/harness/world/` | The world of STEPS 4: S and the zones (`Clock.kt`), the three servers and their request log, the answer rules, the terrain and its tiles, the seed, and what the steps of later packages store. |
| `harness/src/main/kotlin/sunshine/harness/device/Device.kt` | The device's parts, which the JVM (`app/src/test/kotlin/sunshine/jvm/device/`) and the emulator implement. |
| `harness/src/main/kotlin/sunshine/harness/ui/` | Reading the screen: the semantics tree and its visible text (`Tree.kt`), finding and tapping a target (`Find.kt`), and one file per later reading (text, gestures, controls, boxes, pixels, …). |
| `harness/src/main/resources/sunshine/harness/ui/` | What the screen's readings compare with: the names of Material Symbols Rounded and the outlines of the symbols that the app shows (steps 139, 233), each with its source and licence in its header. |
| `harness/src/main/kotlin/sunshine/harness/steps/` | The step definitions, one file per package: `<Name>.kt` declares `fun <name>Steps(r: Registry)`, which registers its steps by number; the registry finds the files by name. |
| `harness/src/main/kotlin/sunshine/harness/report/` | The report writer (QA-3): one part per run, and the artifacts of a failed scenario. |
| `harness/src/main/kotlin/sunshine/harness/stub/`, `harness/src/main/assets/selftest/` | The self-test's stub (an activity with every test id, driven by a stage in `selftest/stages/`) and its scenarios. |
| `harness/weights.json` | The measured milliseconds per scenario on the emulator (`scripts/weights.mjs`, from CI's rounds) by which `shards.mjs` balances the shards of the emulator and of the JVM. |
| `app/src/androidTest/kotlin/sunshine/emulator/` | The emulator's runner and its device (design D6.3, [The emulator](#the-emulator)). |
| `app/src/test/kotlin/sunshine/jvm/` | The JVM's suites (`suites/`: `SelfTest`, `Scenarios`, `Timing`, one test per scenario) and its device (`device/`). |
| `scripts/` | Node, no dependencies: `run.mjs` (every command), `check-boundaries.mjs` (design D5.6), `apk.mjs` (the APK's checks), `features.mjs` (the scenarios compiled into `build/scenarios.json` and `build/selftest.json` before every suite), `shards.mjs` (the shards), `weights.mjs` (the shards' weights from measured runs), `verify-jvm-report.mjs` (the JVM's parts), `emulator.sh`, `emulator-run.mjs` and `emulator-images.json` (the emulator), their tests under `scripts/test/` (`node --test android/scripts/`; the emulator's against a fake `adb` and SDK, `test/fixtures/`). |
| `build/`, `*/build/`, `reports/` | What builds and test runs write; not in Git. |
