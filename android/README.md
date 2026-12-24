# Sunshine for Android

The Android app of Sunshine (ANDROID-1 to ANDROID-3), built by the change `android-app`
(`openspec/changes/android-app/`, design D1 to D10) and brought to spec draft 0.13 by the change
`android-0-13` (`openspec/changes/android-0-13/`, design E1 to E6). Kotlin and Jetpack Compose, one activity,
Android 10 (API level 29) and newer. This file says how to install, build, run and test it
(DX-1), what CI runs and how to run a part of it (DX-2), how to run the manual checks (QA-7), and
what is where.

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
node android/scripts/run.mjs apks          # the APKs and the APK's checks (CI: android-build)
node android/scripts/run.mjs lint          # Android Lint, Licensee, the notices (CI: android-lint)
```

Builds the APK `android/app/build/outputs/apk/release/app-release.apk` (the release build type,
signed with the debug key, not minified: ANDROID-1), the agent build that the emulator's
scenarios run (`apk/agent/app-agent.apk`, and `apk/agent-update/app-agent-update.apk` with the
version code 101 for step 209) and the driver (`android/driver/build/outputs/apk/agent/driver-agent.apk`), runs Android Lint
(every warning fails) and Licensee (the libraries' licences: Apache-2.0, MIT, BSD-2-Clause,
BSD-3-Clause), checks that `applib/src/main/assets/licences.json` matches the libraries, then
checks the APK with `android/scripts/apk.mjs`: the application id `com.sunshine.app`, the name,
the version, Android 10 and newer, the permissions of ANDROID-2 and nothing else, no class of the
harness; and the agent build against the delivered APK: it differs only by the agent's classes,
files and manifest entries, with every library in the delivered version and every file and
resource of the delivered APK unchanged. After a change of a library, `node android/scripts/run.mjs licences` writes the notices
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
| Unit tests | `node android/scripts/run.mjs unit [--modules <m,…>]` | The unit tests of `core`, `applib` (in two JVMs), `harness` and `app` (Robolectric, offline), then `node --test android/scripts/`; prints the counts. About 2.5 min. `--modules` names some of `core`, `applib-ui` (applib's package `sunshine.app.ui` and its packages), `applib-other` (applib's other packages), `harness`, `app` and `scripts` (`node --test`): CI runs `applib-ui` in `android-checks`, `core,applib-other,scripts` in `android-unit` and `harness,app` in `android-unit-harness`. |
| Cases | `node android/scripts/run.mjs cases [--case <name>] [--failed]` | The cases of `spec/cases/` on the JVM (QA-4); writes `android/reports/cases.json`. |
| Self-test | `node android/scripts/run.mjs selftest [--complete] [--feature <name>] [--strict] [--side loopback] [--seam loopback] [--touch view]` | The harness against its stub (`harness/src/main/assets/selftest/`): each scenario passes, or fails at its `@fails-at-<n>` step with its `# fails with:` sentence; then the checks after the suite. Writes `android/reports/selftest.json`. About 30 s. |
| Scenarios on the JVM | `node android/scripts/run.mjs scenarios [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed] [--shard n/m] [--forks n] [--strict] [--side loopback] [--seam loopback] [--touch view]` | Robolectric; writes `android/reports/jvm.json`, with `--shard n/m` `jvm-shard-<n>.json`, and for each failed scenario `android/reports/artifacts/<scenario>/` (the failure, a screenshot, the semantics tree, the request log, the app's log). One scenario, the command from start to end: about 10 s with Gradle's daemon running, 21 s without (DX-3: 30 s). The suite is one test class, and Gradle gives a whole class to one JVM, so `--forks` changes nothing; CI splits the suite with `--shard n/m`. `--failed` runs the scenarios that failed in the parts that the last run left. `--strict` (also for `selftest`) fails a step that reads a semantics node again after an action, an input, a frame, an event of S or an advance: the remote side's rule, held on the JVM (change emulator-driver, S2-D2). `--side loopback` (also for `selftest`) has the harness read the app's user interface, time, graph and files through the agent's calls, each written through a `Parcel`, in one process (change emulator-driver, step 3a). `--seam loopback` (with `--side loopback`, also for `selftest`) has the app's clock, HTTP, test hook and storage conditions reach the world through calls as well: S is one queue in the harness, and each of the app's timers and each event of a request is a call of the agent (step 3a.4). `--touch view` (also for `selftest`) reads the windows' Compose roots from the app's views and sends touches as `MotionEvent`s to them, as the agent does without Compose's test API (step 3a.5). |
| The JVM's parts | `node android/scripts/verify-jvm-report.mjs [--timing] [<part.json> …]` | Every JVM scenario (no `@emulator`, no case, no timing scenario) ran once and passed (design D6.2); the shared report check cannot judge the JVM's parts. |
| Timing on the JVM | `node android/scripts/run.mjs timing` | The timing scenarios for the local loop; their numbers are not the report's. Writes `android/reports/jvm-timing.json`. |
| Scenarios on the emulator | `node android/scripts/run.mjs emulator [--profile <p>] [--shard n/m] [--rule <ID>] [--name "<scenario>"] [--timing]` | The Android test report (QA-3); needs KVM. See [The emulator](#the-emulator) for every option. |
| Every CI check | `./scripts/verify-local.sh` | With `BASE_REF=origin/<base>` also what CI runs for a pull request (GEN-9). `--quick`: the quick check (DX-3). |

No unit test and no JVM scenario reaches a server (QA-6), and a check holds it: every test JVM
of every module starts with the network guard (`testguard/`, a Java agent that `build.gradle.kts`
builds and passes to each test task). The guard is the JVM's default proxy selector: before a
name is looked up or a proxy chosen, it refuses a connection to any host that is not loopback with
a `SecurityException` that names QA-6, the host and the address, and records the address in the
system property `sunshine.testguard.refused`. It covers every connection through `java.net`
(OkHttp, `HttpURLConnection`, `java.net.http`, a plain `Socket`), with or without a proxy in
`JAVA_TOOL_OPTIONS`; it does not see a raw NIO `SocketChannel`, which no code here opens. The
harness's servers listen on loopback and stay reachable. `NetworkGuardTest` in `core`, `harness`
and `app` and `OkHttpEngineTest` show a refusal; `AppStartTest` starts the delivered app offline
and fails on any request that the guard refused. Robolectric runs offline from the jar that
Gradle's cache holds, copied to `android/build/robolectric/`. The quick check
(`./scripts/verify-local.sh --quick`, about 1 min) runs the boundary check, ktlint and
`node --test android/scripts/` with the shared checks; a build of the APKs after a change to one
file takes 2 to 15 s with Gradle's daemon running.

## The emulator

On `main` the emulator's run is the Android test report (design D6.3, docs/test-report.md 6.5).
In a pull request the emulator runs the device scenarios and the timing scenarios, and the JVM run
gives the result of every other scenario (`openspec/STEPS.md` 4.8, change `test-tiers`; see
[CI and targeted runs](#ci-and-targeted-runs)). It needs
KVM (`/dev/kvm`) and the SDK's command-line tools; CI runs it for pull requests and `main` (jobs
`android-emulator`, `android-restarts`, `android-emulator-selftest`,
`android-emulator-selftest-complete`, `android-devices`, `android-timing` (with the cases), `report-android`). Without KVM,
`./scripts/verify-local.sh` says so in a `[NOTE]` and leaves it to CI.

```
android/scripts/emulator.sh <profile>          # installs the image, makes the AVD, starts it
                                               # headless, returns once it has booted, sets it up
android/scripts/emulator.sh stop
node android/scripts/emulator-run.mjs [--profile <p>] [--shard n/m] [--timing]
     [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed] [--part <name> [--append]]
     [--tier pull-request|main]                # pull-request: the shards hold the device scenarios
node android/scripts/emulator-run.mjs --restarts            # the restarts set (steps 60, 219)
node android/scripts/emulator-run.mjs --selftest --restarts # the self-tests of steps 60 and 219
node android/scripts/emulator-run.mjs --selftest [--complete] [--feature <f>] [--summary <file>]
node android/scripts/emulator-run.mjs --selftest --shard n/m      # part n of the self-test
node android/scripts/emulator-run.mjs --selftest-union --complete # the union of the parts
node android/scripts/emulator-run.mjs --cases [--case <name>]
node android/scripts/emulator-run.mjs --plan [--tier pull-request|main]
                                               # the shards, the profiles, the self-test's parts
node android/scripts/app-start.mjs [--apk <file>]  # the delivered app's own start, offline
```

Every command takes `--dry-run`, which prints what would run and each `adb` or SDK command
without a device. `run.mjs emulator` passes its options to `emulator-run.mjs`.

- **Profiles** (`scripts/emulator-images.json`): `default` (`android-37.0`, Google APIs, 800 × 1700
  px at 320 dpi, 4 GB), `android-10`, `android-12`, `android-13` and `no-play` (AOSP, without
  Google Play services). A scenario runs on the profile whose device tags are exactly its own
  (`@android-10`, `@no-play-services`, …), on `default` without one; a `@window-<w>x<h>` scenario
  gets that size by `wm size` at the profile's density. The file also holds the number of
  shards of `android-emulator` on `main` (13), the seconds of scenarios of one shard of a pull
  request (`shardS`, 480: 10 shards today), the real limit of a scenario (300 s) and of the cases (900 s),
  the seconds that size the self-test's parts (`selftest`: 7 s a scenario, at most 900 s of
  scenarios a part), and the images' and the emulator's revisions: null until the first CI run
  prints them as notices; a pinned revision that differs fails `emulator.sh`.
- **A run**: the scenarios are compiled (`features.mjs`; `--compiled` takes `build/` as it is),
  the device is checked against the profile (API level, Google Play services), the agent build
  and the driver are installed, and the compiled files, the self-test's files and the pinned tiles that the
  scenarios name are pushed to `/data/local/tmp/sunshine/`. Each scenario then runs in an
  instrumentation of its own after `pm clear` and the profile's resets (window, density, font
  scale, rotation, dark mode, the location switch, a wait of at most about 5 s until no task of
  the app is left, the log): `am instrument -e class
  sunshine.driver.DriverScenario -e sunshine.scenario64 <id in base64url> …
  sunshine.driver/sunshine.driver.DriverRunner`. The driver runs outside the app's process and
  starts, ends and restarts the app's process as the scenario says. It sends the scenario's entry as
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
- **The device's side** (`driver/`, `agent/`): the driver, a self-instrumenting test APK
  (`DriverRunner`; `DriverScenario` and `CasesOnDevice` are its instrumentation's tests), holds
  the world, the clock and the scenario, and drives the platform as the shell (`DriverDevice`).
  The agent build's part in the app's process (`agent/`) attaches to the driver before the app's
  graph exists and answers its calls. The emulator's devices (`driver/src/main/kotlin/sunshine/emulator/`)
  set the screen, the positions, the compass, the dialogs and the notices. The self-test's stub
  is shown in the app's own activity.
- **The delivered app's own start** (`scripts/app-start.mjs`, review finding A-R5, design D7):
  every scenario runs the app's agent build, so this check starts the release APK as a user
  does. It installs the delivered APK alone (the driver and the agent build are uninstalled
  first), turns the network off (airplane mode, Wi-Fi, mobile data) and waits until
  no network is the default one (QA-6), starts the app by its launcher intent without
  instrumentation, and checks within 30 s that its process lives and the map screen is shown
  (`uiautomator dump` holds the resource id `map-screen`), that the same process lives 5 s later,
  and that the log has no `FATAL EXCEPTION` of the app and no `ANR in com.sunshine.app`; the
  network is turned on again at the end. It needs a running emulator (`emulator.sh default`) and
  `app/build/outputs/apk/release/app-release.apk` (`run.mjs apks`), or `--apk`; `--limit-s`,
  `--hold-s` and `--network-s` change its bounds. It writes `reports/emulator/app-start.log`,
  `app-start.ui.xml` and `app-start.logcat.txt`. CI runs it at the end of `android-timing`, after the cases.
- **If an app cannot read `/data/local/tmp`** on an image, `--device-root` names another folder
  that the app can read; the run pushes there.

## CI and targeted runs

Every push runs the fast jobs: `android-checks` (boundaries, ktlint, the unit tests of applib's
UI), `android-unit` (the unit tests of `core`, applib's other packages and the scripts),
`android-unit-harness` (the unit tests of `harness` and `app`), `android-build`
(the APKs and their checks; it uploads `sunshine-android-<version>.apk`), `android-lint` and
`android-cases` (DX-4). `main` also runs the whole suites after every merge: the JVM's scenarios
in two shards (`android-jvm`, whose first shard also runs the self-test on the JVM) and the check
of their parts (`android-jvm-report`); the emulator's plan, its 13 shards, the restarts set in 2
parts, the self-test in 5 parts and their union, the timing job, the other profiles and the cases on the emulator, with
the delivered app's own start offline after them (`app-start.mjs`); then the merged test report
(`report-android`).

A pull request runs these jobs only when it touches Android: a file under `android/`, or a shared
input such as the spec, a scenario, `openspec/STEPS.md`, the shared tools or the workflow (the job
`plan`, `tools/checks/ci-plan.mjs`). Then it runs the tier `pull-request` (change `test-tiers`):

- The JVM runs every scenario it can, as on `main`.
- The emulator's shards run only the device scenarios of `openspec/STEPS.md` 4.8: a scenario
  that uses a device step, and the first scenario of every rule that has none. Today these are
  417 of the 991 scenarios of the shards, in 10 shards (`emulator-run.mjs --plan --tier
  pull-request`). The restarts set, the other profiles, the timing scenarios and the cases run
  as on `main`.
- `report-android` checks both runs together (`report-check.mjs --in-process`): the emulator's
  report must hold every device scenario, timing scenario and case scenario, the JVM's parts
  give the other results, and a scenario with two different results is a finding.
- The self-test on the emulator runs only when the pull request changes what it tests: the
  harness, the driver, the agent, the hook, the seam, the scripts, a build file, or a shared
  input. The self-test on the JVM runs every time.

Which scenarios are device scenarios says `node tools/spec/list.mjs --platform android` (`device`);
`features.mjs` copies it into `build/scenarios.json`. Shards and parts are balanced by `harness/weights.json`;
after CI's durations change, download the `android-emulator-*` artifacts of a few runs and write
the weights again with `node android/scripts/weights.mjs <run folder>…`. A full run, as `main`
runs it, takes about 32 min with the driver, against about 25 min before it (the Android report,
section 9; change `emulator-driver`, design-stages-4-5.md 5o.8).

The first run of the tier `pull-request` (run 51497329010, 2026-12-24, together with the
website's jobs and the emulator's self-test, because that pull request changed shared inputs):
the Android test report was checked 21.6 min after the run's start and the run ended after
22.5 min, with 291 runner minutes for the website and Android together. The 10 shards took 10.1
to 11.9 min each and ended after 15.6 min. The restarts set, the other profiles and the timing
job started only after 10 to 13 min, behind the self-test's parts in the queue of 20 runners,
and ended after 21.2 min. A pull request that changes only the app runs no self-test on the
emulator and no website job, so these three jobs start with the shards; its report is expected
after about 16 min. That figure is an estimate until such a pull request has run.

**A targeted run on CI (DX-2)** runs one rule, one scenario by its exact name, one capability or
one case, or the scenarios or cases that failed in an earlier run, on one emulator profile:

```
gh workflow run ci.yml --ref <branch> -f platform=android -f select=rule -f value=POS-2
gh workflow run ci.yml --ref <branch> -f platform=android -f select=name \
   -f value="The headline shows the two sun periods of Interlaken on 21 December"
gh workflow run ci.yml --ref <branch> -f platform=android -f select=capability -f value=my-location -f profile=android-13
gh workflow run ci.yml --ref <branch> -f platform=android -f select=failed-scenarios -f value=<run id>
gh workflow run ci.yml --ref <branch> -f platform=android -f select=case -f value=ref-60
```

or Actions > CI > Run workflow with the same inputs. `select` is one of `rule`, `name`,
`capability`, `case`, `failed-scenarios` and `failed-cases`; for the last two, `value` is the
number of the run whose report parts name the failures. `profile` is one of
`scripts/emulator-images.json`'s profiles (`default` unless given). Only the job `android-targeted`
runs (and `web-targeted`); it uploads `android-report-part-targeted` and, for failures,
`android-targeted-artifacts` (DX-5). A case runs on the JVM there.

## The manual checks (QA-7)

`docs/manual-checks.md` lists every manual check; 30 of them name Android. The product owner
runs them with the APK that CI built, the budgets of section 4 on the reference phone of BUDGET-1
(a mid-range Android phone with 8 cores, released in the last 3 years), each time budget as the
median of 3 runs (BUDGET-2).

**Getting ready.**

- The APK: `gh run download <run id> -n sunshine-android-0.1.0.apk` (or the run's page, Artifacts),
  then `adb uninstall com.sunshine.app` (each CI run signs with its own debug key) and
  `adb install sunshine-android-0.1.0.apk`.
- The debug box: `Settings`, section `Debug`, the switches `Timings`, `Tiles`, `Day state` and
  `Agreement check` (CFG-4). `Timings` gives `Horizon` (with its part spent on tiles),
  `Sun periods`, `Overlay` and `Whole day`, each from the camera at rest.
- Tiles in storage and not in memory: show the place online at map zoom 12 until the debug box
  gives the duration the check needs, then remove Sunshine from the recent apps; the next start
  reads them from storage.
- Frames: a Perfetto system trace (Developer options > System Tracing, with the categories
  Graphics, Input, View System and Window Manager; open the file at `ui.perfetto.dev`): the app's
  frames are the slices of `com.sunshine.app`'s `Actual Timeline` and of its `RenderThread`, a tap
  is the main thread's `deliverInputEvent`. Or `adb shell dumpsys gfxinfo com.sunshine.app reset`
  before and `adb shell dumpsys gfxinfo com.sunshine.app framestats` after, whose rows give each
  frame's `IntendedVsync` in ns.
- Times from a tap to what it shows: Developer options > Show taps, and a screen recording at 60
  frames a second, read frame by frame (16.7 ms a frame); or the trace above.
- The app writes no timing records of its own (decision 36 of `docs/implementation-overview.md`):
  a duration inside the app that the debug box does not give is bounded from above by the time
  from the input to the frame that shows its result, and some cannot be read at all, as the table
  says.

| Manual check | What to do on Android | What to read |
| --- | --- | --- |
| LOOK-2: native controls and dialogs keep the platform's fonts and icons | Install afresh; tap the date chip, the time chip and the location button. | The permission dialog is the system's own. The date and clock pickers are Material 3's (decision 8) in the device's own font, not the app's Atkinson Hyperlegible. |
| LOOK-4: each motion ends within 300 ms and nothing moves by itself | With Remove animations off: expand the details, tap the map, double-tap it, open and leave `Settings`. | In a screen recording each motion ends within 18 frames; nothing else moves but the location button's pulse while it waits. |
| BUDGET-1: the reference phone | Look up the phone's model, cores (`adb shell nproc`) and release date. | 8 cores, mid-range, released within 3 years. |
| BUDGET-2: the debug timings and the timing records | `Timings` on, `Normal`, Lauterbrunnen at zoom 12, `Sun & shade`, wait for `100 %`. | The debug box's four durations. The other device budgets come from the trace and the recording (rows below); those marked "cannot be read" are a finding to report. |
| BUDGET-3: panning keeps frames within 100 ms while a whole day computes | Trace running; Lauterbrunnen, zoom 12, `Normal`, `Sun & shade`; pan for 10 s over new areas while the day computes. | No two consecutive frames more than 100 ms apart; note the frame rate against the display's. |
| BUDGET-3: dragging and flinging the time tape keeps frames within 100 ms | Trace running; as above, then drag the tape back and forth for 10 s and fling it three times. | As above. |
| BUDGET-3: the location button answers a tap within one frame | Trace running, location allowed; tap the idle button, and the ready button with the map moved away, three times each. | From `deliverInputEvent` to the end of the frame that shows the button's new state, and to the first frame of the map's move: medians at most 16 ms. |
| BUDGET-3: a page opens and closes within 100 ms | Trace or recording; open and leave `Settings`, `Search`, `Custom resolution` and `Offline maps`, three times each. | Tap to the page shown and back to the page below shown: note the medians; SHOULD be at most 100 ms. |
| BUDGET-4: the sun position, events and day length within 5 ms | — | Cannot be read on a phone: the debug box does not give it and a frame is 16.7 ms. CI's timing job checks it on the emulator (`performance` scenarios). |
| BUDGET-4: the horizon within 300 ms with its tiles in memory | `Timings` on, `Normal`, 2025-12-21, Lauterbrunnen at zoom 12 until the horizon shows; move the crosshair a few points and let it rest, three times; then Interlaken, then 2025-06-21. | `Horizon` in the debug box: medians at most 300 ms. |
| BUDGET-4: the horizon within 2 s with its tiles in storage | Tiles in storage (above); start the app at Lauterbrunnen three times, removing it from the recent apps in between; then Interlaken. | `Horizon`: medians at most 2 s. |
| BUDGET-4: the sun periods of a day within 50 ms | `Timings` on, Lauterbrunnen with its horizon; select 2025-12-21, 2025-06-21 and a third date; then Interlaken. | `Sun periods`: medians at most 50 ms. |
| BUDGET-4: the overlay of one time within 250 ms at `Fast`, 500 ms at `Normal`, 1 s at `Detailed` (3 checks) | `Timings` on, the resolution of the check, `Sun & shade` at a time of daylight, Lauterbrunnen at zoom 12 until 2025-12-21's day is done; select three dates not computed yet, 2025-06-21 among them; again at zoom 11 and at Interlaken. | `Overlay`: medians within the budget, scaled by the phone's map view (its area in dp²) against 340 000 pt² where it is within ±15 %. |
| BUDGET-4: the overlay of one time within 3 s with its tiles in storage | Tiles in storage; start at Lauterbrunnen at a time of daylight, select `Sun & shade`, three times, removing the app from the recent apps in between; then Interlaken. | `Overlay`: medians at most 3 s, scaled as above. |
| BUDGET-4: the overlay of one time at night within 20 ms | `Timings` on, `Normal`, the time 02:00, `Sun & shade` at Lauterbrunnen at zoom 12; three dates not computed yet; again at zoom 11. | `Overlay`: medians at most 20 ms, scaled. |
| BUDGET-4: an overlay step already computed shows within 100 ms | Recording with Show taps; days of 2025-12-21 and 2025-06-21 computed; drag the tape to another step, select the other date, `Off` and back to `Sun & shade`, leave the app and return, three times each. | From the input to the frame that shows the overlay: medians at most 100 ms (an upper bound of the budget's time). |
| BUDGET-4: a tape step shows its colour within 100 ms of its state | — | Cannot be read on a phone: when a step's state is known is inside the app. On the JVM and the emulator a step's colour follows its state in the same frame (`time-and-sun-information` scenarios). |
| BUDGET-4: each of the 4 most recently used days shows again within 100 ms | Recording; four days computed one after another, 2025-12-21 among them; select each again, three times. | From the tap on `OK` to the frame with the day's overlay: medians at most 100 ms. |
| BUDGET-4: the whole day within 110 s with its tiles in storage | Tiles in storage; start at the view on 2025-12-21, `Sun & shade`, wait for `100 %`, three times; then 2025-06-21 and Interlaken. | `Whole day`: note the medians; SHOULD be at most 110 s, scaled. |
| BUDGET-4: the day after a pan of half a screen within 80 % of a fresh day | `Timings` on, the day done at Lauterbrunnen; pan half a screen and wait for `100 %`; then start the app afresh at the panned view and compute its day; three times. | `Whole day`: the median after the pan at most 80 % of the fresh day's. |
| BUDGET-4: saved places match a changed text within 50 ms | Needs 20 000 saved places. | Cannot be run as written: the delivered build has no way to fill them (it imports nothing and is not debuggable). The matching of 20 000 places is measured by a unit test (`android/core/src/test/kotlin/sunshine/core/SearchTest.kt`). |
| BUDGET-4: an answer of 10 results is parsed, saved and listed within 50 ms | Trace running; search three times for a new text whose answer has 10 results. | From the end of the answer's read on an `OkHttp` thread to the frame that lists the results: an upper bound; medians at most 50 ms. |
| BUDGET-6: never stopped for lack of memory, and keeps its recall | `Normal`, zoom 12; compute the whole day at Lauterbrunnen and Interlaken on 2025-12-21 and 2025-06-21, one after another; then select each of the 4 days again. | `adb logcat` shows no end of `com.sunshine.app`'s process; each day shows again within 100 ms (as above). |
| ANDROID-3: the controls follow Material Design | A region downloading; go through the map screen, every page, every dialog, both pickers and a location notice. | Each control looks and behaves as its Material 3 component. |
| PRIN-6: native controls follow the platform's conventions | Install afresh; tap the date chip, the time chip, the location button. | The pickers and the permission dialog look and work as in other Android apps. |
| CFG-4: the debug switches exist in the delivered build | With CI's APK: `Settings` > `Debug` > `Timings` on. | The four switches are there and the map screen shows the debug box. |
| OVL-7: the map and the selected time stay fast while the day is computed | Trace running; `Timings` on, `Normal`, Lauterbrunnen at zoom 12 on 2025-12-21; `Sun & shade`, and while the progress is below `100 %` pan half a screen and change the time three times. | No two frames more than 100 ms apart; `Overlay`'s median at most 500 ms. |
| INFO-5: a fling of the time tape slows down like the platform's lists | Fling the tape left and right, slowly and fast; then fling the list of `Settings` the same ways. | The tape glides and slows as the list does and rests with a step under the needle. |

**Checks that CI cannot make** (the Android report, sections 6 and 8): run them on a phone too.

| What | What to do | What it should show |
| --- | --- | --- |
| A withdrawn access found on return (POS-2, step 26) | Allow precise location, let the dot show, send Sunshine to the background, withdraw the location permission in the system settings, return to Sunshine. | The dot is gone, no notice is shown. |
| A withdrawn access found at a tap (POS-2, step 26) | With the dot shown, put Sunshine and the system settings in split screen, set Sunshine's location permission to `Ask every time` (Android ends and restarts the app), then tap the location button. | No dot and no notice; the platform's permission dialog asks again. |
| A heading shows no direction (POS-4, step 203) | With the dot shown, turn the phone around. | The dot shows no arrow, cone or compass. |
| A download after a restart (ANDROID-3, REG-5) | Start a region's download, restart the phone, wait online without opening Sunshine. | The download goes on and completes; `Offline maps` shows it complete. |

## What is where

| Path | What |
| --- | --- |
| `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties` | The modules, the repositories (Google, a mirror of Maven Central, Maven Central), locking, ktlint, Robolectric's offline jar, the settings of every test JVM. |
| `gradle/libs.versions.toml`, `gradle/wrapper/`, `gradlew`, `*.lockfile`, `*/gradle.lockfile` | Every version and every locked dependency; the Gradle wrapper with its checksum. |
| `.editorconfig` | ktlint's rules (the Android Studio code style). |
| `core/` | `sunshine.core`: the calculations, pure Kotlin, no Android, no clock, no I/O (design D3). |
| `applib/src/main/kotlin/sunshine/app/platform/` | The seam (design D5.1): `Platform` and one file per part, each with its interface and its real implementation. The only code that touches time, threads, the network, storage, positions, background work and other apps. |
| `applib/src/main/kotlin/sunshine/app/testhook/` | `TestHook` (what the app reports to a harness), `TestIds` (the test ids of STEPS 10.2), `SunshineSemantics` (the readable states of STEPS 10.3). |
| `applib/src/main/kotlin/sunshine/app/` | `SunshineApplication` (builds the platform, then `AppGraph`), `AppGraph` (the app's services), and the layers `data/`, `engine/`, `state/`, `ui/`, `work/` (design D3). |
| `applib/src/main/assets/licences.json` | The libraries of the APK and their licences, from Licensee's report. |
| `applib/src/main/res/font/`, `applib/src/main/assets/notices/` | The bundled faces of LOOK-2 (Atkinson Hyperlegible Next, with the marks `′` and `″` of Noto Sans, and Mono) and the notices of the faces and of Material Symbols Rounded, with their sources and checksums (`fonts-and-icons.json`). |
| `app/` | The delivered app: its manifest (identity, permissions, WorkManager's service, backup rules), resources and build file, with the `agent` build type that the emulator's scenarios run (the delivered app with `agent/`). Its unit test source set holds the JVM's suites (`src/test`). |
| `testguard/` | The network guard of every test JVM (QA-6): a Java agent, built by `build.gradle.kts`, that refuses a connection to any host that is not loopback. Test code: the APK holds none of it. |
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
| `agent/` | The agent (change emulator-driver): the code that the app's `agent` build type adds to the delivered app. `AgentApplication` attaches to the driver before the app's graph exists and serves the driver's calls on the user interface, T, the graph and the files from the app's own process (`AgentDevice`, `TestClock`); `StoreProvider` serves the app's files from the process `:store` while the main process does not run; `AgentComponentFactory` makes the app's activity the self-test's stub while a stage is set. Test code: the release APK holds none of it. |
| `driver/` | The driver (change emulator-driver): a self-instrumenting test APK that runs a scenario from outside the app's process: the world, S and the steps, the platform as the shell drives it (`DriverDevice`), the app through its agent (`DriverScenario`, `WorldProvider`), the app's files while it does not run (`DriverStore`). |
| `driver/src/main/kotlin/sunshine/emulator/` | The driver's emulator devices that need no code of the app: the instrumentation's arguments and statuses (`OnDevice.kt`), the cases (`CasesOnDevice.kt`), and in `device/` the shell, the window, the positions, the compass, the dialogs, the notices and the installed app ([The emulator](#the-emulator)). |
| `app/src/test/kotlin/sunshine/jvm/` | The JVM's suites (`suites/`: `SelfTest`, `Scenarios`, `Timing`, one test per scenario) and its device (`device/`). |
| `scripts/` | Node, no dependencies: `run.mjs` (every command), `check-boundaries.mjs` (design D5.6), `apk.mjs` (the APK's checks), `features.mjs` (the scenarios compiled into `build/scenarios.json` and `build/selftest.json` before every suite), `shards.mjs` (the shards), `weights.mjs` (the shards' weights from measured runs), `verify-jvm-report.mjs` (the JVM's parts), `emulator.sh`, `emulator-run.mjs` and `emulator-images.json` (the emulator), `app-start.mjs` (the delivered app's start on it), `emulator-probe.sh` and `emulator-probe-lifecycle.sh`, `-network.sh` and `-stage4.sh` (diagnostics of what the platform does on a running emulator, run by hand; their findings are in the archived changes `emulator-probe` and `emulator-driver`, `openspec/changes/archive/`), their tests under `scripts/test/` (`node --test android/scripts/`; the emulator's against a fake `adb` and SDK, `test/fixtures/`). |
| `build/`, `*/build/`, `reports/` | What builds and test runs write; not in Git. |
