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
node android/scripts/run.mjs build
```

Builds the APK `android/app/build/outputs/apk/release/app-release.apk` (the release build type,
signed with the debug key, not minified: ANDROID-1) and the test APK
`android/app/build/outputs/apk/androidTest/release/app-release-androidTest.apk`, runs Android Lint
(every warning fails) and Licensee (the libraries' licences: Apache-2.0, MIT, BSD-2-Clause,
BSD-3-Clause), checks that `applib/src/main/assets/licences.json` matches the libraries, then
checks the APK with `android/scripts/apk.mjs`: the application id `com.sunshine.app`, the name,
the version, Android 10 and newer, the permissions of ANDROID-2 and nothing else, no class of the
harness. After a change of a library, `node android/scripts/run.mjs licences` writes the notices
again.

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
| Scenarios on the emulator | `node android/scripts/run.mjs emulator [--profile <p>] [--shard n/m] [--rule <ID>] [--name "<scenario>"] [--timing]` | The Android test report (QA-3); needs KVM. |
| Every CI check | `./scripts/verify-local.sh` | With `BASE_REF=origin/<base>` also what CI runs for a pull request (GEN-9). `--quick`: the quick check (DX-3). |

A suite or a command that a later package of the change brings says so ("suite selftest comes
with package 02") and exits 1. A unit test reads nothing from the network (QA-6): Robolectric
runs offline from the jar that Gradle's cache holds, copied to `android/build/robolectric/`.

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
| `app/` | The delivered app: its manifest (identity, permissions, WorkManager's service, backup rules), resources and build file. Its test source sets hold the JVM's suites (`src/test`) and the emulator's runner (`src/androidTest`). |
| `harness/` | The test harness (design D6). Test code: the APK holds none of it. |
| `harness/src/main/kotlin/sunshine/harness/app/` | The simulated clock, the harness's application and platform, and the parts of the platform that the world drives: HTTP, connectivity, storage, the hook, WorkManager's executor. |
| `harness/src/main/kotlin/sunshine/harness/run/` | The runner (design D6.2): the compiled scenarios (`Compiled.kt`), the parameter types of STEPS 3 (`Params.kt`), the step registry, a scenario's run with idle and S's advance (`ScenarioRun.kt`, `Idle.kt`, `Advance.kt`), the limits, the selection, the suites and the self-test's checks. |
| `harness/src/main/kotlin/sunshine/harness/world/` | The world of STEPS 4: S and the zones (`Clock.kt`), the three servers and their request log, the answer rules, the terrain and its tiles, the seed, and what the steps of later packages store. |
| `harness/src/main/kotlin/sunshine/harness/device/Device.kt` | The device's parts, which the JVM (`app/src/test/kotlin/sunshine/jvm/device/`) and the emulator implement. |
| `harness/src/main/kotlin/sunshine/harness/ui/` | Reading the screen: the semantics tree and its visible text (`Tree.kt`), finding and tapping a target (`Find.kt`), and one file per later reading (text, gestures, controls, boxes, pixels, …). |
| `harness/src/main/kotlin/sunshine/harness/steps/` | The step definitions, one file per package: `<Name>.kt` declares `fun <name>Steps(r: Registry)`, which registers its steps by number; the registry finds the files by name. |
| `harness/src/main/kotlin/sunshine/harness/report/` | The report writer (QA-3): one part per run, and the artifacts of a failed scenario. |
| `harness/src/main/kotlin/sunshine/harness/stub/`, `harness/src/main/assets/selftest/` | The self-test's stub (an activity with every test id, driven by a stage in `selftest/stages/`) and its scenarios. |
| `harness/weights.json` | The measured seconds per scenario by which `shards.mjs` balances the shards; empty until measured. |
| `app/src/test/kotlin/sunshine/jvm/` | The JVM's suites (`suites/`: `SelfTest`, `Scenarios`, `Timing`, one test per scenario) and its device (`device/`). |
| `scripts/` | Node, no dependencies: `run.mjs` (every command), `check-boundaries.mjs` (design D5.6), `apk.mjs` (the APK's checks), `features.mjs` (the scenarios compiled into `build/scenarios.json` and `build/selftest.json` before every suite), `shards.mjs` (the shards), `verify-jvm-report.mjs` (the JVM's parts), their tests under `scripts/test/` (`node --test android/scripts/`). |
| `build/`, `*/build/`, `reports/` | What builds and test runs write; not in Git. |
