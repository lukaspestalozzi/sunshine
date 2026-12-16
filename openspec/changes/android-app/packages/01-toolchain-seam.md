# Package 01: toolchain and seam

Wave 1, alone. Read `00-common.md` first; design D1 (all, with the spikes), D2, D3, D5 (all),
D7; `tools/checks/README.md` (the trust-critical list); `.github/workflows/ci.yml` and
`scripts/verify-local.sh` as they are. The spikes' code is in `/home/user/spikes/s2/` if that
folder exists on your machine: it is a throw-away proof, not a source; write the project anew.

## Goal

The Gradle project `android/` exists with its four modules and every version pinned, builds the
debug-signed release APK, and holds the seam: `Platform` with its real parts as far as they need
no feature, the simulated clock, the hook and the semantics properties, the boundary check, and
the one script that runs everything.

## Files you own

- `android/settings.gradle.kts`, `android/build.gradle.kts`, `android/gradle.properties`,
  `android/gradle/libs.versions.toml`, `android/gradle/wrapper/**`, `android/gradlew`,
  `android/gradlew.bat`, every `gradle.lockfile`, `android/.editorconfig`, `android/.gitignore`,
  `android/README.md`
- `android/core/build.gradle.kts`, `android/core/src/main/kotlin/sunshine/core/Types.kt` (the
  types of D4.1 only), one unit test
- `android/applib/build.gradle.kts`, `applib/src/main/AndroidManifest.xml`,
  `applib/…/sunshine/app/platform/**` (every interface of D5.1; `RealPlatform`, `RealClock`,
  `RealTasks` with `Busy`, `RealAmbient`, `AndroidStorage`, `AndroidDeviceState`,
  `PlatformDecoder`; `OkHttpEngine`, `AndroidConnectivity`, `AndroidLocation`, `WorkManagerWork`
  as classes whose bodies packages 17, 28 and 30 fill), `applib/…/testhook/**`,
  `SunshineApplication.kt` (`createPlatform()` open), a first `AppGraph.kt` holding the platform
  only, a `MainActivity` that draws the Fog colour
- `android/app/build.gradle.kts`, `app/src/main/AndroidManifest.xml` (identity, permissions,
  WorkManager's service type and removed initialiser, backup rules), `app/src/main/res/**`
  (placeholder adaptive icon, the two backup rule files, a theme for the start window)
- `android/harness/build.gradle.kts`, `harness/…/app/SimulatedClock.kt`,
  `HarnessApplication.kt`, `HarnessPlatform.kt` (the simulated parts as far as D5 fixes them;
  the world's servers come with 02), their unit tests
- `android/scripts/run.mjs`, `check-boundaries.mjs`, their tests and fixtures
  (`android/scripts/test/**`)
- shared: `.github/workflows/ci.yml` (jobs `android-checks`, `android-build`),
  `scripts/verify-local.sh` (Android's setup, style, unit, build; the quick steps),
  `docs/trust-critical-files.md` (Android's rows instead of "added by the platform's
  generation"), `CLAUDE.md` (the table's rows for `android/`, the checks), `.gitignore`

## What to build

1. The project of D2 with the versions of D1, exactly. `compileSdk { version = release(37) {
   minorApiLevel = 2 } }`, `minSdk` 29, `targetSdk` 37, `applicationId` `com.sunshine.app`,
   `versionName` 0.1.0, one delivered build type (`release`, debug-signed, not minified,
   `testBuildType = "release"`). Repositories as D1 (the mirror before Maven Central). Lock
   every configuration and commit the lock files (`--write-locks`); resolve also the
   configurations that only later packages use (Robolectric's `android-all-instrumented` through
   its own configuration and `Copy` task, `work-testing`, UI Automator, mockwebserver3, tomlj,
   ktlint, Licensee), so that no later package changes a pin.
2. The permissions of ANDROID-2 and nothing else: check the merged manifest of the release APK
   in a unit test of `android/scripts/` (`aapt2 dump permissions` or the merged manifest file)
   against the list of the scenario of ANDROID-2, the app's own AndroidX permission apart.
3. The suites' wiring in `android/app/build.gradle.kts` (D2): the property `sunshine.suite`
   chooses the entry class `sunshine.jvm.suites.<Suite>` (`Cases`, `SelfTest`, `Scenarios`,
   `Timing`), passes the selection, `sunshine.root` and Robolectric's offline properties as
   system properties, sets the forks and heap, and never caches a suite's result; without the
   property the unit tests run and the suites are left out. Packages 02 and 03 only add the
   classes. `run.mjs` with every command of D2's table; a suite that does not exist yet prints
   "suite … comes with package nn" and exits 1. `setup` checks JDK 21 and the SDK and installs
   `platforms;android-37.2` only when it is missing. It adds `--offline` when a marker says the
   cache is complete, and never runs two Gradle builds at once in one worktree.
4. ktlint 1.8.0 as a `JavaExec` task (`ktlintCheck`, `ktlintFormat`) with
   `android/.editorconfig`; Licensee 1.14.1 with the allowed licences (Apache-2.0, MIT,
   BSD-2-Clause, BSD-3-Clause, EPL only for tests) and a task that writes
   `applib/src/main/assets/licences.json` from its report for package 22.
5. The seam of D5.1, each part with its real implementation where that needs no feature, and
   unit tests: `RealClock` (zone kept until `refreshZone`), `RealTasks` (compute pool of `cores
   − 1`, at least 1; io pool; `Busy` counts and labels; results on the main thread; an exception
   of a task reaches `done` and is never swallowed), `AndroidStorage.writeWhole` (temporary
   file, sync, rename; a failure leaves the old file), `PlatformDecoder` (`inPremultiplied =
   false`, `inScaled = false`, `ARGB_8888`).
6. `SimulatedClock` as D5.3 (order by due instant, then by scheduling; nothing fires by itself;
   the 100 000 limit), with unit tests of every sentence of D5.3's first bullet.
   `HarnessApplication` overrides `createPlatform()`; `rebuildGraph()` drops and rebuilds the
   graph.
7. `TestHook`, `TestIds` (every Android test id of STEPS 10.2 as a constant, with a unit test
   that compares the list with `node tools/spec/vocabulary.mjs --json`) and `SunshineSemantics`
   (one semantics property per readable state of 10.3).
8. `check-boundaries.mjs` with every rule of D5.6 and one failing fixture per rule.
9. The CI jobs `android-checks` and `android-build` (D7), actions pinned by the commit that `git
   ls-remote <repo> 'refs/tags/<tag>^{}'` gives; the APK uploaded as
   `sunshine-android-0.1.0.apk`. `scripts/verify-local.sh`: the steps of D7 that exist now.
   `android/README.md`: install, build, run, test (DX-1), what is where.

## Rules

ANDROID-1, ANDROID-2, PRIVACY-3 (the backup rules), GEN-8, GEN-9, QA-6, QA-8, DX-1, DX-3, DX-6;
STEPS 4.6, 5.1 to 5.4, 10.

## Checks (beside the common ones)

- `node android/scripts/run.mjs setup`, `style`, `unit`, `build` pass on a fresh clone; give the
  seconds of each, cold and warm.
- The APK installs nowhere here; show instead `aapt2 dump badging` of it: package, version
  0.1.0, `sdkVersion` 29, `targetSdkVersion` 37, and the permission list.
- `node tools/checks/trust.mjs --check` passes; `./scripts/verify-local.sh` passes as a whole
  (background).
- A build with an empty Gradle cache is not required (Maven Central's limit); say whether one
  was made.

## Out of scope

The world, the runner and the steps (02). Every service of D4 (04). The bodies of the HTTP
engine (17), location (28) and background work (30).
