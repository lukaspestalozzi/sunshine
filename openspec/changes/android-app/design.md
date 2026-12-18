# Design: the Android app of Sunshine

Written by the architect of the Android run (helper a00) on 2026-12-15, from `spec/SPEC.md`
draft 0.12, `openspec/STEPS.md` 1.3, the shared tools and the documents of the website's run.
No code of `web/` and no earlier implementation was read (GEN-7). Every package of
`tasks.md` works from this file, its brief in `packages/` and the spec.

## Context

- The inputs are approved and fixed: 24 capabilities in `openspec/specs/`, of which 22 hold
  Android scenarios (1230: 1015 behaviour, 185 case scenarios, 30 manual checks); 96 cases in
  `spec/cases/`; 232 steps of `openspec/STEPS.md` name Android, 11 of them Android alone.
- GEN-19 and STEPS 4.8 fix how Android is tested: the scenarios run on the JVM locally, "for
  example with Robolectric", and on an emulator in CI. **The emulator run in CI is the run
  that counts**: it runs every `@android` scenario, and its results are the platform's test
  report. The JVM run leaves out the 30 scenarios tagged `@emulator` and is the fast local loop.
- The machine of the run: 4 cores, 15 GB, JDK 21, no KVM and so no emulator. Everything that
  only an emulator shows is seen in CI alone. The website's run met the same shape with Firefox
  and WebKit and found its one engine defect only at the end (web report, R1); this design
  therefore puts the first emulator run into wave 3, before any feature (risk R1).
- The website's run left lessons that this design takes over (web report, sections 6, 7, 10):
  pixel checks read the screen, not a layer (R3); tile counts come from the harness's own
  request log (R4); a check that "passes when nothing was drawn" is refused where the step
  allows; failures go to closers by cause, and a closer that changes a shared module runs every
  capability that uses it (suggestion 7); the full local suite must stay near 10 min (suggestion
  1); long runs write their results to files and the progress record names them (suggestion 6).
- The decisions that the website's generation recorded in `docs/implementation-overview.md`
  bind this run where the spec does not say otherwise (GEN-3). D8 lists how each is followed.

## Goals / Non-Goals

**Goals**

- One app code base that runs unchanged in three places: on a phone, in the JVM scenario run
  (Robolectric) and in the emulator scenario run, with every effect that a test must control
  behind one seam (D5).
- One harness for both runs: the runner, the simulated world and the step definitions are the
  same code on the JVM and on the emulator; only the part that stands for the device differs
  (D6.2, D6.3).
- Calculations that give the cases' values within their tolerances, on the JVM and on a device,
  with tiles decoded bit for bit as `spec/testdata/` holds them (D1 spike S3, D6.1).
- Feedback within DX-3: the quick check under 1 min, one scenario locally under 30 s (measured:
  9 s warm, 20 s cold), the whole JVM suite near 10 min on 4 cores, the pull request's CI under
  20 min of wall clock.

**Non-Goals**

- No map library, no Google Play services, no dependency injection framework, no database
  library, no code generation beside the Compose compiler (D1).
- No scenario, requirement, case or existing line of `openspec/STEPS.md` changes.
- No R8 shrinking or obfuscation in this generation (D1).
- No release signing, store listing or final icon (ANDROID-1).

## Decisions

### D1 Stack

Every version below was resolved and built together in the spikes on 2026-12-15 (below). Each
is the newest stable release of its line on that day; no alpha, beta or release candidate.

| What | Choice | Version | Licence | Why, and what else was weighed |
| --- | --- | --- | --- | --- |
| Language | Kotlin | 2.5.0 (Compose compiler plugin and `kotlin("jvm")`); AGP's built-in Kotlin compiles the Android modules | Apache-2.0 | The platform's language. Java alone: no Compose. |
| Build | Gradle wrapper | 9.9.4 | Apache-2.0 | AGP 9 needs Gradle 9; the machine's Gradle 8.14.3 only writes the wrapper. |
| Android plugin | AGP | 9.5.3 | Apache-2.0 | Newest stable; 9.6.0 is a release candidate. |
| JDK | 21 (class files for 17) | – | – | On the machine and on CI (`actions/setup-java`, Temurin 21). |
| SDK | `compileSdk` 37.2, `targetSdk` 37, `minSdk` 29 | – | – | ANDROID-1 fixes 29. Compose BOM 2026.12.00 refuses to compile against less than 37.1 (spike S1). Target 37 is the newest Android, whose behaviour the default emulator image (37.0) shows. Rejected: an older Compose line compiled against 36, which would pin the app to superseded libraries. |
| UI toolkit | Jetpack Compose with Material 3 | BOM 2026.12.00 (`ui` 1.13.1, `material3` 1.5.0), `activity-compose` 1.13.0 | Apache-2.0 | STEPS 10.1 names "the element's test tag", which is Compose's; one semantics tree gives test ids, accessible names, roles, actions and the readable states of 10.3 (as custom semantics properties) to the same reader on the JVM and on the emulator; Compose's test clock is the "UI toolkit's clock" of STEPS 4.6 item 15. Views were rejected: two mechanisms for ids and states, Espresso idling instead of one clock, and Robolectric draws Views less faithfully than Compose's own canvas path. |
| Map | Our own renderer on a Compose `Canvas` (D4.11) | – | – | The tiles are plain 256 px rasters, the map is always north-up and flat, and the scenarios need every frame's camera, tiles and pixels (STEPS 4.6 item 9), every request through the app's own limits (NETW-4, NETW-8, NETW-9) and every timer on S. Rejected: MapLibre Native (a native GL surface that Robolectric cannot draw, its own HTTP, cache, retries and timers, which `spec/notes.md` lists as pitfalls); osmdroid (View-based, its own tile pipeline and cache); Google Maps (ANDROID-1: no Play services; SRC-1). |
| Calculations | Our own Kotlin in `android/core/` (D4.1 to D4.4) | – | – | The spec fixes the algorithms' results and the cases prove them. No astronomy library: SKY-1's tolerance against NOAA and SKY-3's ±2 min need the events found analytically or by fine root finding, which a port of NOAA's formulas with our own search gives (`spec/notes.md`: a library searched a year ahead). |
| WebP decoding | The platform's `BitmapFactory` behind `TileDecoder` | – | – | Spike S3: bit-exact on all 1057 pinned tiles on the JVM, 4.9 ms a tile. Rejected: a decoder of our own in Kotlin (about 500 lines of trust-critical code, slower on a phone, for no gain once the platform's is shown exact); libwebp through the NDK (a native build for nothing). |
| HTTP | OkHttp behind `HttpEngine` | 5.5.1 | Apache-2.0 | HTTP/2 to the tile servers, cancellation, events for "connected" and "first byte" that NETW-6's own timers need; its own cache is off and its timeouts are backstops. Rejected: `HttpURLConnection` (no events, weak cancellation). |
| Background work | AndroidX WorkManager behind `BackgroundWork` | 2.12.0 | Apache-2.0 | ANDROID-3 describes exactly what it gives: work that the platform resumes after the network returns, storage recovers, the process ends or the device restarts, run as a data-sync foreground job. Its manifest adds exactly the permissions that the scenario of ANDROID-2 lists (`WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE`, `ACCESS_NETWORK_STATE`). Rejected: `JobScheduler` directly (the same, by hand, with its own boot receiver); a plain foreground service (not resumed by the platform). |
| Storage | `SharedPreferences` (settings), the platform's SQLite (`android.database.sqlite`) and plain files (D4.6, D4.7) | – | – | No library. Rejected: DataStore (asynchronous: STATE-4 wants the settings before the first frame); Room (an annotation processor and a version to pin, for six tables). |
| Positions | The platform's `LocationManager` (ANDROID-3) | – | – | Not Google Play services. |
| JSON | `org.json` of the platform | – | – | Photon's answers and the stored records. Rejected: kotlinx.serialization (a compiler plugin). |
| Concurrency | Our own `Tasks` over two thread pools (D5.1); coroutines only where Compose's API needs them, inside `ui/` | (coroutines 1.9.0 arrive with Compose) | Apache-2.0 | "Idle" (STEPS 5.2) must be decided exactly: every piece of the app's own work is counted where it is started. `delay`, `withTimeout` and `Dispatchers` are refused by the boundary check outside `platform/`. |
| JVM scenario run | Robolectric, native graphics, SDK 37, offline mode | 4.18.1 (`android-all-instrumented` 17-robolectric-16653203-i7) | MIT (tests only) | GEN-19 names it. Spikes S2, S4: Compose renders, pixels are read exactly, dialogs are operated, WorkManager runs. |
| Tests | JUnit 4, Compose UI test, AndroidX Test (`core` 1.7.0, `ext:junit` 1.3.0, `runner` 1.7.0), UI Automator 2.4.1 (emulator), `work-testing` 2.12.0, OkHttp `mockwebserver3` 5.5.1 (unit tests of the HTTP engine), tomlj 2.2.0 (reads `case.toml`) | as named | Apache-2.0, EPL-1.0 (JUnit) | Tests only; none is in the APK. |
| Lint and format | ktlint's command line, run by a Gradle `JavaExec` task | 1.8.0 | MIT (tool) | Spike S5. One tool for format and style, 9 s. Rejected: the ktlint Gradle plugin (its 15.0.1 did not resolve from the plugin portal here); detekt (a second rule set to argue with); Android Lint runs in CI's check job only (`:app:lintRelease`), not in the quick check. |
| Licences | Licensee, and a Gradle task that writes the notices from its report | 1.14.1 | Apache-2.0 (tool) | Spike S5: 115 artifacts in the APK, all Apache-2.0. The build fails on a licence that is not allowed. |

**Pinning (GEN-9, QA-8).** `android/gradle/libs.versions.toml` holds every version, exact, no
ranges. `gradle/wrapper/gradle-wrapper.properties` holds the distribution and its
`distributionSha256Sum`. Every module locks all configurations (`dependencyLocking {
lockAllConfigurations() }`); the lock files (`*/gradle.lockfile`, `settings-gradle.lockfile`)
are committed and pin the transitive versions, as `pnpm-lock.yaml` does for the website.
`tools/checks/trust.mjs` knows all these file names as pin files. Rejected: Gradle's
`verification-metadata.xml` with checksums of every artifact: it must list the artifacts of
every configuration and host platform, also those that only CI resolves (lint, the emulator
run), which this machine cannot produce. Reported as a weaker pin than `pnpm-lock.yaml`'s
integrity hashes.

**Repositories.** `google()`, then Google's mirror of Maven Central
(`https://maven-central.storage-download.googleapis.com/maven2/`), then `mavenCentral()`. Maven
Central answered `429` with `Retry-After: 82780` to this machine's address for Robolectric's
large files (spike S1); the mirror serves the same files. Robolectric runs in offline mode: a
Gradle configuration resolves `android-all-instrumented`, a `Copy` task puts it into
`app/build/robolectric`, and the tests get `robolectric.offline=true` and
`robolectric.dependency.dir`. So Gradle's cache, which CI keeps, holds the 249 MB file, and no
test downloads anything (QA-6).

**The delivered build (ANDROID-1, DX-6).** One build type is built, tested and delivered:
`release`, signed with the debug key (`signingConfig = signingConfigs.getByName("debug")`), not
debuggable, `isMinifyEnabled = false`, `testBuildType = "release"`. So the unit tests, the JVM
scenario run and the emulator run all test the delivered code. R8 is off: the harness reads the
app's classes by name from a separate test APK, which shrinking and renaming would break, and
a release-only failure could not be seen on this machine. The APK is 27.8 MB in the spike.
`versionName = "0.1.0"`, `versionCode = 100` (D8 1).

#### Spikes (2026-12-15, outside the repository, `/home/user/spikes/`)

| # | Question | Result |
| --- | --- | --- |
| S1 | Do the newest stable versions build together? | Yes: Gradle 9.9.4, AGP 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, Robolectric 4.18.1, WorkManager 2.12.0, OkHttp 5.5.1, in the four modules of D2, with lock files. Three findings: Compose BOM 2026.12.00 needs `compileSdk` 37.1 or newer (platform `android-37.2` was installed with `sdkmanager --proxy=http --proxy_host=127.0.0.1 --proxy_port=39433 "platforms;android-37.2"`; `compileSdk { version = release(37) { minorApiLevel = 2 } }`); Maven Central's limit (above); the first build downloads about 3 GB into `~/.gradle`. |
| S2 | Does Robolectric draw Compose, and can a JVM test read the pixels? | Yes. `@GraphicsMode(NATIVE)`, `@Config(sdk = [37], qualifiers = "w400dp-h850dp-xhdpi")`: `onRoot().captureToImage()` gives 800 × 1700 px; a `Canvas` rectangle of `#3A6496` reads back as exactly `FF3A6496`, the white ground as `FFFFFFFF`; 59 ms for the first render and read. With `mainClock.autoAdvance = false` a tap reaches `detectTapGestures` only after the double-tap time has been advanced, and a 300 ms motion ends when the clock has been advanced: Compose's test clock is the toolkit's clock of STEPS 5.1. |
| S3 | Is the platform's WebP decoder bit-exact with the test data on the JVM? | Yes. All 1057 tiles of `spec/testdata/mapterhorn/` decoded with `BitmapFactory` (`inPremultiplied = false`, `inScaled = false`, `ARGB_8888`) under Robolectric, and independently with Pillow 13.0.0 (libwebp): the SHA-256 of the ARGB pixels is equal for all 1057. Every tile is 512 × 512, none has alpha or a colour profile. Mean 4.9 ms a tile, read-out included. The first pixel of `12/2137/1445` reads 1732.0 m. `spec/notes.md` records the same for a device; the emulator job checks it there (D6.3). |
| S4 | Can one JVM test start the app many times, end its "process" and return? | Yes. 40 launches in one test (build the activity, find a node, capture and read a pixel, destroy, build the app's object graph again): 45 to 73 ms each. A saved instance state, written to a `Parcel` and read back, restores a `rememberSaveable` value in a new activity with a new graph; without it the next start is fresh. A Material 3 `AlertDialog` and `DatePickerDialog` are found, captured (560 × 288 px) and operated, the picked day read back as UTC midnight. `WorkManagerTestInitHelper` with a synchronous executor runs a `CoroutineWorker` whose `setForeground` with `FOREGROUND_SERVICE_TYPE_DATA_SYNC` succeeds. |
| S5 | How long are the loops? | Clean build and all spike tests: 61 s. After a change of one file of `applib`, one Robolectric test, daemon warm: 9 s; daemon cold: 19.4 s (DX-3: 30 s). `:app:assembleRelease` after that change: 8 s. Both APKs (`app-release.apk` 27.8 MB, `app-release-androidTest.apk` 2.7 MB) build with `testBuildType = "release"`. ktlint 1.8.0 over the project, cold daemon: 11 s. Licensee: 5 s. Robolectric's first test in a JVM costs 6.3 s, later ones under 1 s. |
| S6 | Does a screenshot on the JVM show the whole screen, dialogs included? | Only in part. `UiAutomation.takeScreenshot()` under Robolectric gives 800 × 1700 px in 21 to 25 ms and draws both windows, but it draws the dialog's window (560 × 288 px, `dimAmount` 0.6, `FLAG_DIM_BEHIND`) at 0,0 instead of centred and without the dimming behind it. So on the JVM the harness composes the screen itself from each window's own drawing, its position by its layout parameters and its dimming (D6.2, a documented model); on the emulator the screenshot is the platform's. |

Not spiked, because the machine cannot: anything on an emulator (risk R1); the cost of a
scenario with the app's real work (estimated in D6.2).

### D2 Project layout and commands

```
android/
  README.md                     install, build, run, test, targeted runs, manual checks (DX-1, DX-2)
  settings.gradle.kts           repositories (D1), the four modules
  build.gradle.kts              plugins, ktlint tasks, locking, the suite tasks' wiring
  gradle.properties             JVM arguments, caches, AndroidX
  gradle/libs.versions.toml     every version (D1)
  gradle/wrapper/, gradlew      Gradle 9.9.4 with its checksum
  .editorconfig                 ktlint's rules
  core/                         kotlin("jvm"), package sunshine.core: the calculations, pure (D4.1 to D4.4)
  applib/                       com.android.library, package sunshine.app: the app (D3)
  app/                          com.android.application, com.sunshine.app: manifest, identity, version,
                                backup rules, launcher icon; src/test = the JVM's entry points and
                                JvmDevice; src/androidTest = the emulator's entry point and EmuDevice
  harness/                      com.android.library, package sunshine.harness: runner, world, step
                                definitions, case runner, report writer, stub, self-test (D6)
  scripts/                      Node 22, no dependencies: check-boundaries.mjs, features.mjs, run.mjs,
                                shards.mjs, emulator.sh, emulator-run.mjs, verify-jvm-report.mjs
  reports/                      report parts and failure artifacts (not committed)
```

Why four modules: `:core` cannot name Android at all, by compilation; `:harness` must be a
library that both of `:app`'s test source sets use (`testImplementation` and
`androidTestImplementation`), and a library cannot depend on an application, so the app's code
is the library `:applib` and `:app` is only its manifest and identity. Rejected: one module
with a shared test source folder added to both test source sets (compiled twice, and the
harness could reach every internal of the app).

**Commands.** Gradle is always called through `android/scripts/run.mjs`, which adds the
suite's properties and keeps every command short; it prints the Gradle command it runs.

| Purpose | Command | Notes |
| --- | --- | --- |
| Install the toolchain (DX-1) | `node android/scripts/run.mjs setup` | Checks JDK 21 and the SDK (`ANDROID_HOME` or `/opt/android-sdk`), installs `platforms;android-37.2` when it is missing (with the proxy flags when `HTTPS_PROXY` is set), then `./gradlew -p android help` to fetch the wrapper. |
| Style | `node android/scripts/run.mjs style` | `check-boundaries.mjs`, then `ktlintCheck`. `style --fix` formats. |
| Unit tests | `node android/scripts/run.mjs unit [--modules <m,…>]` | `:core:test`, `:applib:testReleaseUnitTest` (in two JVMs, D7), `:harness:testReleaseUnitTest`, and `:app:testReleaseUnitTest` without the suites; also `node --test android/scripts/`. `--modules` names some of `core`, `applib-ui` (applib's package `sunshine.app.ui` and its packages, with the Gradle property `sunshine.unitPart=ui`), `applib-other` (its other packages, `sunshine.unitPart=other`), `harness`, `app` and `scripts` (CI's three jobs, D7). |
| Build (DX-1) | `node android/scripts/run.mjs build` | `:app:assembleRelease :app:assembleReleaseAndroidTest :app:lintRelease`; the APK is `android/app/build/outputs/apk/release/app-release.apk`. |
| Cases | `node android/scripts/run.mjs cases [--case <name>] [--failed]` | Suite `cases`; writes `android/reports/cases.json`. |
| Self-test | `node android/scripts/run.mjs selftest [--complete] [--feature <name>]` | Suite `selftest`, against the stub (D6.2). |
| Scenarios on the JVM | `node android/scripts/run.mjs scenarios [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed] [--shard n/m] [--forks n]` | Suite `scenarios`; writes `android/reports/jvm.json`; default 3 forks. |
| Timing on the JVM | `node android/scripts/run.mjs timing` | Suite `timing`, one fork; writes `android/reports/jvm-timing.json`. |
| Run the app (DX-1) | `node android/scripts/run.mjs app` | Starts the emulator profile `default` when none runs, installs the APK and starts it. Needs KVM. |
| Scenarios on the emulator | `node android/scripts/run.mjs emulator [--profile <p>] [--shard n/m] [--rule …] [--name …] [--timing]` | `emulator.sh` and `emulator-run.mjs` (D6.3); writes `android/reports/shard-<n>.json` or `device-<profile>.json`, `timing.json`. Needs KVM. |
| Every CI check | `BASE_REF=origin/<base> ./scripts/verify-local.sh` | D7. |

A suite is chosen by the Gradle property `sunshine.suite` (`unit` by default, `cases`,
`selftest`, `scenarios`, `timing`): `:app`'s test task includes only the suite's entry class
(`sunshine.jvm.suites.*`) and passes the selection as system properties. `:app`'s test task
never caches a suite's result (`outputs.upToDateWhen { false }` for a suite).

### D3 Module map

Layers, from the bottom. A file imports only from its own layer and from layers above it in
this table; `check-boundaries.mjs` (D5.6) reads the imports and fails on any other.

| Layer | Folder | What is there | Written by |
| --- | --- | --- | --- |
| core | `android/core/src/main/kotlin/sunshine/core/` | Pure calculations, no Android, no clock, no I/O: `Types.kt`, `Earth.kt`, `Coords.kt`, `CoordsParse.kt`, `Time.kt`, `Sun.kt`, `Terrarium.kt`, `Terrain.kt`, `Horizon.kt`, `Sunshine.kt`, `Overlay.kt`, `Search.kt`, `Regions.kt` | 04 (signatures), 14 to 16, 19 |
| platform | `applib/…/sunshine/app/platform/` | The seam (D5): `Platform.kt` and one file per part, each with its interface and its real implementation; `Simulated*.kt` for the scenario runs | 01, 17 (HTTP engine), 28 (location), 30 (work) |
| testhook | `applib/…/sunshine/app/testhook/` | `TestHook.kt` (what the app reports to a harness), `SunshineSemantics.kt` (the readable states of STEPS 10.3 as semantics properties), `TestIds.kt` | 01 |
| data | `applib/…/sunshine/app/data/` | `Scheduler.kt` (NETW-4, NETW-6, NETW-8, NETW-9), `Connectivity` use, `TileStore.kt` (kept tiles, NETW-5, KEEP-2, REG-1, REG-7), `ElevationStore.kt`, `MapTiles.kt`, `Photon.kt`, `Settings.kt`, `SettingsFormat.kt`, `Places.kt`, `Regions.kt` (the regions' records and tile lists) | 17, 22, 24, 30 |
| engine | `applib/…/sunshine/app/engine/` | `Compute.kt` (jobs on the compute pool, cancellation, statistics), `PointAltitude.kt`, `Point.kt` (horizon, periods, strip of the crosshair), `OverlayEngine.kt` (days, steps, kept days, reuse), `Agreement.kt`, `Stats.kt`, `Works.kt` (the works of STEPS 6.16), `RegionDownloader.kt` | 20, 26, 27, 30 |
| state | `applib/…/sunshine/app/state/` | `Router.kt` (pages, dialogs, back, saved state), `CameraState.kt`, `Selection.kt` (selected time and day), `LocationState.kt`, `SearchState.kt`, `RegionsState.kt`, `KeepScreenOn.kt`, `Saved.kt` (what VIEW-4 restores) | 18, 21 to 24, 28, 31 |
| ui | `applib/…/sunshine/app/ui/` | `look/` (colours, type, fonts, icons, buttons, dialogs, switches, sliders, notices), `map/` (map view, gestures, crosshair, overlay layer, sun line, position dot), `chrome/` (floating elements, their layout, notices, debug box), `panel/` (information panel, chips, pickers, time tape, details), `pages/` (Settings, Custom resolution, About, licences, Search, Offline maps), `MainActivity.kt`, `App.kt` (the shell) | 04 (inert), 18, 21 to 29, 31 |
| work | `applib/…/sunshine/app/work/` | `DownloadWorker.kt`, the notification and its channel | 30 |
| app | `applib/…/sunshine/app/` | `SunshineApplication.kt`, `AppGraph.kt` (the app's services and the order in which they are built) | 01, 04 |

`:app` holds no Kotlin of the app: `AndroidManifest.xml` (identity, permissions, the activity,
WorkManager's service with the type `dataSync`, the removal of WorkManager's start-up
initialiser, the backup rules), `res/xml/backup_rules.xml` and
`res/xml/data_extraction_rules.xml` (PRIVACY-3), the launcher icon, `build.gradle.kts`.

Three rules of structure, which the boundary check holds:

- **No state outside the graph.** Nothing of the app lives in a Kotlin `object`, a companion
  `var`, a static or an AndroidX `ViewModel`. Everything that lives as long as the process is a
  member of `AppGraph`, which `SunshineApplication` builds. So the harness ends "the process"
  by dropping the graph and building it again (spike S4), in the JVM and on the emulator.
- **What VIEW-4 restores is in the saved instance state**, written by `state/Saved.kt` through
  Compose's `rememberSaveable` and the activity's saved state registry: the screen, camera,
  time, overlay choice, the area of an open page and an open settings dialog. Everything else
  is built again from storage or starts fresh.
- **The main thread only draws and updates state.** Calculations, decoding, storage and JSON
  run on `Tasks` (D5.1); their results come back on the main thread.

### D4 Interfaces

Package 01 writes the seam and the hook as they stand in D5. Package 04 writes every
signature below as a compiling stub (`TODO()` bodies in `core`, inert bodies in the app) before
any feature package starts. A package keeps the names and signatures it finds, replaces the
bodies, and adds what it needs as new members; it reports additions. Where a signature and the
spec differ, the spec decides and the difference is reported.

#### D4.1 Core: types, earth, time, sun

```kotlin
// Types.kt
data class LatLon(val lat: Double, val lon: Double)
data class Camera(val center: LatLon, val zoom: Double)                  // EARTH-4, map zoom 5..17
data class ViewArea(val center: LatLon, val zoom: Double, val widthPt: Double, val heightPt: Double)
data class SunPosition(val azimuthDeg: Double, val elevationDeg: Double) // geometric, SKY-1
enum class SunState { SUN, SHADE, UNKNOWN }                              // LIGHT-1
enum class StepState { NIGHT, SUN, SHADE, UNKNOWN, NOT_COMPUTED }        // INFO-6
fun interface Cancel { fun cancelled(): Boolean }

// Earth.kt (EARTH-1 to EARTH-4, EARTH-6)
const val EARTH_RADIUS_M = 6_371_000.0
const val REFRACTION_K = 0.13
const val MAX_LATITUDE = 85.0511287798                                   // the literal of EARTH-2
fun clampLatitude(lat: Double): Double
fun worldSizePt(zoom: Double): Double                                    // 512 * 2^zoom
fun metresPerPt(lat: Double, zoom: Double): Double
fun toWorld(p: LatLon, zoom: Double): DoubleArray                        // x, y in pt
fun fromWorld(x: Double, y: Double, zoom: Double): LatLon
fun tileZoom(mapZoom: Double): Int                                       // min(17, z + 1 rounded half up)
fun demPixel(p: LatLon, demZoom: Int): DoubleArray                       // TERR-1's x, y
fun distanceM(a: LatLon, b: LatLon): Double
fun bearingDeg(from: LatLon, to: LatLon): Double
fun destination(from: LatLon, bearingDeg: Double, distanceM: Double): LatLon
fun wgs84ToLv95(p: LatLon): DoubleArray                                  // east, north
fun lv95ToWgs84(east: Double, north: Double): LatLon
fun inLv95Area(p: LatLon): Boolean                                       // EARTH-5

// Coords.kt, CoordsParse.kt (EARTH-5, FIND-6)
enum class CoordFormat { DECIMAL, DMS, LV95 }
fun formatCoords(p: LatLon, format: CoordFormat): String
data class ParsedCoords(val position: LatLon, val title: String)
fun parseCoords(text: String): ParsedCoords?

// Time.kt (CLOCK-1 to CLOCK-4, INFO-4, INFO-8), on java.time; the zone is always passed in
data class Day(val date: LocalDate, val zone: ZoneId, val startMs: Long, val endMs: Long)
fun dayOf(date: LocalDate, zone: ZoneId): Day
fun dayOf(instantMs: Long, zone: ZoneId): Day
fun resolveWallClock(date: LocalDate, hour: Int, minute: Int, zone: ZoneId): Long   // CLOCK-2
fun steps(day: Day, stepMinutes: Int): LongArray
fun nearestStep(day: Day, stepMinutes: Int, instantMs: Long): Long
fun formatClock(instantMs: Long, zone: ZoneId, referenceMs: Long?): String  // HH:mm, offset where it differs
fun utcOffsetLabel(instantMs: Long, zone: ZoneId): String                  // UTC, UTC+1, UTC+5:30
fun offsetChanges(day: Day): Boolean
fun formatDateChip(day: Day, nowMs: Long): String                          // INFO-4

// Sun.kt (SKY-1 to SKY-4)
fun sunPosition(instantMs: Long, p: LatLon): SunPosition
fun apparentElevation(geometricDeg: Double): Double                        // SKY-2
fun upperEdge(geometricDeg: Double): Double                                // apparent centre + 0.266
data class SunEvents(val civilDawnMs: Long?, val sunriseMs: Long?, val sunsetMs: Long?,
                     val civilDuskMs: Long?, val dayLengthMs: Long)
fun sunEvents(day: Day, p: LatLon): SunEvents
```

#### D4.2 Core: terrain and horizon

```kotlin
// Terrarium.kt, Terrain.kt (TERR-1 to TERR-3)
fun terrariumHeight(argb: Int): Double
fun interface TileDecoder { fun decode(bytes: ByteArray): IntArray? }      // 512 * 512 ARGB, or null
data class TileKey(val z: Int, val x: Int, val y: Int)
class DemTile(val key: TileKey, val heights: ShortArray)                   // or the encoding package 15 chooses; exact to 1/256 m where TERR-1 needs it
sealed interface TileAnswer { class Data(val tile: DemTile) : TileAnswer; object NotPublished : TileAnswer; object Unavailable : TileAnswer }
fun decodeDem(key: TileKey, bytes: ByteArray, decoder: TileDecoder): TileAnswer   // size and range checks of TERR-1

/** Where ground heights come from. A case's synthetic terrain implements it (QA-4). */
interface Terrain {
    /** Blocks until every tile that the keys need is decided: in memory, not published or unavailable. */
    fun prepare(keys: Collection<TileKey>, cancel: Cancel)
    fun height(p: LatLon, demZoom: Int): Double                            // NaN: unknown
    fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double          // global DEM pixels
    fun tilesRead(): Set<TileKey>
}
fun interface TileLoader { fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer> }
class TileTerrain(loader: TileLoader) : Terrain                            // bilinear, across borders and 180°, TERR-2's fallbacks
fun altitude(terrain: Terrain, p: LatLon, cancel: Cancel): Double          // zoom 12, at most 4 tiles

// Horizon.kt (TERR-4, TERR-5)
const val AZIMUTHS = 1440
class Horizon(val lowerDeg: FloatArray, val upperDeg: FloatArray) {        // equal where complete
    fun lowerAt(azimuthDeg: Double): Double
    fun upperAt(azimuthDeg: Double): Double
    fun completeAt(azimuthDeg: Double): Boolean
    val complete: Boolean
}
fun heightBound(p: LatLon): Double                                         // 4810 or 8849
class HorizonOptions(val azimuthIndices: IntArray? = null)                 // null: all 1440
fun traceHorizon(terrain: Terrain, p: LatLon, options: HorizonOptions, cancel: Cancel): Horizon?   // null: no ground height
fun horizonOf(table: List<Pair<Double, Double>>): Horizon                  // a stated or synthetic horizon
```

`traceHorizon` reads the terrain band by band and calls `terrain.prepare` before each band
with the tiles of the rays that are still active, so that rays that end early save whole tiles
(BUDGET-5: at most 53). It runs on a compute thread and blocks in `prepare`.

#### D4.3 Core: sunshine and overlay

```kotlin
// Sunshine.kt (LIGHT-1, LIGHT-2, INFO-6)
fun interface SunModel { fun at(instantMs: Long, p: LatLon): SunPosition }  // the computed sun, or a synthetic one
fun pointState(sun: SunPosition, horizon: Horizon?): SunState
data class Periods(val list: List<LongRange>?)                             // null: unknown
fun sunPeriods(day: Day, p: LatLon, horizon: Horizon?, sun: SunModel): Periods
fun stepStates(day: Day, stepMinutes: Int, p: LatLon, horizon: Horizon?, sun: SunModel): Array<StepState>
fun isNight(sun: SunPosition): Boolean                                     // SKY-4

// Overlay.kt (OVL-3, OVL-4)
class OverlayGrid(val area: ViewArea, val cellPt: Int, val columns: Int, val rows: Int, /* the lattice, fixed to the world */)
fun overlayGrid(area: ViewArea, cellPt: Int): OverlayGrid
class CellStates(val grid: OverlayGrid, val packed: ByteArray)             // 2 bits a cell
fun computeOverlay(terrain: Terrain, grid: OverlayGrid, sunAtCentre: SunPosition, cancel: Cancel,
                   reuse: CellStates? = null): CellStates
fun cellState(states: CellStates, p: LatLon): SunState
```

#### D4.4 Core: search and regions

```kotlin
// Search.kt (FIND-2 to FIND-7, NETW-7, EARTH-6)
fun normalizeQuery(text: String): String
fun roundedBias(center: LatLon): LatLon                                    // 0.1°, half up
fun photonUrl(query: String, bias: LatLon): String
data class Place(val key: String, val title: String, val kind: String, val place: String?, val region: String?,
                 val countryCode: String?, val position: LatLon, val extent: DoubleArray?)
fun placesOf(features: List<Map<String, Any?>>, center: LatLon): List<Place>   // drop, title, kind, merge
fun secondLine(p: Place): String
fun distanceText(metres: Double): String
fun foldTitle(title: String): String                                       // case and accents
fun matchesSaved(foldedTitle: String, typed: String): Boolean
fun resultCamera(p: Place, current: Camera, widthPt: Double, heightPt: Double): Camera   // FIND-7

// Regions.kt (REG-3, REG-4)
data class Bounds(val south: Double, val west: Double, val north: Double, val east: Double)
fun viewBounds(area: ViewArea): Bounds
fun crossesAntimeridian(area: ViewArea): Boolean
fun regionMapTiles(b: Bounds): Sequence<TileKey>                           // tile zooms 6 to 17
fun regionElevationTiles(b: Bounds): Sequence<TileKey>                     // D9 gap 5
fun estimateLine(b: Bounds, mapTiles: Int, elevationTiles: Int): String
```

#### D4.5 The app's services

```kotlin
class AppGraph(val platform: Platform) {       // built in this order; each takes what it needs from the graph
    val settings: Settings; val connectivity: Connectivity; val scheduler: Scheduler
    val tiles: TileStore; val elevation: ElevationStore; val mapTiles: MapTiles; val photon: Photon
    val places: Places; val regions: Regions; val compute: Compute; val stats: Stats
    val router: Router; val camera: CameraState; val selection: Selection
    val altitude: PointAltitude; val point: Point; val overlay: OverlayEngine; val agreement: Agreement
    val location: LocationState; val search: SearchState; val regionsState: RegionsState
    val downloader: RegionDownloader; val keepScreenOn: KeepScreenOn; val works: Works
    val overrides: Overrides                   // stated horizons and a stated sun (STEPS 4.6 items 5 and 7); empty in use
    fun onForeground(); fun onBackground(); fun close()
}
```

Each service exposes its state as Compose snapshot state (`State<T>`), changed on the main
thread only. A service that another reads is passed in by constructor; nothing looks a service
up. Package 04 writes each class with its public members from the briefs of the packages that
fill it; those briefs name the members.

#### D4.6 Settings and saved places

- `Settings` reads `SharedPreferences` `settings` once, synchronously, in its constructor
  (STATE-4: before the first frame); every value falls back to its default on its own, and a
  store that cannot be read gives all defaults. `SettingsFormat.kt` holds the keys, the value
  texts and `toEntries`/`fromEntries`, which step 33 and step 52 use to write the app's own
  format (STEPS 4.5). Kept there too: the custom resolution and the debug switches. The last
  view, details expanded and hint dismissed are no settings: they are in the preferences `local`,
  which the backup rules leave out (implementation overview, decision A21; review A-R3). Writes
  are `apply()`, in one read-modify-write per change.
- `Places` keeps saved places and answers in the database `places.db` (tables `place`,
  `answer`, `answer_place`), in `noBackupFilesDir`, with the folded titles also in memory for
  the matching of FIND-5 (BUDGET-4: 20 000 places within 50 ms). Reads and writes run on
  `Tasks.io`.

#### D4.7 Network and kept tiles

```kotlin
class Scheduler(platform: Platform, connectivity: Connectivity) {
    fun request(server: Server, kind: Kind, url: String, headers: Map<String, String>, onDone: (Outcome) -> Unit): Cancellable
    // kinds: MAP, ELEVATION, REGION, SEARCH. Limits of NETW-4 per server; the timeouts of NETW-6 as timers on S;
    // a server's pause (NETW-9); a held request has not failed and is dropped unsent when cancelled.
}
sealed interface Outcome { class Answer(val status: Int, val headers: Map<String, String>, val body: ByteArray) : Outcome; class Failure(val reason: String) : Outcome }
class TileStore(platform: Platform) {            // both kinds; D9 gap 6 for its layout
    fun read(kind: TileKind, key: TileKey): Stored?          // body or "not published", with freshness and validators
    fun write(kind: TileKind, key: TileKey, answer: Outcome.Answer, receivedMs: Long): Boolean   // whole or not at all
    fun touch(kind: TileKind, key: TileKey)
    fun claim(regionId: Long, kind: TileKind, key: TileKey); fun release(regionId: Long)
    fun sizes(): Sizes; fun trim(limitBytes: Long); fun clearBrowsed(): Boolean
}
```

`ElevationStore` implements `TileLoader`: memory, then `TileStore` (fresh, or any age while
offline or after a failure), then the scheduler, one request a tile however many computations
wait (NETW-3), revalidation as NETW-5 says, retries only as NETW-8 says. `MapTiles` does the
same for the map with its own retry timers. Both record, for the debug box and for step 225,
where each tile came from.

#### D4.8 to D4.11 Engine, state and user interface

The briefs of packages 18 to 31 name the members of their services and components. Fixed here
is only what several packages share:

- `Compute.run(label, priority, work: (Cancel) -> T, done: (T) -> Unit): Cancellable` runs
  work on the compute pool. The selected time's overlay may use every compute thread; the
  background day at most half of them, at least one (OVL-7).
- `CameraState`: `camera: State<Camera>`, `atRest: State<Boolean>`, `moveTo`, `animateTo`,
  `zoomBy`; at rest 200 ms after its last move (D8 6), by a timer on S.
- `Router`: `page: State<Page>`, `dialog: State<Dialog?>`, `open`, `back(): Boolean`;
  `false` on the map, where `MainActivity` then finishes the task (ANDROID-3).
- The map draws, bottom to top: Fog, the map tiles, the overlay image at the `Overlay opacity`,
  the position dot and its circle, the sun line with its symbol, the crosshair. The overlay is
  one image a step, one pixel a pt, nearest neighbour (crisp cells, OVL-5).
- Every element of STEPS 10.2 that Android has carries its id as `Modifier.testTag`, through
  `TestIds`; the root sets `testTagsAsResourceId = true`, so that UI Automator finds the same
  ids on the emulator.
- Every notice of the app (POS-3, STATE-2, the status texts) is the app's own composable with
  its own timer on S; Material's snackbar host and its durations are not used.
- Motions are Compose animations and run on the toolkit's clock. The waiting pulse of the
  location button is driven by `Platform.ambient` (D5.1) and never holds up "idle".

### D5 The time and world seam

#### D5.1 `Platform`

Every effect that a test must control goes through one object, built once by
`SunshineApplication.createPlatform()` and held by `AppGraph`. In use it is `RealPlatform`. A
scenario run replaces it: on the JVM, Robolectric starts `HarnessApplication` (`@Config
(application = …)`); on the emulator, the instrumentation's runner returns it from
`newApplication`. Both were built in spike S4. The delivered APK holds no code of the harness:
only the overridable factory, the hook's interface and the semantics properties.

```kotlin
interface Platform {
    val clock: Clock            // S under test
    val tasks: Tasks
    val ambient: Ambient        // the frame ticker of motions that never end (the pulse)
    val http: HttpEngine
    val connectivity: ConnectivitySource
    val storage: Storage
    val location: LocationSource
    val work: BackgroundWork
    val device: DeviceState
    val decoder: TileDecoder
    val cores: Int
    val hook: TestHook?         // null in use
}
interface Clock {
    fun nowMs(): Long
    fun zone(): ZoneId                                          // as at the start or the last return (CLOCK-1)
    fun refreshZone()
    fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable    // fires on the main thread
    fun stopwatch(): Stopwatch                                  // real time, for the app's own durations only
}
interface Tasks {
    fun <T> compute(label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable
    fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable
    fun <T> waiting(label: String, block: () -> T): T          // a pool thread that blocks for a tile is not busy
    fun post(label: String, action: () -> Unit)                // to the main thread
    val busy: Busy                                             // begin(label)/end, a count and the labels in progress
}
interface HttpEngine {
    fun start(request: HttpRequest, events: HttpEvents): Cancellable
}
interface HttpEvents { fun connected(); fun firstByte(); fun done(status: Int, headers: Map<String, String>, body: ByteArray); fun failed(reason: String) }
interface ConnectivitySource { fun online(): Boolean; fun metered(): Boolean; fun listen(onChange: () -> Unit): Cancellable }
interface Storage {
    val files: File; val noBackupFiles: File; val cache: File
    fun preferences(name: String): SharedPreferences
    fun database(name: String, noBackup: Boolean): SQLiteDatabase
    fun writeWhole(target: File, bytes: ByteArray)             // temporary file, sync, rename (KEEP-2)
    fun readWhole(file: File): ByteArray?
    fun delete(file: File): Boolean
}
interface LocationSource {
    fun access(): Access                                       // NONE, APPROXIMATE, PRECISE
    fun wouldAsk(activity: Activity): Boolean
    fun ask(activity: ComponentActivity, onAnswer: (Access) -> Unit)
    fun switchedOn(): Boolean
    fun start(onPosition: (Position) -> Unit): Cancellable     // highest accuracy, at most once a second (POS-5)
}
interface BackgroundWork {
    fun ensureDownloadWork()                                   // unique, with "network" and "storage not low"
    fun cancelDownloadWork()
    fun storageLow(): Boolean                                  // as the job scheduler counts it, for the status line
}
interface DeviceState {
    fun reducedMotion(): Boolean; fun screenReaderOn(): Boolean
    fun keepScreenOn(activity: Activity, on: Boolean)
    fun open(address: String); fun openAppSettings(); fun openLocationSettings()
    fun notificationsAllowed(): Boolean; fun askNotifications(activity: ComponentActivity)
}
```

`check-boundaries.mjs` keeps every other file from the platform's own doors (D5.6).

#### D5.2 What is simulated where

QA-6 names what is simulated: the network, the clock, the position, the time zone and the
terrain. STEPS 4.8 says that on the JVM the definitions model the platform and on the emulator
they drive and read it. This table is the Android definitions' statement of both; each model
is also documented beside its code.

| Part | In the JVM run | In the emulator run |
| --- | --- | --- |
| `clock` | `SimulatedClock`: S (D5.3) | the same |
| `tasks` | the real pools, counted by `Busy` | the same |
| `http` | `SimulatedHttp`: the world's three servers (D5.4); OkHttp is not in the path | the same |
| `connectivity` | the real `AndroidConnectivity` over Robolectric's `ConnectivityManager`, which the device part sets (a model at the platform's boundary) | `SimulatedConnectivity`, set by the device part: the emulator's radio cannot be made "offline" or "without internet" without real seconds and Google's validation servers (QA-6; D9 gap 2) |
| `storage` | the real `AndroidStorage` on Robolectric's files and SQLite, wrapped by `FaultyStorage` for steps 34, 38 (full), 41, 61, 219 and 248 | the same wrapper on the device's real files |
| `location` | the real `AndroidLocation` over Robolectric's `LocationManager` and its model of the permission dialog | the real `AndroidLocation`: positions through the platform's test providers, the switch and the access through shell commands, the dialog operated by UI Automator |
| `work` | the real `WorkManagerWork`, with WorkManager in its test mode (`work-testing`): the harness's executor, and `TestDriver` for the constraints (the model of the job scheduler, steps 5, 38) | the same test mode; `setForeground` reaches the platform, so the foreground job, the notification, its channel and the permission to notify are the platform's own |
| `device` | the real `AndroidDeviceState`; the device part sets Robolectric's settings and records started activities | the real one; the device part sets the emulator's settings by shell commands and catches started activities with an `ActivityMonitor` |
| the window, rotation, insets, text size, dark mode | Robolectric's qualifiers and a dispatched `WindowInsets` (a model of the emulator profile's bars) | `wm size`, `wm density`, rotation, `settings put system font_scale`, `cmd uimode night` |
| the end of the process, the recent apps, a force stop, a restart | the graph is dropped; the saved instance state is kept (parcelled and read back) or dropped; the activity is built again by `ActivityController` | in the same process too: D9 gap 1 |
| the time zone | `TimeZone.setDefault` and the platform's broadcast | the emulator's time zone by shell command |

#### D5.3 The simulated clock and idle

- **S.** `SimulatedClock` holds S and a queue of timers ordered by due instant, then by the
  order of scheduling. Nothing fires by itself. `advanceTo(target, stopAt)` moves S to the
  next due instant in (S, target], fires what is due there in order, and returns to the
  harness, which waits for idle before it calls again (STEPS 5.4). A timer due at or before S
  fires while the harness waits for idle. More than 100 000 due instants in one advance fail.
- **The toolkit's clock T** is Compose's `mainClock`, with `autoAdvance = false`. After every
  action the harness lets T run, frame by frame, while Compose has frames to draw or motions
  running, without moving S: a motion "runs on real time" in the words of STEPS 5.1, and the
  step waits for it. In every step that moves S by d, T moves by d too, in lockstep: in slices
  of at most one frame (16 ms) for the first 2 s of an advance and while a motion runs, and
  from due instant to due instant after that. So a tap that Compose tells from a double tap
  only after its timeout has reached the app within σ. No timer of the toolkit is longer than
  2 s in this app: notices and the attribution card's 5 s are timers on S (D4.11).
- **Idle** (STEPS 5.2) holds when all of these hold at once, read twice in a row with nothing
  changed between: `Busy` counts nothing (compute, io, posts to the main thread; a thread in
  `Tasks.waiting` does not count); Compose has no pending recomposition, layout, draw or
  running motion (the ambient pulse apart); the main looper has no runnable message; the
  WorkManager executor of the harness runs nothing; the world has no answer due at S that is
  not delivered. The real-time limit of a step is 60 s, and 300 s in the scenarios of
  `sun-and-shade-overlay`, `offline-regions` and `performance`; a step that reaches it fails
  and names the labels that `Busy` still holds.
- **The hook.** `TestHook` receives, from the app's own code paths: each map frame (S, camera,
  the tiles drawn with their keys and bounds); each computation that starts and ends (kind,
  day, step, S); each position taken; each read of a kept tile; each icon's set and name is a
  semantics property. The camera, the readable states of STEPS 10.3 and the works of 6.16 are
  read from `AppGraph` and from the semantics tree. Pixels are never reported by the app: the
  harness takes them from the screen (D6.2).

#### D5.4 The simulated servers

`SimulatedHttp` hands every request to the world (`harness/world/Servers.kt`), which logs it
(instant of S, server, address as sent, method, headers, end) and answers by the rules of
STEPS 6.2, else by the defaults of 4.1: at once, after a duration of S, never (held), not
accepted (no `connected`), a network error, a status, a defect. Answers due at one instant are
delivered one at a time in the order of sending, each handled on the main thread before the next;
the wait for idle after them covers the work they start, as STEPS 5.4 says (decided by the product
owner on 17 December, AR: a wait for idle after each answer made the tile-heavy scenarios 2 to 4
times slower). A request to another host
fails the scenario (4.7). The elevation answers come from the world's terrain: synthetic tiles
drawn by the harness and encoded as lossless WebP by the harness's own small encoder
(`harness/world/WebpWriter.kt`, a VP8L writer without compression transforms; a uniform tile
is encoded once and reused), or the pinned files of `spec/testdata/`. A unit test decodes the
writer's tiles with the app's decoder and with the expected heights, exactly.

#### D5.5 The real HTTP engine

`OkHttpEngine` is the only user of OkHttp: no cache, no retry on connection failure, no
redirects to other hosts, the `User-Agent` of NETW-2 replacing OkHttp's, call and read
timeouts of 60 s as backstops behind the app's own timers (NETW-6), events for `connected`
and `firstByte` from an `EventListener`. No scenario runs it (D5.2); its unit tests run it
against `mockwebserver3` on the loopback interface, which is no live server (QA-6): the
header, the events, a cancelled call, a stalled body, a refused connection.

#### D5.6 The boundary check

`android/scripts/check-boundaries.mjs` reads every Kotlin file under `android/*/src/main/` and
fails, naming file and line, on:

- an import across the layers of D3 in the wrong direction; any `android.*`, `androidx.*` or
  `java.io.File` import in `core/`;
- outside `platform/`: `System.currentTimeMillis`, `System.nanoTime`, `SystemClock`,
  `Instant.now`, `LocalDate.now` and the other `now()` of `java.time`, `ZoneId.systemDefault`,
  `TimeZone.getDefault`, `Thread(`, `Thread.sleep`, `Executors`, `Handler(`, `postDelayed`,
  `Timer(`, `kotlinx.coroutines.delay`, `withTimeout`, `Dispatchers.`, `GlobalScope`,
  `okhttp3.`, `java.net.`, `android.location.`, `android.net.`, `androidx.work.` (allowed in
  `work/` too), `getSharedPreferences`, `openOrCreateDatabase`, `filesDir`, `cacheDir`,
  `noBackupFilesDir`, `startActivity`, `Math.random`, `Random(`, `Locale.getDefault`,
  `String.format(` without a locale;
- anywhere in the app: a Kotlin `object` or companion with a `var`, `ViewModel`, `lateinit
  var` at top level; `SnackbarHost`; `rememberInfiniteTransition` (the pulse uses `ambient`);
- in the tests: `@Ignore`, `assumeTrue`, `assumeFalse`, `Assume.`, a retry rule, `@FlakyTest`
  (QA-3).

Its own tests (`node --test android/scripts/`) hold one failing fixture per rule.

### D6 The test harness

One harness, in `:harness`, runs in two places. `:app`'s `src/test` starts it on the JVM
(Robolectric) and gives it `JvmDevice`; `:app`'s `src/androidTest` starts it on the emulator
and gives it `EmuDevice`. The runner, the world, the step definitions, the checks' arithmetic,
the case runner and the report writer are the same classes in both. Harness code never uses
`sunshine.core` for a check's arithmetic: `harness/geo/` holds its own Web Mercator (512 pt a
tile), distances and named positions, and `harness/world/` its own terrain encoder (D5.4), so a
fault of the app's calculations cannot hide in a check. The one use of the app's own format is
`SettingsFormat` (steps 33 and 52, STEPS 4.5).

```
android/harness/src/main/kotlin/sunshine/harness/
  run/       Compiled.kt (the compiled scenarios' reader), Registry.kt, Params.kt, ScenarioRun.kt,
             Idle.kt, Advance.kt, Limits.kt, SelfTest.kt, Selection.kt, Shards.kt
  report/    ReportPart.kt (the report writer: trust-critical), Artifacts.kt (screenshot, tree, log)
  app/       HarnessApplication.kt, HarnessPlatform.kt, SimulatedClock.kt, SimulatedHttp.kt,
             SimulatedConnectivity.kt, FaultyStorage.kt, HarnessHook.kt, HarnessExecutor.kt
  world/     World.kt, Servers.kt, Rules.kt, RequestLog.kt, HttpCacheModel.kt, Terrain.kt,
             WebpWriter.kt, Pinned.kt, Horizons.kt, Seed.kt, Storage.kt, Clock.kt
  device/    Device.kt (the interface, in parts), and nothing else
  ui/        Tree.kt (the semantics reader), Find.kt, Text.kt, Gestures.kt, Controls.kt, Boxes.kt,
             Pixels.kt, Fonts.kt, Contrast.kt, A11y.kt, MapRead.kt, Timing.kt, Notes.kt
  geo/       Mercator.kt, Positions.kt, Distance.kt
  steps/     one file per package of wave 3 (Base.kt, Network.kt, Terrain.kt, Location.kt, …)
  cases/     CaseRunner.kt, CaseFile.kt, Compare.kt, Calc.kt, kinds/<kind>.kt, CaseTerrain.kt
  stub/      StubActivity.kt, StubApp.kt (the self-test's stand-in for the app)
android/harness/src/main/assets/selftest/   the self-test's feature files
android/app/src/test/kotlin/sunshine/jvm/   suites/{Unit…,Cases,SelfTest,Scenarios,Timing}.kt, device/Jvm*.kt
android/app/src/androidTest/kotlin/sunshine/emulator/   HarnessRunner.kt, ScenarioOnDevice.kt, CasesOnDevice.kt, device/Emu*.kt
```

#### D6.1 Cases (QA-4)

- `CaseRunner` reads every `spec/cases/<name>/case.toml` with tomlj, in the forms that
  `spec/cases/README.md` fixes, and runs each expected value against the calculation that the
  kind names, through one table: `Calc.kt` maps each of the 16 kinds (`sun-position`,
  `sun-events`, `day-steps`, `sun-periods`, `terrarium-decode`, `elevation`, `horizon`,
  `height-bound`, `point-state`, `overlay`, `map-scale`, `wgs84-to-lv95`, `lv95-to-wgs84`,
  `coordinate-text`, `coordinate-search`, `distance`) to function references of `sunshine.core`
  (D4.1 to D4.4). One file per kind under `cases/kinds/` adapts inputs and outputs; the
  packages 14 to 16 and 19 own the files of their kinds. A kind without a file fails its cases
  ("no calculation for kind …"): it is never skipped.
- Comparison is the case's own tolerance and no other (QA-4): `Compare.kt` implements the
  tolerance forms of the README and prints expected, actual, tolerance and the path of the
  value for every failure (DX-5). No fuzz of its own.
- Terrain: `CaseTerrain` gives the calculations a `TileLoader` over the pinned sets of
  `spec/testdata/` (read from `sunshine.root`, never copied into the repository's Android
  tree) or the synthetic terrain a case states. Pinned tiles are decoded by the app's
  `TileDecoder`; so the cases run under Robolectric (suite `cases`, one JVM, the decoder's
  result cached per tile). A tile that the set does not hold is "not published" or a failure
  of the case, as `spec/testdata/SETS.md` says, never a request.
- Each case and each of its 185 case scenarios is one entry of the part `cases`
  (`android/reports/cases.json`); the fast job checks it with `--only cases`.
- Budget: the whole case run within 3 min on 4 cores; `ref-65` and the other overlay cases
  within the time their case states. Package 19 measures and reports it.
- **On the device.** `CasesOnDevice` runs the same runner as an instrumented test in the job
  `android-device-cases` (D7): the job pushes `spec/cases/` and the tiles the cases use to the
  emulator with `adb push`. It proves the decoder and the arithmetic on ART as on the JVM
  (`spec/notes.md` records the decoder as exact on a device; spike S3 could only show the
  JVM). Its result is a check of CI, not a part of the report.
- **Harness proof (GEN-13 point 2).** A unit test of `:harness` runs the case runner with a
  `Calc` whose sun position is off by more than the tolerance and expects the failure with
  its four values; a second builds a report with one scenario removed and expects
  `tools/checks/report-check.mjs` to exit 1.

#### D6.2 Scenarios

**From the feature files to the runner.** `android/scripts/features.mjs` runs
`node tools/spec/generate.mjs --platform android` into `android/build/features/`, then
compiles every scenario with the shared `loadVocabulary` and `matchStep` of
`tools/spec/lib/steps-doc.mjs` into `android/build/scenarios.json`: capability, name, tags,
and per step its keyword, text, number, settle flag, captured parameter texts and data table.
The Kotlin runner reads that file; it holds no Gherkin parser and no pattern matcher, so a
step can only mean the row that the shared tool matched (QA-1). A step that matches no row or
two rows fails the compile. `run.mjs` runs `features.mjs` before every suite; the emulator
run pushes the file to the device. The self-test's feature files are compiled by the same
script.

**The registry.** A definition is registered by its number:
`step(79) { p -> … }` in a file of `harness/steps/`. `Params.kt` parses the parameter types
of STEPS 3.2 to 3.8 (positions, instants, durations, tolerances, counts, targets, tables),
with unit tests from the examples of STEPS section 3. `Registry` fails at start when a number
is registered twice. `--complete` (below) fails when an Android step has none.

**One scenario.** `ScenarioRun(scenario, device, compose)` builds a new `World`, runs the
steps in order and stops at the first failure. After each step it waits for idle (D5.3); a
step with σ then advances S by 1 s. A step's failure is its number, its text and the check's
own sentence with expected and actual. At the end the checks of STEPS 4.7 run (a foreign
host, an uncaught exception of the app on any thread, a request beyond the limits, a step
over the real-time limit), and a failed scenario keeps a screenshot, the semantics tree, the
request log and the app's log under `android/reports/artifacts/<scenario>/` (DX-5). No
retries anywhere (QA-3).

**On the JVM.** The suite `scenarios` is one class, `sunshine.jvm.suites.Scenarios`, run by
`ParameterizedRobolectricTestRunner` with one parameter per selected scenario, so every
scenario gets a new Robolectric environment: a new application, new files, new preferences,
a new `WorkManager`. `@Config(sdk = [37], qualifiers = "w400dp-h850dp-xhdpi", application =
HarnessApplication::class)`, `@GraphicsMode(NATIVE)`, `@get:Rule createEmptyComposeRule()`.
Gradle forks 3 JVMs by default (`--forks`), each with `-Xmx2g`; a JVM is replaced after 150
scenarios. Estimate, to be measured at the gates of waves 3 and 5: 960 scenarios at a mean
of 2 to 3 s in 3 forks, 11 to 16 min; the release package tunes forks and weights towards
10 min. `verify-jvm-report.mjs` checks the JVM's part: every Android scenario without
`@emulator`, `@case` and `@manual` is there once and passed (the shared report check cannot,
`docs/test-report.md` 6.5).

**The device, in parts** (`harness/device/Device.kt`). Everything in the table of D5.2 that
differs between the two runs, and nothing else:

| Part | Members (in short) | JVM | Emulator |
| --- | --- | --- | --- |
| `AppProcess` | `launch()`, `close()`, `toBackground()`, `toForeground()`, `endProcess(keepState)`, `forceStop()`, `restartDevice()`, `update()`, `screenOff/On()` | `ActivityController`, the saved state parcelled and read back, `rebuildGraph()` | `ActivityScenario`, `recreate()` with the graph rebuilt between destroy and create, the home key; D9 gap 1 |
| `Screen` | `shot(): Bitmap`, `frameShot(): Bitmap`, `sizePx`, `density`, `insets` | composed from the windows (spike S6); `frameShot` is `shot` | `UiAutomation.takeScreenshot()`; `frameShot` is the app's window by `PixelCopy` after a frame (step 239, emulator round 9) |
| `Window` | `size(w, h)`, `rotate`, `split(share)`, `free(w, h)`, `textScale`, `dark`, `language`, `setting(name, on)` | Robolectric's qualifiers and settings, dispatched insets | `wm size`, `wm density`, rotation, `settings put`, `cmd uimode`, `cmd locale`; split screen and free windows by the platform's own commands |
| `Radio` | `online()`, `offline()`, `noInternet()`, `metered(on)` | Robolectric's `ConnectivityManager` | `SimulatedConnectivity` (D9 gap 2) |
| `Positions` | `switch(on)`, `give(position)`, `none()`, `dialog.choose(…)`, `access` | Robolectric's `LocationManager`, the dialog's model | test providers, `appops`, `pm grant` and `pm revoke`, UI Automator on the real dialog |
| `Jobs` | `constraints(network, storageNotLow)`, `refuseForeground()`, `running()` | `TestDriver`, the model of step 38 | `TestDriver`; the refusal injected at `BackgroundWork` (risk R6: the app op is not a refusal, emulator round 10); `appops` as an argument |
| `Notices` | `progress(): Notification?`, `channel(id)`, `foregroundJob()`, `notifyDialog.choose(…)` | not on the JVM (steps 30, 181, 182, 244, 245 are `@emulator`) | `NotificationManager.activeNotifications`, `dumpsys activity services`, UI Automator |
| `Installed` | `identity()`, `permissions()`, `minSdk()`, `backup(kept)` | not on the JVM | `PackageManager`, the APK's manifest and backup rules as the platform parsed them (`bmgr`, `dumpsys package`) |
| `Opened` | `last(): Intent?` (links, system settings) | Robolectric's started activities | an `ActivityMonitor` that blocks the start |
| `Files` | `appFiles()`, `clearCache()`, `fill()`, `low(on)` | the files of the environment | the same calls in the app's process |

A member that has no JVM form throws `EmulatorOnly`; the JVM suite never reaches one, because
it leaves `@emulator` scenarios out, and a self-test holds that each step of STEPS 4.8's list
is exactly the set of steps whose definitions use such a member.

**Reading and driving the app.** Both runs are in the app's process, so both read the same
Compose semantics tree (`ui/Tree.kt`): test tags, texts, roles, states, the readable states
of STEPS 10.3 as the app's own semantics properties, bounds in px turned into pt. Both
inject touches into the root view through Compose's test input (`performTouchInput`,
`performMultiModalInput`), at screen positions computed by the harness, never by a node's
own click action, so a control that is covered or outside the screen cannot be "tapped"
(STEPS 6.9). Text is typed through the focused field's input connection. System dialogs
belong to `Device`.

**Pixels.** Every pixel check reads `Screen.shot()`: the whole screen, windows and dialogs
included (web report, R3). On the JVM the shot is composed by `JvmScreen` from each window's
own drawing, at the window's position by its layout parameters, with a dialog's dimming
applied (spike S6); the bars' areas are drawn as the profile's insets say. That composition
is a model and is documented in the file. The checks of 6.11 and 6.12 (colours, hatching,
contrast, the overlay's cells, the strip's bands, fonts by glyph comparison) work on the
shot and on boxes from the tree; a check that finds nothing drawn where its step expects
drawing fails (it never passes on an empty area). Steps 238 to 240 need every frame's
pixels: only in scenarios that use them (15), the harness takes a shot after each frame of T.
On the emulator that per-frame shot is `Screen.frameShot()`: the app's own window, copied with
`PixelCopy` on the main thread after each frame and judged at once, because a shot of the whole
screen after every frame is too slow there (emulator round 9; `android-emulator-rounds.md`).

**The stub and the self-test (GEN-13).** `harness/stub/StubActivity` is a Compose activity
with every Android test id of STEPS 10.2, every readable state of 10.3 and no behaviour of
its own: each element's state comes from `StubApp`, a table that a self-test's stage sets
(`@stage-<name>`). The suite `selftest` runs hand-written scenarios from
`harness/src/main/assets/selftest/*.feature` against it: for every step at least one
scenario that passes and one tagged `@fails-at-<n>` that must fail at exactly that step with
the expected sentence. `selftest --complete` fails unless each of the 232 Android steps has a
definition and ran at least once, on the JVM all but the 16 emulator steps, on the emulator
all. The self-test also proves the harness itself: an answer held and released; two answers
due at one instant delivered in request order; a timer and an answer at one instant in
order; a runaway timer failing; a foreign host failing the scenario; an uncaught exception
on a pool thread failing it; idle not reached naming the label; a pixel check failing on an
empty area; the failing step's name in the report part.

**Selection (DX-2).** `--rule`, `--name`, `--capability`, `--case`, `--failed` (from the last
part), `--shard n/m` (`shards.mjs`: greedy by `android/harness/weights.json`, measured
durations; every scenario in exactly one shard, tested).

#### D6.3 The emulator run

- **Profiles** (`android/scripts/emulator.sh`, which installs the image with `sdkmanager`,
  creates the AVD with `avdmanager`, starts it headless with KVM, waits for
  `sys.boot_completed` and dismisses the setup wizard; the animation scales stay 1, because
  the app's motions run on Compose's test clock, not on the system's):

  | Profile | Image | Used by |
  | --- | --- | --- |
  | `default` | `system-images;android-37.0;google_apis;x86_64`, 800 × 1700 px at 320 dpi (400 × 850 dp), 4 GB RAM | every scenario without a device tag, and the `@window-…` scenarios (by `wm size` and `wm density`) |
  | `android-10` | `android-29;google_apis;x86_64` | `@android-10` (3) |
  | `android-12` | `android-31;google_apis;x86_64` | `@android-12` (1) |
  | `android-13` | `android-33;google_apis;x86_64` | `@android-13` (3) |
  | `no-play` | `android-37.0;default;x86_64` (AOSP, no Google Play services) | `@no-play-services` (2) |

  The images' exact revisions are pinned in `android/scripts/emulator-images.json` by the
  package that first runs them (33), with the emulator's version. Why not a third-party
  action alone: `emulator.sh` is the same locally (`run.mjs emulator`) and in CI; CI adds
  only KVM's udev rule and a cache of the AVD.
- **One scenario, one process.** `emulator-run.mjs` (host, Node) installs `app-release.apk`
  and `app-release-androidTest.apk` once, pushes `scenarios.json`, the pinned tiles the
  shard's scenarios use and the self-test's files to `/data/local/tmp/sunshine/`, then for
  each scenario: `adb shell pm clear com.sunshine.app`; the profile's resets (window,
  density, font scale, night mode, locale, time zone, location switch); `adb shell am
  instrument -w -r -e sunshine.scenario <id> com.sunshine.app.test/sunshine.emulator.HarnessRunner`.
  `HarnessRunner` returns `HarnessApplication` from `newApplication` (spike S4 built it; no
  emulator ran it). The scenario's result comes back as an instrumentation status (JSON);
  on a failure the script pulls the artifacts. A scenario whose instrumentation dies is a
  failure named "the process died" with the log, never a retry. Real limit: 5 min a scenario.
  Rejected: one instrumentation for a whole shard (state leaks between scenarios through
  WorkManager's singleton and granted permissions; one crash loses the shard).
- **Which steps need the emulator**, and how each is observed there: 30 and the
  notification dialog (UI Automator on the platform's dialog); 181, 182, 244 (the active
  notification, its channel's importance and sound, its flags); 245 (the running service's
  foreground type); 183, 184, 263 (`PackageManager`'s package info of the installed app:
  id, version, the requested permissions without the app's own, `minSdkVersion`); 211, 212
  (the profile: `Build.VERSION.SDK_INT`, the absence of `com.google.android.gms`); 213
  (above); 252, 253 (the platform's split screen and free window); 259 (the backup rules as
  the installed package declares them, per kept thing: its folder against the rules for
  cloud backup and device transfer); 60 and 219 (D9 gap 1). No further step is declared
  emulator-only by this design.
- **Timing (BUDGET-2).** The 25 `@timing` scenarios run in the serial job `android-timing`
  on the `default` profile, alone on their runner: each measured step runs 2 times uncounted,
  then 5 times, and the median is compared (STEPS 6.16); the definitions read durations from
  the app's own stopwatch through the hook, never from the harness's waiting. The isolation
  (STEPS 6.16, round 8): after its reset each timing scenario waits until the device is quiet,
  its broadcasts settled (`am wait-for-broadcast-idle`) and at most a quarter of its processors
  busy over a second of `/proc/stat`, at most 15 s in all and never failing; the log of the part
  names the wait. The first timing scenario after the install had run while system_server
  collected for 3.1 s and the package installer started for the install's broadcasts. The
  first scenario of every part, of any kind, waits the same way for at most 30 s (round 13:
  the first of a shard started while the boot's broadcasts were still delivered, with the
  processors 99 % busy). On the JVM
  `run.mjs timing` runs the same scenarios for the local loop only; its numbers are not the
  report's (a JVM is not a phone).
- **Report parts (QA-3).** `ReportPart.kt` writes the format of `docs/test-report.md`
  (`format: 1`, platform `android`, the commit, the entries with capability, name, kind,
  outcome, duration, failed step). The parts of the report: `cases` (JVM, fast job),
  `shard-1` … `shard-10` and `devices` (the four other profiles in one job; its part's name
  follows `docs/test-report.md`'s `shard-<n>` as `shard-11`), `timing`. `report-android`
  merges and checks them with the shared tools. The JVM's parts (`jvm`, `jvm-timing`) are
  never merged into the report.

### D7 CI and the local check

| Job | When | What | Budget |
| --- | --- | --- | --- |
| `android-checks` | every push | `run.mjs style`, `run.mjs unit --modules applib-ui` | ≤ 5 min |
| `android-unit` | every push | `run.mjs unit --modules core,applib-other,scripts` (the scripts: `node --test android/scripts/`) | ≤ 5 min |
| `android-unit-harness` | every push | `run.mjs unit --modules harness,app` | ≤ 5 min |
| `android-build` | every push | `run.mjs apks` (both APKs and the APK's checks); uploads `sunshine-android-0.1.0.apk` (DX-6) and the test APK | ≤ 5 min |
| `android-lint` | every push | `run.mjs lint` (Android Lint, Licensee and the notices); its reports when it fails | ≤ 7 min |
| `android-cases` | every push | `run.mjs cases`; report check `--only cases`; uploads the part | ≤ 5 min |
| `android-jvm` | full | `run.mjs selftest`, then `run.mjs scenarios --shard n/2` in 2 jobs, `verify-jvm-report.mjs` on the two parts | ≤ 12 min |
| `android-emulator` | full | matrix of 13 shards on `default`: the APKs from `android-build`, `emulator.sh`, `emulator-run.mjs --shard n/13` | about 14 min each, ≤ 17 |
| `android-emulator-selftest` | full | the self-test on `default` in parts (`emulator-run.mjs --selftest --shard n/k`; k from `--plan`, 4 today), each part's checks after the suite on the device, its record uploaded | about 15 min each, ≤ 17 |
| `android-emulator-selftest-complete` | full, also after failures | `emulator-run.mjs --selftest-union --complete` over the parts' records: every self-test scenario once and as expected, `selftest --complete` on the emulator; the job's summary | ≤ 2 min |
| `android-devices` | full, after `android-lint` | the profiles `android-10`, `android-12`, `android-13`, `no-play` one after another with their 9 scenarios | ≤ 15 min |
| `android-device-cases` | full, after `android-lint` | `CasesOnDevice` (D6.1), then the delivered app's start offline (`app-start.mjs`) | ≤ 10 min |
| `android-timing` | full, serial (`concurrency`), after `android-build` | the 25 timing scenarios on the emulator | ≤ 15 min |
| `report-android` | full, also after failures | merge, report check, "Every test passed" (`docs/test-report.md` 6.3) | ≤ 2 min |
| `android-targeted` | by hand (`workflow_dispatch`) | one rule, scenario, capability, case or the last failures, on a profile (DX-2) | – |

**The delivered app's own start (review finding A-R5, 2026-12-17).** Every scenario runs the
app inside the harness's instrumentation, with the simulated clock, servers and connectivity, so
no check started the release APK as a user does. `android/scripts/app-start.mjs` does, at the end
of `android-device-cases` after the cases' report check (the emulator is already up; the step runs
also when the cases failed, and has a limit of 3 min): it uninstalls the test APK and the app,
installs the delivered APK alone, turns airplane mode on and Wi-Fi and mobile data off and waits
until `dumpsys connectivity` has no default network (else it fails without starting: QA-6), starts
the app by its launcher intent (`am start -W` of the activity that `cmd package resolve-activity`
names for `MAIN`/`LAUNCHER`), without instrumentation, and then checks within 30 s that its process
lives and that `uiautomator dump` shows the element with the resource id `map-screen` (the app's
root sets `testTagsAsResourceId`), that the same process still lives 5 s later, and that the log
(`main`, `system`, `crash`) holds no `FATAL EXCEPTION` of the app's process and no
`ANR in com.sunshine.app`. The network is turned on again at the end in any case. Its record
(`app-start.log`, `app-start.ui.xml`, `app-start.logcat.txt`) goes to `android/reports/emulator/`
and is uploaded with the job's logs; the step adds about 30 s. `scripts/verify-local.sh` runs it
after the cases where this machine has KVM; without KVM it falls under the `[NOTE] no KVM` below.
Its tests run it against the fake adb (`android/scripts/test/app-start.test.mjs`). Rejected: an
instrumented start (`ActivityScenario`), which would run the app in the test APK's process with
the harness's application, the thing this check is to avoid; and a check in a new job, which
would boot another emulator for half a minute of work.

**Changed after emulator round 1.** The self-test was first one run in shard 1 of
`android-emulator`. In round 1 it ran 550 of its 558 scenarios in 28 min, each failing early at
about 3 s, and the job was cancelled at its 30 min limit; a scenario that passes takes 5 to 9 s on
the emulator, so the whole self-test needs 45 to 80 min, which no job of at most 15 min holds.
It now runs in parts of its own jobs, in parallel with the shards (it shares no state with them and
adding it to the shards would push each over 15 min), sized by `--plan` from the seconds that
`emulator-images.json` holds (8 s a scenario, at most 600 s of scenarios a part; the parts' runs
print the measured mean to correct them). Each part judges its scenarios by their verdicts and
runs the device's checks after the suite over them (the failing step's name in the part, the steps
of STEPS 4.8 against the definitions marked emulator-only), and writes a record with each
scenario's verdict, the steps it ran and the steps that have a definition as the device's registry
names them. The checks that need the whole self-test run once, in
`android-emulator-selftest-complete`, over the union of the records: every self-test scenario in
exactly one part and as expected, and `selftest --complete` (each Android step has a definition
and ran, on the emulator the emulator's steps included). That union is a few lines of set
arithmetic in `emulator-run.mjs`, so the job needs no emulator and no Gradle; the alternatives,
an emulator booted again only to run the device's check over pushed union files (about 3 min more
on the critical path) or the JVM's `SelfTest.afterAll` with Gradle in the union job (about 4 min),
were rejected. Locally `emulator-run.mjs --selftest --complete` stays the whole self-test followed
by the same union over its one record.

**Changed for DX-3 (2026-12-16).** Rounds 4 and 5 (runs 49846856347 and 49899392274) took 35.7
and 35.1 min of wall clock against DX-3's 20. Round 5's critical path: `android-build` 8.0 min
(setup 1.3 min with an empty Gradle cache, since a pull request's runs cannot read the cache of
the generation's branch; a first offline build that failed after 33 s for want of aapt2 and ran
again online; 4.7 min of Gradle, Lint and Licensee about 2.3 of them), then 5.7 min that the last
shards waited for a runner, then a shard of 21.2 min (2.4 min of image, boot and install, 18.3 min
of scenarios, one of them 290 s, on a runner about 20 % slower than the mean), then 0.3 min of
`report-android`. GitHub runs at most 20 jobs of a run at once on the Free plan
(docs.github.com/en/actions/reference/limits: 20 standard runners, Pro 40, Team 60); both runs held
20 at their peak, and round 5 had 22 emulator jobs ready at once beside the web's shards and the
JVM's. Round 5 measured on `default` 153 min of scenarios (median 7.8 s), 51 min of self-test
(mean 5.1 s, median 4.4 s) and 5.4 min of timing scenarios; 0.9 s a scenario is the host's
(`pm clear`, resets, `am instrument`, logcat). Four changes, none of which runs anything less
often or judges it otherwise:

1. `android-build` builds the two APKs alone (`run.mjs apks`), which the emulator's jobs wait
   for; Lint, Licensee and the notices run beside it in `android-lint` (`run.mjs lint`; locally
   `run.mjs build` is both in one Gradle run). About −3.5 min on the critical path.
2. `run.mjs setup` also runs the task that fetches aapt2 (`--no-build-cache`
   `:applib:compileReleaseLibraryResources`), so that the first offline build of an empty cache
   no longer fails: about −0.5 min in every Gradle job.
3. 13 shards and the self-test in parts of at most 900 s at 5 s a scenario (4 parts) instead of
   10 and 600 s at 8 s (9 parts): 20 emulator jobs instead of 22. `android/scripts/weights.mjs`
   writes `android/harness/weights.json` from the measured rounds (the mean of the rounds in which
   a scenario passed; rounds 4 and 5 today), so the shards are balanced by two rounds, not one.
4. `android-devices`, `android-device-cases` and `android-timing` also wait for `android-lint`
   (they run when it fails, not when the APKs fail), so that the shards and the parts, the longest
   jobs, take the free runners first; round 5 gave a runner to `android-timing` while three
   shards waited.

A simulation of the run from round 5's jobs (20 runners, each runner's speed drawn from round 5's
spread, 0.88 to 1.15 of the mean) gives about 23 min (90 % of runs within 24) for this layout,
against 33 for the old one; 12 shards gave 23.8 and 14 shards 25.5 (more jobs wait longer for a
runner). 20 min is out of reach on the Free plan without running something less often: about
215 min of emulator time and 2.5 min a job on 20 runners shared with the web's 8 jobs and the
JVM's 2 have a floor of about 19.4 min with perfect packing, which runners of uneven speed do not
reach. What would reach it, for the product owner: a plan with 40 jobs at once (GitHub Pro or
Team; the simulation gives about 17 min with 20 shards and 9 parts), or a harness that runs
several scenarios in one instrumentation and process (the app's first launch in a fresh process
takes 0.7 to 2.5 s against 0.2 to 0.6 s later; estimated −25 to −40 % of the emulator's time,
but the harness must then build the application and its graph again for each scenario, STEPS
4.8). Rejected: writing Gradle's cache in a pull request's scope (it shares the repository's
10 GB with the emulator's images, and an earlier APK gains nothing while the runner limit
binds); booting the emulator before the APKs exist (the jobs hold runners while they wait: no gain
in the simulation, a worse 90th percentile); compiling the app ahead of time on the device
(`cmd package compile -m speed`: the instrumented process loads the app and the test APK in one
class loader, whose context does not match the compiled code); 4 emulator cores instead of 2
(not measured; it may change the threads' interleaving while package 40 fixes failures: an
experiment for a later round, `hw.cpu.ncore` in `emulator.sh`); a snapshot boot, two emulators on
one runner, and the cases on the emulator inside another job (little or no gain, a new layout of
artifacts that other tasks read).

**Round 6 (2026-12-17).** Run 49932250183 (on 2e68903) took 25.0 min (23:30:53 to 23:55:52
UTC). `android-build` ended at 23:34:23 and `android-lint` at 23:34:34; the 13 shards and the 4
parts got runners from 23:34:25 to 23:37:53, and the last shard ended at 23:52:26. The three jobs
that waited for `android-lint` were queued together at 23:34:34 and got the next free runners in
the order of the workflow file: `android-devices` at 23:38:55 (7.9 min), `android-device-cases`
at 23:43:50 (3.3 min) and `android-timing` only at 23:46:39; it ran 8.9 min and was the run's
tail, 3.2 min after the last shard. Changed, without running anything less often or judging it
otherwise: `android-timing` waits only for `android-build` (change 4 above no longer holds for
it) and stands in the file before `android-devices` and `android-device-cases`, after the shards
and the parts, so that it gets the first runner after them. Replayed on round 6's runners:
`android-timing` 23:38:55 to 23:47:51, `android-devices` 23:43:50 to 23:51:41,
`android-device-cases` 23:46:39 to 23:49:56, and the last shard is the tail again: about 21.8
min. Round 7 measures it. The rest of what change 4 and the simulation above say stands: 20 min
needs more jobs at once than the Free plan's 20, or less emulator time.

**Round 7 (2026-12-17).** Run 49954235170 (on b9b862e) took 24.9 min (01:51:17 to 02:16:08
UTC). The change of round 6 held: `android-timing` got a runner at 01:55:56, 8 s after
`android-build` ended, and ran 8.9 min. The tail were two shards: shard 2, on a runner only at
01:58:16, ran 17.6 min (15.1 min of scenarios against 10.4 to 14.6 for the others: the weights of
rounds 4 and 5 put scenarios together that round 7 measured longer), and shard 5, on a runner
only at 02:01:01 while the web's shards still held theirs, ran 14.8 min; both ended at 02:15:5x.
Changed, without running anything less often: `android/harness/weights.json` is written again
from rounds 4 to 7 (`weights.mjs`, the mean of the rounds in which a scenario passed; 1618
weights, 209.5 min in all). By round 7's own times the 13 shards of the new weights take 8.3 to
13.2 min of scenarios each (before: 10.4 to 15.1), so a shard that gets its runner at once ends
about 16 min after the APKs. Expected in round 8: about 22 min where every shard gets a runner by
01:58 of round 7's timeline; up to about 24 min where one waits 5 min as shard 5 did, which the
weights cannot change (the runner limit of the Free plan, see above).

**Round 8 (2026-12-17).** Run 49966941110 (on 71ee871) took 24.0 min (03:21:32 to 03:45:28
UTC): `android-build` 3.1 min, then the 13 shards got runners from 03:24:42 to 03:28:44 (the web's
shards held theirs until 03:28:37), ran 12.8 to 16.7 min and ended from 03:38:40 to 03:45:05;
shard 3, the last to get a runner, was the tail. The weights were not wrong: for each shard they
gave 11.9 min of scenarios (154.6 min in all), and the shards measured 10.3 to 13.8 (159.9 in
all). The spread is the runners' speed: a shard's median of measured time over weight is 0.85
to 1.16, and at a speed of 1 every shard takes 11.7 to 12.7 min; each job adds 2.5 to 2.9 min
for the image, the boot and the install. (The 8.3 to 13.2 min of round 7 were round 7's own
times on the new partition, not what the weights gave.) So the 24 min are 3.1 + 4.0 (shard 3's
wait for a runner) + 16.4 (its job, on a runner 14 % slower) + 0.4 (the report): the runner
limit of the Free plan and the runners' speed, as round 7 expected. Changed, without running
anything less often: `weights.json` from rounds 4 to 8 (the same procedure; 1618 weights, 209
min), which spread round 8's own times over the 13 shards as 11.5 to 12.5 min. Expected in
round 9: 22 to 24 min as now; less needs more jobs at once or less emulator time (above).

**Changed for DX-3, the fast jobs (2026-12-17).** `android-checks` ran the boundaries, ktlint
and all the unit tests. It took 5.3, 5.4, 5.8 and 6.2 min in the pull request's runs of rounds 8
to 11 and 3.5, 4.4, 5.3 and 3.7 min in the push runs of the same commits (DX-3: 5). The difference
is Gradle's cache: a pull request's run restores only the caches of its own ref, of its base
(`claude/project-thread-peazud`) and of `main`, none of which holds Android's, so its log says
"Gradle User Home cache not found" where a push restores 8 entries (1.3 GB). Round 10's pull
request run spent 21 s on the pinned tools, 74 s on `setup` (the downloads and the first compile
of the build's own scripts), 12 s on style and 234 s on the unit tests, of which about 75 s
compiled `core` and `applib` and 148 s were applib's tests in one JVM: the critical path.
Measured locally the same way (4 cores, as CI's runners have for a public repository; a fresh
clone and an empty Gradle home; plus the 28 s of CI's own steps this gave 6.0 min, CI's time
within 10 %): applib's tests take 108 s in one JVM, 75 s in two and 77 s in three, harness's 60 s
in one or in two; the 4 cores are full, so more JVMs in one job cannot bring it under 5 min. Each
cold job pays about 75 s of `setup` and 50 to 70 s of compiling before its first test. Changed, without running any test less often or outside the fast jobs: applib's tests
run in two JVMs, and the unit tests in three jobs, each with its own setup: `android-checks`
(style, and applib's package `sunshine.app.ui` with its packages: 255 tests), `android-unit`
(`core`, applib's other packages, 537 tests, and the scripts' tests) and `android-unit-harness`
(`harness` and `app`). The Gradle property `sunshine.unitPart` splits applib by one pattern, and
a test of run.mjs holds that the three jobs, like the local check's steps, together run every
module once. Measured the same way on a64ae0b: 217, 206 and 228 s cold, so about 4.1, 3.9 and
4.3 min in a pull request's run; with a warm Gradle home, as a push run restores it, 83, 66 and
73 s. Considered: two jobs by module (style with `core,applib`, then `harness,app,scripts`): the
first took 267 and 276 s cold, about 5 min in CI, no margin. More JVMs in one job: the processor
is the limit (above). Writing Gradle's cache from pull requests: rejected above, and each pull
request's first run stays cold. Fetching in `setup` only what the unit tests need: Lint's and
Licensee's parts are about 15 % of the downloads. JVM options: the parallel collector saved 4 %;
the client compiler alone would change the conditions of the timing tests. The cost: a pull
request's run starts 21 jobs at once instead of 19 and a push run 9 instead of 8, against the Free
plan's 20 runners, so a job may wait until `lock`, `review-list` or the emulator's plan ends
(within a minute; the emulator's shards wait for `android-build` anyway); and the two more setups
and compiles cost about 6 runner-minutes in a pull request's run and about 1 in a push run (free
on standard runners for a public repository). Once
the app is on `main`, a pull request's run reads `main`'s cache and the three jobs take about
the push runs' time.

"Full" is a pull request or `main` (DX-4). The generation's pull request is opened as a draft
at the gate of wave 1, with base `claude/project-thread-peazud` (the website's branch), so every
push of the lead to `claude/android-generation` runs the full jobs (D9 gap 3). Every job pins its actions by commit, uses
`.github/actions/setup-tools`, `actions/setup-java` (Temurin 21) and Gradle's cache
(`gradle/actions/setup-gradle`, the cache written on `main` and the generation branch only). The
package that writes the jobs resolves each action's tag to its commit
(`git ls-remote <repo> 'refs/tags/<tag>^{}'`).

`scripts/verify-local.sh` gets the Android steps in CI's order: `STEPS` gets setup, style,
unit, apks, lint, cases with its report check, self-test, the JVM scenarios, `verify-jvm-report`;
`QUICK_STEPS` gets `check-boundaries.mjs`, `node --test android/scripts/` and ktlint (11 s
cold); with KVM the emulator steps run too, without it the script prints `[NOTE] no KVM: the
emulator run, which is the Android test report, runs in CI only` and does not fail (the same
form as the website's note for its missing engines). The whole local check with the Android
steps runs in the background: about 25 min.

### D8 Decisions a user could notice (GEN-3)

The website's decisions 1 to 36 in `docs/implementation-overview.md` bind Android where the
platform does not differ; each package's brief names those of its area, and the release
package adds Android's column to that document. Decided here, for Android:

1. **Version** `0.1.0` (ANDROID-1: `0.<generation>.0`, this is Android's first generation),
   `versionCode` 100. About shows `Sunshine 0.1.0`.
2. **Dates and times are picked with Material 3's pickers** in dialogs (date picker in its
   calendar form, time picker as a 24-hour dial with the keyboard form available), `OK` and
   `Cancel` as PRIN-7's wording fixes them. Rejected: pickers of our own.
3. **Dialogs, switches, sliders and the progress bar are Material 3's**, coloured by the
   tokens of LOOK-1; the app does not follow the wallpaper's colours (no dynamic colour),
   because LOOK-1 fixes the palette.
4. **Back** (ANDROID-3, VIEW-2): closes a dialog, else leaves a page for the one before it,
   else, on the map, leaves the app as the platform does (the task goes to the background).
   With the keyboard open on Search, the first back closes the keyboard as the platform
   does, the next leaves Search (risk R7: the emulator decides whether the scenario means one).
   Predictive back's preview is enabled (`enableOnBackInvokedCallback`), with the platform's
   default animation.
5. **Edge to edge.** The map draws under the system bars; floating elements keep clear of
   the bars and the cutout by the insets plus the margins of the website's decision 2.
6. **The notification permission** (Android 13 and newer) is asked at the first tap on
   `Download visible area`, never at the start; the download starts at once and does not
   wait for the answer (REG-5). On Android 10 to 12 nothing is asked.
7. **The location permission** is asked with both precisions in one request, so the platform
   offers "precise" and "approximate" (ANDROID-2).
8. **The notification:** title `Downloading offline map`, text the percentage, a progress
   bar, channel `Offline downloads` of low importance without sound, ongoing; a tap opens
   `Offline maps`. One notification for all regions in work, showing the region in work.
9. **Text size** follows the font scale up to 200 % with the non-linear scaling of Android
   14 and newer; layouts are in dp, text in sp.
10. **Double tap** is the app's own detector (250 ms, 24 pt), as the website's decision 7,
    not the platform's 300 ms, so the three platforms zoom alike.
11. **No splash of our own:** the platform's start window shows the launcher icon on the
    Fog colour; the first frame is the map screen in its loading state (STATE-1).
12. **Keep screen on** uses the window's flag, only while the map screen is in front (CFG-2).
13. **The launcher icon** is a placeholder (ANDROID-1): a sun over a ridge, adaptive, in the
    palette's colours.
14. **Licences** list every library in the APK from Licensee's report, with its licence text,
    and the fonts and data sources as SRC-2 says.

### D9 Gaps and readings (GEN-6)

Each is reported in the delivery and in the report of the run.

1. **A real process end or restart cannot be driven under instrumentation.** `am instrument`
   runs the harness inside the app's process; the platform ending that process ends the
   scenario, a force stop discards the instrumentation, a reboot loses the simulated world,
   and after either the platform would start the real app, which would call live servers
   (QA-6 forbids). Reading: on the emulator too, steps 54, 58, 59, 60, 61, 219 and 254 are
   done in the process, by the platform's own means as far as they reach: the activity is
   destroyed by the platform (`ActivityScenario`), its saved state is the platform's own
   bundle and is kept or dropped as the step says, the app's object graph is dropped and
   built again (D3's first rule makes that the whole of the app's memory), WorkManager is
   initialised again from its database on the device (what the platform's start after a boot
   or a process end does), and the armed ends of steps 61 and 219 cut the write in
   `FaultyStorage` after part of the bytes (219: also dropping what was not synced). STEPS
   4.8 lists 60 and 219 as emulator steps; they run there, with this model documented beside
   them. What no test then shows: that the platform really restarts the work after a boot
   (`RECEIVE_BOOT_COMPLETED` is checked in the manifest by step 184). Proposed to the
   product owner as a manual check; none is added by the run (the specs are fixed).
   The same holds for a one-time location grant (step 29 "allows access once"): the platform
   keeps it while the process lives, and the instrumentation keeps the process alive, so its
   end at the app's close cannot be shown on the emulator (emulator round 10, group AK).
2. **Connectivity on the emulator is simulated at the seam.** Steps 5 to 7 on the JVM set
   Robolectric's `ConnectivityManager` under the real `AndroidConnectivity`. On the emulator
   the radio cannot be put into "connected without internet" or back within simulated time,
   and the network is simulated by QA-6 anyway; `SimulatedConnectivity` stands in.
   `AndroidConnectivity`'s own unit tests cover its reading of the platform.
3. **Emulator CI before the pull request.** DX-4 says a push without a pull request runs the
   fast jobs only, and GEN-5 forbids pushing to `main`; `origin/main` holds no workflow, so
   `workflow_dispatch` is not there either. The emulator is the run that counts and exists
   in CI only. Reading: the lead opens the Android pull request as a draft at the gate of
   wave 1 (base: the website's branch, which holds the workflow) and pushes the generation
   branch at the gates of waves 3 to 6 and for the final runs; each push runs the full jobs
   as a pull request's CI (DX-4). No other branch is pushed (the session may push only its
   own branches).
4. **Maven Central's limit.** See D1: the mirror is first; reported because a clean machine
   without the mirror may meet `429`.
5. **Which elevation tiles a region holds (REG-4).** REG-4 names the terrain "that the
   sunshine of every point of the area needs". Reading, from TERR's levels and reaches: the
   area's tiles at z14 with a margin of 1.5 km, z12 with 6 km, z11 with 25 km, z10 with
   150 km; z13 only as the parent that TERR falls back to where a z14 tile is not published.
   `regionElevationTiles` (D4.4) is the one place; package 16 checks the reading against the
   scenarios of REG-3 and REG-4 and reports the counts. REG-3's estimate (±2 %) is checkable
   for map tiles; for elevation it rests on this list.
6. **The tile store's layout (KEEP-2, KEEP-4, REG-7).** Tiles are files
   (`<noBackupFiles>/tiles/<kind>/<z>/<x>/<y>`, written whole: temporary file, sync, rename)
   with an index in SQLite (`tiles.db`: key, size, validators, received, last use, "not
   published", and the regions that claim it). A file without a row or a row without a file
   is dropped at the start. Browsed tiles are trimmed by last use (KEEP-4); a claimed tile is
   never trimmed (REG-7). The index is rebuilt from the files if it cannot be opened.
7. **The pin is weaker than the website's.** Lock files pin versions, not checksums (D1).
8. **GEN-9 cannot be met to the letter locally:** the emulator run is in CI only (D7).
9. **`@window-…` scenarios on the emulator** use `wm size` on the default profile rather than
   a device of that size; the insets are then the default profile's (risk R5).
10. **Steps of the vocabulary that no Android scenario uses** (210, 65, 80, 90, 91, 98, 104,
    105, 125, 134, 140, 229, 153, 164, 166, 167, 171, 178) still get definitions and
    self-tests (`--complete`).

No step is missing from `openspec/STEPS.md` for Android as far as this design saw; a package
that finds one adds it as section 7.5 says and reports it.

### D10 Budgets and feedback times

| Loop | Budget | Plan, with what was measured |
| --- | --- | --- |
| Quick check | ≤ 1 min (DX-3) | the shared quick steps plus boundaries and ktlint: 11 s cold (S5) |
| One scenario locally | ≤ 30 s | 9 s warm, 19.4 s cold (S5), plus the features' compile (under 2 s) |
| Build after one file | ≤ 1 min | 8 s (S5) |
| Clean build on CI | ≤ 10 min | 61 s here with a filled cache; CI's first run fills Gradle's cache (about 3 GB) |
| JVM suite | near 10 min | estimated 11 to 16 min in 3 forks; measured at the gates |
| Emulator shard | ≤ 15 min | unknown until wave 3; 99 scenarios a shard leave 8 s each after boot and install |
| BUDGET-1 to BUDGET-8 | as the spec | the timing scenarios on the emulator; packages 34 (JVM) and 40 (emulator) close them |

## Risks / Trade-offs

- **R1 The emulator exists in CI only**, and it is the run that counts. → Package 33 builds
  the emulator run in wave 3, and the gate of wave 3 pushes the generation branch (its draft pull request's CI) and reads
  the self-test's result on every profile before any feature is written; the gates of waves
  5 and 6 push again; closing package 40 works from CI's artifacts alone, in rounds.
  Unverified by any spike: `HarnessRunner` on a device, `recreate()` with the graph rebuilt,
  the UI Automator dialogs, the screenshot's size after `wm size`, the cost per scenario.
- **R2 Maven Central's limit** (D9 gap 4). → The mirror; Gradle's cache in CI.
- **R3 The JVM's models may differ from the platform** (the composed screen, insets, the
  permission dialog, connectivity). → Each model is small, documented and named in STEPS
  4.8; the emulator decides; a scenario green on the JVM and red on the emulator goes to
  package 40 with the model as first suspect.
- **R4 The emulator suite may exceed DX-3's 20 min.** → Weights from measured durations; more
  shards (the matrix's size is one number); the fall-back of several scenarios in one
  instrumentation is described in D6.3 and rejected only for isolation.
- **R5 `wm size` may not give the insets or the pixels a device of that size has.** → The
  self-test on the emulator checks the shot's size and a colour after `wm size`; the
  fall-back is one AVD per window size in `android-devices`.
- **R6 Step 213 needs the platform to refuse a foreground job while the app is in front.**
  `appops set com.sunshine.app START_FOREGROUND ignore` is the platform's own switch; whether
  WorkManager's `setForeground` then fails as on a real refusal is seen in CI first. → The
  fall-back is a refusal injected at `BackgroundWork`, documented as a model and reported.
  Emulator round 10 decided it: with the app op `ignore` the platform does not fail the start
  and still lists the job's notification, which STEPS row 213 ("the start fails") rules out,
  so the injected refusal is step 213's default on the emulator; the app op stays an argument
  (`android-emulator-rounds.md`, group AJ).
- **R7 Back with the keyboard open** (D8 4) and other platform habits that a scenario may
  read differently. → The emulator's result decides; the reading is reported.
- **R8 Robolectric and SDK 37.** Native graphics on SDK 37 worked in the spikes for what
  they drew; a drawing call that Robolectric lacks would show in wave 3's self-test. → The
  pixel checks' self-tests draw every primitive the app uses (text, paths, images with
  nearest-neighbour scaling, alpha, hatching).
- **R9 Speed of our own map and overlay drawing on a phone** (BUDGET). → One overlay image
  a step, tiles as bitmaps, no per-cell draw calls; package 27 measures frames on the JVM
  and package 40 reads them from the emulator's timing part.
- **R10 Parallel closers duplicating fixes** (web report). → Wave 6 assigns failures by
  cause; a closer that changes a shared module runs every capability that uses it.
- **R11 `targetSdk` 37 behaviour changes** (edge to edge, predictive back, foreground job
  time limits of data sync: 6 h a day). → D8 4 and 5; REG-5's download pauses with the
  status of REG-6 when the platform stops the job, and goes on at the next start.

## Migration Plan

Nothing is migrated: `android/` is new. The change adds CI jobs and local steps beside the
website's and touches no file of `web/`. The trust-critical list (`docs/trust-critical-files.md`)
gets Android's rows from package 01 on (`node tools/checks/trust.mjs --check` holds it
complete). Rolling back is removing `android/`, the jobs and the steps.

## Open Questions

None that stops the run (GEN-12). For the product owner, after it: whether a real restart
of the device becomes a manual check (D9 gap 1); whether the early draft pull request is wanted (gap 3);
whether R8 and artifact checksums are wanted in a later generation (D1, gap 7).
