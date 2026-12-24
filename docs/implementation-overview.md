# Implementation overview

The parts of each implementation of Sunshine, where they are, and the decisions a user could
notice (GEN-10, GEN-3). Later generations follow the decisions recorded here unless the spec says
otherwise (GEN-3); a generation that cannot follow one reports it.

| Platform | Folder | State | How to install, build, run and test |
| --- | --- | --- | --- |
| Website | `web/` | Version 0.2.0, generated from spec draft 0.12 by the change `web-app`, revised for draft 0.13 by the change `web-0-13` | [`web/README.md`](../web/README.md) |
| Android | `android/` | Version 0.1.0, generated from spec draft 0.12 by the change `android-app`, which follows draft 0.13 by the change `android-0-13`; its release package is done, the fresh review and the archive are left | [`android/README.md`](../android/README.md) |
| iOS | `ios/` | Version 0.1.0, generated from spec draft 0.14 by the change `ios-app`; it is built, and its closing round on the simulator is in work | [`ios/README.md`](../ios/README.md) |

The design behind the website, with the alternatives considered, is
[`openspec/changes/web-app/design.md`](../openspec/changes/web-app/design.md) (D1 to D10; after
the archive under `openspec/changes/archive/`); the design behind the Android app is
[`openspec/changes/android-app/design.md`](../openspec/changes/android-app/design.md) (D1 to
D10); the design behind the iOS app is
[`openspec/changes/ios-app/design.md`](../openspec/changes/ios-app/design.md) (D1 to D10). The
decisions a user could notice, for all three platforms, are in the last section.

## The website

### The stack in ten lines

1. A static site: `index.html`, scripts, fonts, icons and the WebP decoder, all from its own
   origin (SITE-1), built by Vite 8 with `base: './'`, so it runs under any path of GitHub Pages.
2. TypeScript 7 in strict mode, checked with `tsc --noEmit`; Node 22 runs the same `.ts` sources
   for the unit tests and the case runner without a compile step.
3. Preact 11 with signals for the components; the logic is plain TypeScript in `state/` and
   `engine/`, so that unit tests run it without a DOM.
4. The map is our own renderer: raster tiles on a Canvas 2D, the overlay on a second canvas, the
   crosshair, sun line and position dot as SVG above them. No map library (D1).
5. The calculations (sun, terrain, horizon, overlay, search) are our own code in `src/core/`,
   pure functions without a clock or the DOM. The horizon and the overlay's steps run in 1 to 3
   module workers; the crosshair's altitude, the sun's position and events, the sun periods and
   the search's matching run on the main thread.
6. Terrain tiles are decoded by libwebp compiled to WebAssembly (`@jsquash/webp`), the same
   decoder in the workers, the case runner and the timing tests, so all three agree bit for bit.
7. Settings in `localStorage` (read before the first frame), saved places and answers in
   IndexedDB; tiles only in memory and in the browser's HTTP cache.
8. Atkinson Hyperlegible Next and Mono as bundled fonts, with Noto Sans for the marks `′` and `″`
   only (decision 12); Material Symbols Rounded as inlined SVG.
9. Tests: `node --test` for unit tests, our own case runner (QA-4), Playwright Test 1.63 with our
   own thin Gherkin runner for the scenarios of `openspec/specs/` (QA-1); Biome for lint and format.
10. CI on GitHub Actions: fast jobs on every push, six duration-weighted scenario shards and a
    serial timing job for `main` and for pull requests that touch the website (the job `plan`,
    DX-4), the job `web-pages` that publishes `main`, and
    the job `web-targeted` that runs one rule, scenario, capability or case by hand (DX-2).

### The module map

Layers, from the bottom; a layer imports code only from those above it in this list (some take
only types from a layer below, mostly `app/context.ts`), and the boundary check
(`web/scripts/check-boundaries.mjs`, part of `pnpm --dir web lint`, which holds the exact table)
fails on any other import. The full table, with each module's owner and interface, is design D3.

| Folder under `web/src/` | What is there |
| --- | --- |
| `core/` | Pure calculations: Web Mercator, limits, distances and LV95 (`earth.ts`); coordinate formats and their parsing (`coords.ts`, `coords-parse.ts`); time zones, days, steps and clock formats (`time.ts`); the sun (`sun.ts`); Terrarium decoding and the WebP decoder (`terrarium.ts`, `webp.ts`); terrain tiles, fallbacks and altitude (`terrain.ts`); the horizon (`horizon.ts`); a point's state, sun periods and day steps (`sunshine.ts`); the overlay grid and cells (`overlay.ts`); the search's normalisation, merging and distance text (`search.ts`); the shared types (`types.ts`). |
| `platform/` | The seam (below): clocks, timers, frames, network, workers, storage and the browser's state. `testing.ts` is the fake platform for unit tests. |
| `testhook/` | The hook `window.__sunshine` that the scenario harness reads (`contract.ts`, `install.ts`). |
| `data/` | The request scheduler with NETW-4's limits, windows, timeouts, retries and pauses (`scheduler.ts`); online and offline (`connectivity.ts`); elevation tiles (`elevation.ts`); map tiles (`maptiles.ts`); the Photon client (`photon.ts`); settings and kept state (`settings-format.ts`, `settings.ts`); saved places and answers (`places-format.ts`, `places.ts`); the tiles' addresses (`tile-url.ts`). |
| `engine/` | The workers' jobs and protocol (`compute-api.ts`, `compute-worker.ts`, `compute-client.ts`); the crosshair's altitude, horizon, periods and strip (`point-altitude.ts`, `point.ts`); the overlay's days, steps, kept days and reuse (`overlay-engine.ts`); the debug box's numbers (`stats.ts`); the agreement check (`agreement.ts`); the works of the timing tests (`works*.ts`). |
| `state/` | Pages, dialogs and history (`router.ts`); the camera and its motions (`camera.ts`); the selected time and day (`selection.ts`); location (`location.ts`); search (`search.ts`); the screen wake lock (`wake-lock.ts`). |
| `ui/` | One component per element: `look/` (tokens, type, fonts, icons, buttons, dialogs, switches, sliders), `map/` (map view, gestures, keys, crosshair, overlay, sun line, position dot), `chrome/` (the floating elements, their layout, notices, debug box), `panel/` (information panel, chips, dialogs, time tape, details), `pages/` (Settings, Custom resolution, About, licences, Search). `App.tsx` is the shell. |
| `app/` | The app's services (`context.ts`) and the order in which they are built (`compose.ts`). |
| `main.ts`, `worker.ts` | The page's entry (it creates the platform, composes the app and mounts it) and the workers' entry. |

The tests are beside their modules (`*.test.ts`); the scenario harness, the step definitions,
the case runner and the self-test are under `web/tests/`, the check scripts under `web/scripts/`
(`web/README.md`, "What is where").

### The seam

Every effect that a test must control goes through one object, `Platform`
(`web/src/platform/types.ts`), which `createPlatform()` in `src/main.ts` builds once:

| Member | What it gives |
| --- | --- |
| `clock` | The time (`now`), timers (`setTimeout`-like, cancellable), `animate` for motions, and a stopwatch for the app's own durations. |
| `busy` | `begin(label)` and `during(label, promise)`: the app's own work is counted, so that "idle" can be decided. |
| `frames` | The next animation frame. |
| `net` | `fetch` of bytes, text or JSON, with an abort signal; no other code calls `fetch`. |
| `workers` | The number of cores and the start of a compute worker. |
| `kv`, `db` | `localStorage` and IndexedDB, each able to say that it is not available. |
| `env` | The window's size and insets, the language, the theme, reduced motion, text size, visibility, online state, position, wake lock and history. |
| `seed` | Only when the scenario harness opened the page: what the scenario set before the launch. |

Two clocks implement `clock`. A page opened by a user gets the system clock. A page opened by
the scenario harness (which sets `window.__sunshineHarness` before any script) gets the simulated
clock S of `openspec/STEPS.md` section 5: nothing in the future happens by itself; the harness
moves S with the hook's `advance`, which stops at every instant that has something due, at a
request that starts and at the instant a simulated answer is due, and `settle` says whether the
page is idle and names what is still busy. Every wait, age, window and timeout of the app runs on
`clock`, so it runs on S under test (QA-6); only the app's own work takes real time.

What the seam keeps out: no file outside `src/platform/` names `window`, `globalThis`, `self`,
`navigator`, `fetch`, timers, animation frames, `Date.now`, `performance`, `localStorage`,
`indexedDB`, `caches`, `Math.random`, `Intl` or `new Worker`, with these exceptions: `Intl` in
`core/time.ts`; `new Worker` in `src/main.ts`, which starts the workers; `self` and `performance`
in `src/worker.ts`, the workers' entry, which times their own work. `document` is used only in
`ui/` and `src/main.ts`, so `core/` and the workers use neither the DOM nor `Intl` (apart from
`core/time.ts`). The boundary check enforces it line by line. The workers only compute: they
never fetch, never read the app's clock and never set a timer; the main thread fetches and
transfers the bytes.

The hook `window.__sunshine` (`src/testhook/`) exists only with the harness's seed. It gives the
harness the camera, the frames drawn with their tiles, the computations, the readable states of
`openspec/STEPS.md` 4.6, the works of the timing tests and the clock's controls. The readable
states and icon names are rendered only under the hook's switch; the test ids are always there
(LOOK-6).

## The Android app

### The stack in ten lines

1. One activity in Kotlin 2.5 with Jetpack Compose and Material 3 (BOM 2026.12.00), for Android
   10 (API level 29) and newer, compiled against 37.2 and targeting 37; Gradle 9.9.4 with AGP
   9.5.3, always called through `node android/scripts/run.mjs`.
2. One build type is built, tested and delivered: `release`, signed with the debug key, not
   minified (ANDROID-1); the unit tests, the JVM run and the emulator run all test that code.
   Application id `com.sunshine.app`, name `Sunshine`, version 0.1.0.
3. Four Gradle modules: `:core` (the calculations, pure Kotlin, no Android), `:applib` (the
   app's code), `:app` (manifest, resources and identity, and the test source sets that start
   the suites) and `:harness` (the test harness; the APK holds none of it).
4. The map is our own renderer on a Compose `Canvas`: the 256 px raster tiles, the overlay, the
   crosshair, the sun line and the position dot. No map library (design D1).
5. The calculations are our own code in `android/core/`. Elevation tiles are decoded by the
   platform's `BitmapFactory`, bit for bit equal to the test data (spike S3); the case runner
   uses the same code on the JVM and on the emulator.
6. HTTP through OkHttp 5.5.1 (its cache off) under the app's own scheduler, which holds the
   limits, windows, timeouts, retries and pauses of NETW-4 to NETW-9.
7. Settings in `SharedPreferences` (read before the first frame); saved places, answers, recent
   entries, regions and the index of stored tiles in the platform's SQLite; tiles as files in internal storage
   that is not backed up (PRIVACY-3 backs up the settings only).
8. Region downloads are WorkManager 2.12.0 work, run as a data-sync foreground job with its
   notification; positions come from the platform's `LocationManager`, not from Google Play
   services (ANDROID-3).
9. Tests: JUnit 4 unit tests; our own Gherkin runner, which runs the scenarios of
   `openspec/specs/` on the JVM under Robolectric 4.18.1 and on emulators, one instrumentation
   a scenario (on `main` the emulator's run is the test report, QA-3; in a pull request the
   emulator runs the device scenarios and the JVM run gives the other results,
   `openspec/STEPS.md` 4.8); the cases on both; ktlint 1.8.0
   and the boundary check; Android Lint and Licensee.
10. CI on GitHub Actions: the fast jobs on every push; on `main` also two JVM
    shards, 13 emulator shards, the self-test in 5 parts, the timing job, the other profiles,
    the device cases and the report; a pull request that touches Android runs the two JVM
    shards, the device scenarios in 10 emulator shards, the timing job, the other profiles, the
    device cases and the report over both runs, and the emulator's self-test only when the
    harness changes (DX-4, change `test-tiers`); the job `android-targeted` runs one rule,
    scenario, capability or case, or what failed, by hand (DX-2, `android/README.md`).

### The module map

The app's layers, from the bottom; a file imports only from its own layer and from those before
it in this table. The boundary check (`android/scripts/check-boundaries.mjs`, part of `run.mjs
style`, which holds the exact table) fails on any other import, on `android.*` in `core`, and on
any of the platform's doors outside `platform/`. The full table, with each module's owner and
interface, is design D3 and D4. `applib/…` stands for `android/applib/src/main/kotlin`.

| Folder | What is there |
| --- | --- |
| `android/core/src/main/kotlin/sunshine/core/` | Pure calculations, no Android, no clock, no I/O: Web Mercator, limits, distances and LV95 (`Earth.kt`); coordinate formats and their lenient parsing (`Coords.kt`, `CoordsParse.kt`); time zones, days, steps and the chips' formats (`Time.kt`); the sun (`Sun.kt`); Terrarium decoding (`Terrarium.kt`); terrain tiles, fallbacks and altitude (`Terrain.kt`); the horizon (`Horizon.kt`); a point's state, sun periods and day steps (`Sunshine.kt`); the overlay grid and cells (`Overlay.kt`); Photon's answers, merging and the saved places' matching (`Search.kt`); the recent entries of search (`Recent.kt`); a region's tiles and estimate (`Regions.kt`); the shared types (`Types.kt`). |
| `applib/…/sunshine/app/testhook/` | `TestHook` (what the app reports to a harness), `TestIds` (the test ids of STEPS 10.2), `SunshineSemantics` (the readable states of STEPS 10.3 as semantics properties). |
| `applib/…/sunshine/app/platform/` | The seam (below): `Platform` and one file per part, each with its interface and its real implementation (`OkHttpEngine`, `AndroidConnectivity`, `AndroidLocation`, `WorkManagerWork`, `PlatformDecoder`, …). |
| `applib/…/sunshine/app/data/` | The request scheduler (`Scheduler.kt`); online and offline (`Connectivity.kt`); the stored tiles and their index (`TileStore.kt`); elevation tiles (`ElevationStore.kt`); map tiles (`MapTiles.kt`); the Photon client (`Photon.kt`); settings (`Settings.kt`, `SettingsFormat.kt`); saved places and answers (`Places.kt`); the regions' records (`Regions.kt`); the services' life cycle (`AppService.kt`). |
| `applib/…/sunshine/app/engine/` | Jobs on the compute threads (`Compute.kt`); the crosshair's altitude, horizon, periods and strip (`PointAltitude.kt`, `Point.kt`); the overlay's steps, days, kept days and reuse (`OverlayEngine.kt`); the agreement check (`Agreement.kt`); the debug box's numbers (`Stats.kt`); the works of the timing tests (`Works.kt`); a region's download (`RegionDownloader.kt`); the engines' inputs (`Inputs.kt`, `Overrides.kt`). |
| `applib/…/sunshine/app/state/` | Pages, dialogs, back and the saved state (`Router.kt`, `Saved.kt`); the camera and its motions (`CameraState.kt`, `StartView.kt`); the selected time and day (`Selection.kt`); location (`LocationState.kt`); search (`SearchState.kt`); offline regions (`RegionsState.kt`); keep screen on (`KeepScreenOn.kt`). |
| `applib/…/sunshine/app/ui/` | `look/` (palette, type, motions, symbols, hatching, theme, buttons, controls, dialogs, notices, pages), `map/` (map view, tile layer, gestures, crosshair, overlay layer, sun line, position dot), `chrome/` (the floating elements and their layout, location button, notices, status card, attribution, hint, debug box), `panel/` (information panel, chips, pickers, badge, headline, strip, time tape, details), `pages/` (Settings, Custom resolution, Storage, About, Licences, Search, Offline maps); `MainActivity.kt` and `App.kt`, the shell. |
| `applib/…/sunshine/app/work/` | The download's worker and its notification (`DownloadWorker.kt`, `DownloadNotification.kt`). |
| `applib/…/sunshine/app/` | `SunshineApplication` (builds the platform, then the graph) and `AppGraph` (every service of the app, in the order in which they are built). Nothing of the app lives outside the graph: no `object` with state, no `ViewModel`. |
| `android/app/` | No Kotlin of the app: the manifest (identity, permissions, the activity, WorkManager's service of the type `dataSync`, the backup rules), resources and the launcher icon. |

The unit tests are beside their modules (`*/src/test/`). The harness is `android/harness/`
(design D6): the simulated clock, the world, the runner, the step definitions, the case runner,
the report writer and the self-test's stub; the JVM's suites and device are in
`android/app/src/test/`. On the emulator the runner is the driver in its own APK
(`android/driver/`, change `emulator-driver`): a self-instrumenting test APK outside the app's
process that holds the world, the clock and the scenario, and drives the app's agent build. The
agent (`android/agent/`) is the agent build's part in the app's process; the harness reaches the
app only through its `side/` interfaces. The scenarios on the emulator therefore test the app
through the platform's real process life: a process that ends, a permission taken back, an
update, a restart of the device (`android/README.md`, "What is where").

### The seam

Every effect that a test must control goes through one object, `Platform`
(`android/applib/src/main/kotlin/sunshine/app/platform/Platform.kt`), which
`SunshineApplication` builds once and `AppGraph` holds:

| Member | What it gives |
| --- | --- |
| `clock` | The time, the zone (as at the start or the last return, CLOCK-1), cancellable timers that fire on the main thread, and a stopwatch for the app's own durations. |
| `tasks` | Work off the main thread on a compute pool and an I/O pool, posts to the main thread, and the busy count with its labels, so that "idle" can be decided; a job that blocks for a tile is not busy. |
| `ambient` | The frame ticker of the motions that never end (the location button's pulse). |
| `http` | Requests with their events (connected, first byte, progress, done, failed); no other code opens a connection. |
| `connectivity` | Online (the default network has validated internet), metered, and their changes. |
| `storage` | The app's folders, preferences and databases; whole writes (temporary file, sync, rename), reads and deletes. |
| `location` | The access granted, the permission dialog, the location switch, and positions (at most one a second). |
| `work` | The download's background work, and whether storage is low. |
| `device` | Reduced motion, a screen reader, keep screen on, opening addresses and the system's settings, notifications. |
| `decoder`, `cores` | The elevation tiles' decoder; the processors that the computations may use. |
| `hook` | What the app reports to a harness; null in use. |

Two implementations exist. The delivered app builds `RealPlatform`. A scenario run starts the
harness's application instead (`HarnessApplication`: by Robolectric's configuration on the JVM,
in the agent build on the emulator, as `AgentApplication`), whose platform gives the
simulated clock S of `openspec/STEPS.md` section 5, the simulated servers, storage that can
fail, and the hook; the other parts are the real ones, over Robolectric's model of the platform
on the JVM and over the device's own on the emulator, where only connectivity is simulated at
the seam (design D5.2, D9 gap 2). Every wait, age, window and timeout of the app runs on
`clock`, so it runs on S under test (QA-6); only the app's own work takes real time. On the JVM the harness
ends "the process" by dropping the graph and building it again (design D3, D9 gap 1); on the
emulator the platform ends the app's own process.

What the seam keeps out: no file outside `platform/` reads the time or the zone, starts a thread
or a timer, uses coroutines' dispatchers or `delay`, names OkHttp, `java.net`, `android.net`,
`android.location`, preferences, databases or the app's folders, starts another activity, draws
a random number or reads the device's locale; `androidx.work` is allowed in `work/` too. The
APK holds no code of the harness: only the overridable factory, the hook's interface and the
semantics properties (`node android/scripts/apk.mjs` checks it).

## The iOS app

### The stack in ten lines

1. A native app, `com.sunshine.app`, for iPhone and iPad from iOS 26, in Swift 6 language mode. No
   package comes from outside. The one bundled library is libwebp 1.6.0, vendored as source.
2. Nearly all code is a portable Swift package (`ios/Package.swift`) that builds and runs its
   tests on Linux. Only the views and the real platform parts need Apple's frameworks; they are a
   second package (`ios/Apple/Package.swift`). XcodeGen makes the project from `ios/project.yml`.
3. The views are SwiftUI. Three parts are UIKit: the app's and the scene's delegates, the map view
   and the time tape. Every text, state and layout that a view shows comes from a model in the
   portable package.
4. The map is our own renderer: one Core Animation layer a tile, the overlay, the sun line, the
   crosshair and the position dot in layers above. No map library, not MapKit (D1).
5. The calculations are our own code in `SunshineCore`. Elevation tiles are decoded by the
   vendored libwebp, so Linux and the iPhone decode with the same code.
6. HTTP is an ephemeral `URLSession` with its cache off, under the app's own scheduler, which
   holds the limits, windows, timeouts, retries and pauses of NETW-4 to NETW-9.
7. Settings are in `UserDefaults`. The last view and two states of the map screen are in a file
   of their own that no backup takes. Saved places, answers, recent entries, regions and tiles are
   in SQLite databases, not backed up either.
8. A region download goes on in the background as a `BGContinuedProcessingTask`. Positions come
   from Core Location.
9. Tests: unit tests in Swift Testing, on Linux; our own Gherkin runner, which runs the
   scenarios of `openspec/specs/` on the simulator (the test report, QA-3) and, as a fast check
   that is no evidence, on a model of the device on Linux; the cases on both.
10. CI on GitHub Actions: six Linux jobs on every push. For `main` and for pull requests that
    touch iOS (the job `plan`, DX-4) also the scenarios on the model, the build on macOS and the
    simulator's jobs, all of them each time. `ios-targeted` runs one rule, scenario, capability or
    case, or what failed, by hand (DX-2, `ios/README.md`).

### The module map

The app's layers, from the bottom. A file imports only from its own layer and from those before it
in this table. Two rules are narrower: `SunshinePresentation` does not use `SunshineData` or
`SunshineEngine`, and `SunshineUI` names only `SunshineCore` and `SunshinePresentation`. The
boundary check (`ios/scripts/check-boundaries.mjs`, part of `run.mjs style`, which holds the exact
table) fails on any other import and on any door of the platform outside the seam. The full table,
with each module's owner and interface, is design D3 and D4.

| Folder | What is there |
| --- | --- |
| `ios/Sources/SunshineCore/` | Pure calculations, no clock, no I/O: Web Mercator, limits, distances and LV95 (`Earth.swift`); coordinate formats and their lenient parsing (`Coords.swift`, `CoordsParse.swift`); time zones, days, steps and the chips' formats (`Time.swift`); the sun (`Sun.swift`); Terrarium decoding (`Terrarium.swift`); terrain tiles, fallbacks and altitude (`Terrain.swift`); the horizon (`Horizon.swift`); a point's state, sun periods and day steps (`Sunshine.swift`); the overlay grid and cells (`Overlay.swift`); Photon's answers, merging and the saved places' matching (`Search.swift`); the recent entries (`Recent.swift`); a region's tiles and estimate (`Regions.swift`); the shared types (`Types.swift`). |
| `ios/Sources/SunshinePlatform/` | The seam (below): `Platform` and one file per part. The parts that need no Apple framework have their real implementation here: threads (`ThreadTasks.swift`), timers (`TimerQueue.swift`), SQLite (`SQLiteDatabase.swift`). `Testing.swift` is the fake platform of the unit tests. |
| `ios/Sources/SunshineData/` | The request scheduler (`Scheduler.swift`); online and offline (`Connectivity.swift`); the stored tiles (`TileStore.swift`); elevation tiles (`ElevationStore.swift`); map tiles (`MapTiles.swift`); the Photon client (`Photon.swift`); settings (`Settings.swift`, `SettingsFormat.swift`); saved places, answers and recent entries (`Places.swift`); the regions' records (`Regions.swift`); the app's name and version (`Identity.swift`). |
| `ios/Sources/SunshineEngine/` | Jobs on the compute threads (`Compute.swift`); the crosshair's altitude, horizon, periods and strip (`PointAltitude.swift`, `Point.swift`); the overlay's steps, days, kept days and reuse (`OverlayEngine.swift`, `OverlayDay.swift`); the agreement check (`Agreement.swift`); the debug box's numbers (`Stats.swift`); the works of the timing tests (`Works.swift`); a region's download (`RegionDownloader.swift`). |
| `ios/Sources/SunshineState/` | Pages, dialogs, back and the saved state (`Router.swift`, `Saved.swift`); the camera and the gestures of map and tape (`Camera.swift`, `MapGestures.swift`, `TapeGestures.swift`); the selected time and day (`Selection.swift`); location (`LocationState.swift`); search (`SearchState.swift`); offline regions (`RegionsState.swift`); the start view, keep screen on, the tiles of a view. |
| `ios/Sources/SunshinePresentation/` | One model for each part of the screen, with the texts, the test ids and the states that the views show: `Look/` (palette, type, motions, symbols, hatching), `Map/`, `Chrome/` (the floating elements and their layout), `Panel/`, `Dialogs/`, `Settings/`, `Search/`, `OfflineMaps/`. |
| `ios/Sources/SunshineApp/` | `AppGraph` (every service of the app, in the order in which they are built), `AppHost` (the one graph of the process, whatever iOS does with its scene), `Wiring` and `Restoration`. Nothing of the app lives outside the graph: no global, no static state. |
| `ios/Apple/Sources/SunshineUI/` | The views, in the same folders as the models. |
| `ios/Apple/Sources/SunshineApple/` | The real platform: the device's clock, HTTP, connectivity, storage, location, background work, system services, and the scene's controller and activity. |
| `ios/App/` | `main.swift`: the two delegates. The delivered app and the harness's app share it; the compile condition `HARNESS` stands only here. Beside it the resources, the privacy manifest and the icon. |

The unit tests are in `ios/Tests/<module>Tests/`, those of the Apple package in
`ios/Apple/Tests/`. The harness (design D6) has four parts. The driver
(`ios/Sources/SunshineHarness/`, started by `sunshine-test`) holds the world, the clock, the
steps, the case runner and the report, outside the app. The agent
(`ios/Sources/SunshineAgent/`, `ios/Apple/Sources/SunshineAgentApple/`) is the part in the app's
process, only in the harness's own app. Hands (`ios/Hands/`) is an XCUITest that touches the
screen as a user does. The model (`ModelDevice`) stands in for the simulator on Linux.

### The seam

Every effect that a test must control goes through one object, `Platform`
(`ios/Sources/SunshinePlatform/Platform.swift`), which the app's delegate builds once and
`AppGraph` holds:

| Member | What it gives |
| --- | --- |
| `clock` | The time, the zone (as at the start or the last return, CLOCK-1), cancellable timers that fire on the main thread, the motions, and the display's frames. |
| `tasks` | Work off the main thread on the compute threads (two lanes, `selected` and `background`) and on one I/O thread a database, posts to the main thread, and the busy count with its labels, so that "idle" can be decided. |
| `http` | Requests with their events; no other code opens a connection. |
| `connectivity` | Whether the network has a path, and its changes. |
| `storage` | The settings, the device-only values, the databases, the free space. |
| `location` | The access granted, the permission dialog, the location switch, and positions (at most one a second). |
| `background` | The download's continued-processing task. |
| `system` | Reduced motion, a screen reader, keep screen on, opening addresses and the app's page in Settings. |
| `hook` | What the app reports to a harness; nil in the delivered app. |

Two builders exist. The delivered app builds `Platform.device()`. The harness's app builds the
simulated platform of `SunshineAgent`: the simulated clock S of `openspec/STEPS.md` section 5, the
simulated servers, storage that can fail, and the hook. Every wait, age, window and timeout of the
app runs on `clock`, so it runs on S under test (QA-6); only the app's own work takes real time.
What the simulated platform replaces on the simulator, and what that leaves unproved, is in
[`ios/README.md`](../ios/README.md), "What the simulator cannot show".

What the seam keeps out: no code above it reads the time or the zone, starts a thread or a timer,
uses Swift's `Task`, `async` or an actor, names `URLSession`, SQLite, files, `UserDefaults`, Core
Location or `UIApplication`, draws a random number or reads the device's locale. The delivered app
holds no code of the harness (`ios/scripts/app.mjs` checks it on every build).

## Decisions a user could notice (GEN-3)

Each row is a detail the spec leaves to the agent, or a reading of a gap (GEN-6) that changes
what a user sees. The rows are the website's decisions; the columns Android and iOS say how each
app follows them, or how it differs and why (the apps' designs, D8: the decisions bind an app
where the platform does not differ). "D8" and "D9" are the sections of the website's design,
"A-D8" and "A-D9" those of Android's, "I-D8" and "I-D9" those of iOS's; "pkg" is a work package,
of `web-app` in the first four columns, of `android-app` and `ios-app` in the last two. "A12" and
"I7" are rows of the two tables below this one. The gaps that go to the product owner are also in
the generation reports ([website](generation/web-report.md),
[Android](generation/android-report.md), [iOS](generation/ios-report.md)).

| # | Decision (website) | Rule | Source | Android | iOS |
| --- | --- | --- | --- | --- | --- |
| 1 | The version is `0.2.0`; About shows `Sunshine 0.2.0`. | CFG-3 | D8 1 | Differs: `0.1.0`, `versionCode` 100 (ANDROID-1: Android's first generation); About shows `Sunshine 0.1.0`. A-D8 1. | Differs: `0.1.0`, build 100 (iOS's first generation); About shows `Sunshine 0.1.0`. I-D8 1. |
| 2 | Layout: **compact** when the window is narrower than 600 pt and taller than wide, otherwise **wide**. Margins to the safe area and between floating elements 8 pt. Wide: the controls in a left column and the information panel in a right column, each at most 344 pt wide and at least 8 pt from the crosshair's clear box (its box plus 24 pt on each side). A window lower than 400 pt is "very low". | VIEW-10, VIEW-11 | D8 2 | Follows, in dp (`ChromeMetrics`). The safe area is the system bars and the cutout: the map draws under them (edge to edge, A-D8 5). | Follows, in pt. The safe area is the system's: the map draws under the status bar, the Dynamic Island and the home indicator. Where text or window leave too little room, see I18 and I38. |
| 3 | A position is fresh for 30 s. | POS-4 | D8 3 | Follows. | Follows. A position counts as old at once when the app leaves the foreground. |
| 4 | The search waits 300 ms after the last keystroke. | FIND-2 | D8 4 | Follows. | Follows. |
| 5 | Two results of the same name within 300 m are one. | FIND-4 | D8 5 | Follows. | Follows. |
| 6 | Motions: a move of the camera to a place 300 ms, a zoom step (double tap, wheel notch, `+`, `-`) 200 ms, a fling of the map or the tape at most 500 ms; with reduced motion each happens at once. The camera is at rest 200 ms after its last move. | LOOK-4, VIEW-8 | D8 6 | Follows. Reduced motion is the system's animator duration scale 0 ("Remove animations"). | Follows, but the tape's fling, which slows down as the platform's lists do (I17). Reduced motion is the system's Reduce Motion. |
| 7 | A second tap within 250 ms and 24 pt of the first is a double tap; a single tap acts when that window has passed. | VIEW-6, SITE-4 | D8 7 | Follows: the app's own detector, not the platform's 300 ms (A-D8 10). A two-finger tap zooms out (pkg 21). | Follows: the app's own detector. A two-finger tap zooms out (I4). |
| 8 | The date dialog is the app's own: a heading with month and year, buttons to the month before and after, a `Year` list of the years 2000 to 2100, a grid of day buttons, and `OK` and `Cancel`; days outside 2000-01-01 to 2100-12-31 are disabled. The clock dialog is the app's own, with two lists, hours `00` to `23` and minutes `00` to `59`, and `OK` and `Cancel`. | INFO-4, SITE-4 | D8 8 | Differs: Material 3's date picker in its calendar form (years 2000 to 2100) and time picker as a 24-hour dial with its keyboard form, `OK` and `Cancel`, in the device's own font (A-D8 2, ANDROID-3, LOOK-2). | Differs: the system's graphical calendar and wheels (I3). |
| 9 | `Open-source licences` opens a dialog with the list, not a page. | CFG-3, VIEW-1 | D8 9 | Follows. | Follows; the dialog has a `Close` button. |
| 10 | Keyboard and assistive actions: the map is a focusable `Map` (`role="application"`) with `Zoom in` (`+`), `Zoom out` (`-`) and panning with the arrow keys; the time tape is a slider `Timeline` whose value text is the selected time, with `Earlier` (Left) and `Later` (Right). Each element names its keys in its accessible description. | LOOK-5, SITE-4 | D8 10 | Differs: no keys of its own. The map is a node `Map` with the actions `Zoom in`, `Zoom out`, `Pan north`, `Pan south`, `Pan west`, `Pan east` (a quarter of the view); the tape is a slider `Timeline` with `Earlier` and `Later` (pkgs 21, 23). | Differs: no keys of its own. The map is one element `Map` with the actions `Zoom in` and `Zoom out`; it has no action for panning. The tape is an adjustable element `Timeline` with `Earlier` and `Later` (pkgs 22, 24). |
| 11 | The overlay's cells lie on a lattice fixed to the world at the view's zoom; the hatching of unknown cells is 2 pt of Hatch in every 8 pt at 45°, the same on the map, in the legend and on the tape's strip. | OVL-3, LOOK-3 | D8 11 | Follows. | Follows. |
| 12 | The two marks `′` and `″` of coordinates are drawn from Noto Sans, bundled as a face of the same family for these two characters only: Atkinson Hyperlegible Next has no glyph for them. Reported as a contradiction of the spec with the font. | LOOK-2, EARTH-5 | D8 13, D9 gap 1 | Follows: the marks are a Noto Sans face inside the bundled family (`applib/src/main/res/font/`). | Follows: `NotoSansMarks.ttf`, a face with these two characters only. |
| 13 | The calculation workers: half the cores the browser reports, 1 to 3. | SITE-3 | D8 14 | Differs: compute threads are the cores less one, at least 1; the background day uses at most half of them, at least 1 (`engine/Compute.kt`). | Differs: compute threads are the cores less one, at least 1; the background day uses at most half of them. |
| 14 | Texts the spec gives only by their meaning: the first-run hint is a card labelled `Getting started`; an overlay step that could not be computed shows `Sun and shade could not be computed.`; the legend is labelled `Legend`; a failed load of the licence notices shows `The licence notices could not be loaded.`; the panel is the region `Sun information`; the dialogs are titled `Select date` and `Select time`, the month buttons `Previous month` and `Next month`. | GEN-3, STATE-1 | D8 12 (each element's owner) | Follows; the date dialog's month buttons are Material 3's own. | Follows for the hint, the legend, the panel, the dialogs' titles and the licence notices. It has no `Sun and shade could not be computed.`: a step always completes, and cells without elevation are Unknown. The month buttons are the system calendar's. |
| 15 | The debug box's lines, in CFG-4's groups and order: `Horizon`, `Sun periods`, `Overlay`, `Whole day` (whole ms, tenths below 10 ms); `Overlay tiles` and `Horizon tiles` as `network <n>, storage <n>, memory <n>, unavailable <n>`, `Memory: <x.x> MiB in <n> elevation tiles` (only elevation tiles held in memory count); `Steps ready` (`<n> of <n>`), `Cell and step`, `Area and zoom`, `Reused cells` (%), `Kept days`; `Agreement`. While the box is cut to fewer lines, the lines without a value yet give way first; with room, CFG-4's order holds. | CFG-4, VIEW-11 | pkgs 20, 29, 33 | Follows (pkg 29); a line that gives way stays in the semantics tree without a size. | Follows for groups and order. Three lines differ: `Memory: <x.x> MiB of elevation tiles` without a count, `Horizon: <ms>, of it <ms> on tiles` (the time in which a thread waited for a tile), and `none yet` for a value that does not exist (pkg 30). |
| 16 | The crosshair's altitude is fetched (its zoom-12 elevation tile) also while the details are collapsed. | INFO-1, NETW-3 | pkg 30 | Follows; the altitude is also fetched while the crosshair moves (pkg 35). | Follows; also while the crosshair moves. |
| 17 | The state badge may show `Sun` or `Shade` before the headline's periods are ready: the app first traces the horizon in the sun's direction alone. Elevation tiles are requested in the order: altitude, the state in the sun's direction, the whole horizon, the overlay. | LIGHT-1, INFO-7 | pkg 34 | Follows (pkgs 20, 35, 39). | Follows. |
| 18 | On a day without daylight (polar night) the whole horizon is not computed; the strip and periods follow the sun, which is down all day. | SKY-4, LIGHT-2 | fix p36 | Follows (pkg 19). | Follows. |
| 19 | The time tape hides an hour label that would be cut by the tape's edge; its tick stays. | LOOK-5, VIEW-11 | pkg 31 | Follows. | Follows. |
| 20 | Panel at large text: the date, time and `Now` chips stay 48 pt targets whose padding does not grow with the text; the location button is 48 pt at 100 % text and 64 pt at 200 %; the headline flows after the badge and wraps under it; the panel's side margins are 12 pt at 100 % and 8 pt at 200 %. | LOOK-5, INFO-8, SITE-6 | pkg 31 | Differs in detail: each chip is at least 48 × 48 dp and its label wraps; the chips' row wraps onto more rows and keeps its full height also in a low panel (pkg 40); the location button stays 48 dp; the panel's padding is 12 dp at every text size; the headline flows after the badge. | Differs in detail: the chips wrap onto more rows and are at least 48 pt high; the panel's padding is 12 pt at every text size; the headline stands beside the badge, or under it where it does not fit. |
| 21 | The slowed notice shows while a request has been held back by a 10 s or 60 min window of NETW-4 for 2 s or longer; the concurrency limits and a server's pause do not show it. | STATE-2, NETW-4 | D9 gap 6 | Website only: STATE-2 gives the slowed notice to the website; Android has none. | Website only. |
| 22 | A server answering 429 or 503 with a `Retry-After` that the page can read is paused until the time it gives; a 429 without one pauses it for 5 s, a 503 without one does not pause it. A cross-origin `Retry-After` is readable only where the server exposes it, so on the web it is mostly absent. | NETW-9 | D9 gap 7 | Follows; on Android `Retry-After` can always be read. | Follows; `Retry-After` can always be read. |
| 23 | A failed map tile is Fog until its retry succeeds, also where a tile of a lower zoom is loaded: no stand-in is drawn. | NETW-6, VIEW-6 | D9 gap 4 | Follows for a failed or unpublished tile. A tile still loading may show the nearest held tile of up to 4 lower zooms, enlarged (VIEW-6, pkg 21). | Follows for a failed or unpublished tile. A tile still loading may show an enlarged tile of a lower zoom, like Android. |
| 24 | Raw and decoded tiles are kept in memory while the page lives, each within a bound, the least recently used first out: raw elevation tiles up to 128 MiB, 256 map tiles beyond those the view needs, 128 decoded elevation tiles in each worker and 16 for the altitude. Across visits only the browser's HTTP cache keeps them. | NETW-5 | D9 gap 5 | Differs: 128 decoded elevation tiles (96 MiB) and 128 map images beyond the view in memory; kept overlay days at most 64 MiB and 32 days. Tiles are also stored on the device (`tiles.db` and files, KEEP-2, KEEP-4, A-D9 gap 6), so a later launch uses them. | Differs: 256 decoded elevation tiles (256 MiB), for the overlay's day of a large iPad window up to 672 (672 MiB), and 32 MiB of map tiles with 64 decoded pictures beyond the view in memory; kept overlay days as I19 says. Tiles are also stored on the device (KEEP-2, KEEP-4), so a later launch uses them. |
| 25 | Location switched off on the device reaches the website as "position unavailable", with its notice. | POS-2, POS-3 | D9 gap 9 | Differs: the app sees the switch: a tap with access while location is off shows the switched-off notice, whose `Settings` opens the location settings (POS-2, POS-3). | Differs: a tap while location is off shows the switched-off notice. Its `Settings` opens the app's page in Settings, because iOS lets an app open no other page (APPLE-2). |
| 26 | `robots.txt` lies in the site's folder; on a project page of GitHub Pages it is not at the host's root, so it applies only where the host serves it there. The page carries `noindex, nofollow` in any case. | SITE-1 | D7 | Website only. | Website only. |
| 27 | The `Start at` choices are listed as `Last view`, `My location`, `Alps overview` (CFG-1's order; VIEW-9 lists another). | CFG-1 | findings (writers) | Follows. | Follows. |
| 28 | A position that arrives while the location button waits makes the button ready but does not move the map. | POS-1 | findings (writers) | Follows. | Follows. |
| 29 | `No places found` is not shown while a request runs, nor online below 3 characters. An empty answer replaces the saved matches shown. | FIND-3, FIND-4 | findings (writers) | Follows (pkg 24). | Follows. |
| 30 | Below zoom 11 the previous overlay is removed at once. | OVL-2, OVL-6 | findings (writers) | Follows. | Follows, also during a gesture. |
| 31 | `Keep screen on` holds only while the map screen is shown and visible: not while a page that replaces it (Settings, Search, Custom resolution) is open. | CFG-2 | findings (writers) | Follows: the window's keep-screen-on flag, only while the map screen is in front (A-D8 12). | Follows; a dialog over the map keeps the screen on. |
| 32 | Each attribution line in About is one link. | CFG-3 | findings (writers) | Follows. | Follows. |
| 33 | The map's focus ring is drawn above the map's layers. | SITE-4 | pkg 34 | Website only: the map takes no keyboard focus on Android (decision 10). | Website only: the map takes no keyboard focus. |
| 34 | A search result's area is shown at the largest zoom, fractional, at which it fits the whole map view, without padding. A decimal coordinate typed with `°` is recognised. | FIND-7, FIND-6 | findings (checkers c6) | Follows; coordinates are read leniently (lower case, letters before the number, `°` on decimals, `−` as minus; pkg 16). | Follows; whole degrees count as coordinates too. |
| 35 | A stored last view at a zoom the map does not have (such as 25) is invalid: the app starts at the Alps overview. A last known position of the device from before the launch shows no dot. | VIEW-9, POS-4 | findings (writers) | Follows; the device's last known position is never used (pkg 28). | Follows for the zoom. A stored latitude beyond the map's edge opens at the nearest latitude the map has (EARTH-2). For the first position see I10. |
| 36 | The website writes no timing records of its own beyond the debug box: the timing records of the manual checks (BUDGET-2 to BUDGET-4, BUDGET-7) are the browser's own performance recording (Chromium's DevTools Performance panel, Safari's Web Inspector Timelines), which names the website's functions through the source maps of the build. How to run the checks: `web/README.md`, "The manual checks". | BUDGET-2, CFG-4 | review fix (R7) | Differs: the app writes no timing records of its own (no trace sections; the delivered build is not profileable). Frames and the times from an input to a frame come from the platform's tools: a Perfetto system trace, `adb shell dumpsys gfxinfo com.sunshine.app framestats`, a screen recording with the taps shown; with the debug box's lines (`android/README.md`, "The manual checks"). Durations inside the app that the debug box does not give cannot be read on a phone (the Android report, section 6). | Differs like Android: no timing records of its own. The manual checks use the debug box, Instruments and a screen recording (`ios/README.md`, "The manual checks"). |
| 37 | The attribution button is an information symbol in the row of the location button, always shown, named `Map information`, with `aria-expanded`. "Shown" for its toggle is what the user sees: a tap opens the card while it is collapsed, hidden for lack of room or standing behind the first-run hint, and closes it while it is on the screen. From the first tap on, no gesture and no time collapses the card. `Got it` collapses it. | VIEW-13, VIEW-12, LOOK-5 | change `web-0-13` W1 | Open: decided by Android's change for draft 0.13. | Follows. The row's place is in I18. |
| 38 | The legend stands in the attribution card below the two attribution lines, swatches 24 pt with the rows side by side where they fit; the first-run hint does not carry it. The legend is inside the card's element `#attribution`, so the card shows more than SRC-2's "exactly" two lines: a contradiction of SRC-2 with VIEW-13, reported (design of `web-0-13`, Gaps). The status card holds only the overlay's notice. | VIEW-13, OVL-5 | change `web-0-13` W2 | Open: decided by Android's change for draft 0.13. | Follows. |
| 39 | The sun line is two ninths of the map's shorter side long, cut before the controls as before. | INFO-10 | change `web-0-13` W3 | Open: decided by Android's change for draft 0.13. | Follows. The sun's symbol is 20 pt and stays 4 pt clear of the controls. |
| 40 | Recent entries: the heading `Recent`, then the entries as buttons like results; a recorded place keeps what its entry showed (title, second line, position, area), so it shows the same after its saved place was removed; text with only white space counts as an empty field and shows them. A recorded text is compared ignoring letter case only (not accents). Choosing a recent text gives the focus back to the field. They are kept in the site's localStorage (`sunshine.recent`) and removed by `Clear saved places` only together with the saved places and answers. | FIND-8, FIND-2, CFG-2 | change `web-0-13` W4 | Open: decided by Android's change for draft 0.13. | Follows, with Android's A24: letter case only, not accents; a place is the same when it is the same map object; choosing a recent place records it again at the top. Stored beside the saved places, not backed up. |

### Android's own decisions

Decisions that only the Android app takes, or that the table above does not cover. "A-D8" and
"A-D9" are the sections of Android's design; "pkg" is the work package of `android-app` that took
the decision. The rules' sense is the spec's; each row is a detail it leaves open.

| # | Decision | Rule | Source |
| --- | --- | --- | --- |
| A1 | Dialogs, switches, sliders and the progress bar are Material 3's, coloured by LOOK-1's tokens; the app does not take the wallpaper's colours (no dynamic colour). A control that cannot be used has its text in Ink at 66 %. The system bars' icons are always dark. | LOOK-1, ANDROID-3 | A-D8 3, pkg 18 |
| A2 | Back closes a dialog, else leaves a page for the one before it, else, on the map, ends the activity, so that the next start is a launch. One back leaves Search also while its keyboard is shown. Predictive back is on, with the platform's animation. | VIEW-2, ANDROID-3 | A-D8 4, pkgs 10, 18 |
| A3 | Edge to edge: the map draws under the system bars and the cutout; the floating elements keep clear of them by the insets plus the margins of decision 2. | VIEW-10 | A-D8 5 |
| A4 | A page comes in from the side it belongs to (deeper from the right) while the old one fades, in 200 ms; with reduced motion at once. | LOOK-4 | pkg 18 |
| A5 | The notification permission (Android 13 and newer) is asked at a tap on `Download visible area`, at each such tap while it is not granted, never at the start; the download starts at once and does not wait for the answer. Android 10 to 12 ask nothing. | REG-5, ANDROID-2 | A-D8 6, pkgs 31, 40 |
| A6 | Location is asked with both precisions in one request, so that the platform offers precise and approximate. Positions come every second from the platform's fused provider at high accuracy on Android 12 and newer where the device has it, with precise or approximate access (with approximate access the platform makes the positions coarse); otherwise from GPS and the network with precise access, from the network only with approximate access. `Settings` in the refused and the approximate notice opens the app's page in the system settings, in the switched-off notice the location settings. | POS-2, POS-5, ANDROID-2 | A-D8 7, pkg 28 |
| A7 | The download notification: title `Downloading offline map`, text the percentage, a progress bar, channel `Offline downloads` of low importance without sound, ongoing; a tap opens `Offline maps`. One notification for all regions in work, updated at most about 4 times a second. | REG-5, ANDROID-3 | A-D8 8, pkgs 30, 38 |
| A8 | Text follows the font scale up to 200 %, with the non-linear scaling of Android 14 and newer; layouts are in dp, text in sp. The clock dialog's buttons wrap at 200 %. | LOOK-5, ANDROID-3 | A-D8 9, pkg 36 |
| A9 | No splash of our own: the platform's start window shows the launcher icon on Fog; the first frame is the map screen in its loading state. | STATE-1 | A-D8 11 |
| A10 | The launcher icon is a placeholder: a sun over a ridge, adaptive, in the palette's colours. | ANDROID-1 | A-D8 13 |
| A11 | `Open-source licences` lists every library in the APK, from Licensee's report, with its licence text, and the fonts and the data sources. | SRC-2 | A-D8 14 |
| A12 | The map takes one or two fingers: two fingers only zoom (no rotation, no tilt), a two-finger tap zooms out by one level. A tile still loading may show the nearest held tile of up to 4 lower zooms. The crosshair is 24 dp with Ink arms of 2 dp, a Paper edge and a gap of 3 dp at its centre. | VIEW-6 | pkg 21 |
| A13 | `Overlay opacity` takes effect when its slider is let go; custom resolution values when the page is left (lost if the activity ends before). | CFG-1, OVL-5 | pkg 22 |
| A14 | The attribution card counts its 5 s from its showing. | VIEW-12 | pkg 26 |
| A15 | A request while offline fails at once without being sent. A failed map tile is asked again after 1, 2, 4 s and so on, doubling without a cap, and when the network returns, at least 1 s after its last request. | NETW-8 | pkg 17 |
| A16 | Saved places match words split at any non-letter, with `ß` read as `ss` and `ø` as `o`. | FIND-5 | pkg 16 |
| A17 | A region holds the area's map tiles and the elevation tiles at z14 with a margin of 1.5 km, z12 with 6 km, z11 with 25 km and z10 with 150 km, and z13 with 1.5 km (always, for TERR-2's fall-back); map tiles are fetched first, then elevation tiles, and regions in the order they were added. | REG-3, REG-4 | A-D9 gap 5, pkgs 16, 30 |
| A18 | Stored tiles are files written whole with an index in SQLite; a file without a row or a row without a file is dropped at the start, and the index is rebuilt from the files if it cannot be opened. | KEEP-2, KEEP-4, REG-7 | A-D9 gap 6 |
| A19 | A region's delete button is named `Delete region`; its dialog has no title, only `Delete the offline region <name>?`. | REG-6 | pkg 31 |
| A20 | The selected step of the overlay is computed first on all compute threads, the day's other steps on the background threads; the agreement check compares 64 cells. | OVL-7, CFG-4 | pkg 27 |
| A21 | Only the settings follow the platform's backup and a transfer to a new device: the settings of CFG-1 with the custom resolution and the debug switches. The last view, whether the details are expanded and whether the first-run hint was dismissed persist on the device only (a preferences file of their own that the backup rules leave out), because the last view can show where the user is (PRIN-5, PRIVACY-2) and PRIVACY-3 lets only the settings follow the backup. A restored or transferred app has no last view (it starts as VIEW-9 says for none), collapsed details and the hint shown; a last view stored with the settings by an earlier version is not read. | PRIVACY-3, STATE-4, PRIN-5 | review fix (A-R3) |
| A22 | Draft 0.13 (change `android-0-13`). The attribution button is always shown, an information symbol named `Map information`. A tap closes the attribution card where it is on the screen and opens it everywhere else, also while it is expanded at launch but the first-run hint stands in its place or it hid for lack of room. A card the button opened stays open until the next tap and stands in the hint's place; when room runs short it scrolls like any top card, then the status card hides and after it the debug box, and it scrolls in the room left. | VIEW-11, VIEW-13 | android-0-13 E1, E2 |
| A23 | The legend (`Shade` with its Shade swatch, `Unknown` with the hatching, labelled `Legend`) stands under the two attribution lines in the attribution card, with the overlay `Off` too; the first-run hint shows the attribution lines without the legend. The status card shows only while `Sun & shade` has a notice. | VIEW-13, OVL-5, VIEW-12 | android-0-13 E3 |
| A24 | Recent entries: the heading `Recent` in Slate, semibold; each entry at least 48 dp. A field of spaces alone counts as empty and shows them. A text is the same as a recorded one when both are equal in lower case (no folding of accents); a place, when it is the same map object; the entry keeps what it showed when first recorded. Choosing a recent place records it again at the top; choosing a recent text keeps the keyboard. They are stored in `places.db` (table `recent`) beside the saved places, out of the backup. | FIND-8, KEEP-1, PRIVACY-3 | android-0-13 E5 |

### iOS's own decisions

Decisions that only the iOS app takes, or that the first table does not cover. "I-D8" and "I-D9"
are the sections of iOS's design; "pkg" is the work package of `ios-app` that took the decision.
Where iOS does as Android, the row names Android's row.

| # | Decision | Rule | Source |
| --- | --- | --- | --- |
| I1 | The app is `Sunshine`, bundle id `com.sunshine.app`, version 0.1.0, build 100. The icon is a placeholder: a disc of Sun with an Ink edge on Fog. | APPLE-1 | I-D8 1, 16 |
| I2 | A page slides in from the right. The back button or a swipe from the left edge leaves it. A dialog comes from the bottom as a sheet, and stands as a centred card, at most 480 pt wide, in a window at least 600 pt wide, so also on a phone held sideways. Its buttons, a tap outside or a swipe down on its handle dismiss it. In a low window its content scrolls and its buttons stay in view. Pages, dialogs and the details take 250 ms, with Reduce Motion no time. | VIEW-1, VIEW-2, LOOK-4 | I-D8 2, pkg 18 |
| I3 | The date dialog is the system's graphical calendar, from 2000-01-01 to 2100-12-31, week from Monday. The clock dialog is the system's wheels in 24-hour form. Both have the app's own title, `Cancel` and `OK`. | INFO-4 | I-D8 3, pkg 24 |
| I4 | The map's gestures are the app's own: one finger pans, two zoom, a two-finger tap zooms out by one level, nothing rotates or tilts. A finger that leaves the map slower than 150 pt/s stops it there. A touch longer than 500 ms is no tap. | VIEW-6 | I-D8 4, pkg 22 |
| I5 | No haptics, no sounds, no notifications. | APPLE-3 | I-D8 5 |
| I6 | Links open in the default browser. | SRC-2 | I-D8 6 |
| I7 | The app counts as offline when the device has no network path, when a request finds no connection, or when two of the three servers are silent and none has answered since. From then on, while the app is in front, it sends one request every 4 s for something that waits: a map tile in view, a missing elevation tile, or on `Search` the text. The servers that have something waiting take turns, first the one that failed last, and so do the tiles. So a server that is down does not keep the app offline while another works. When the internet returns, the next request shows it; where one server stays down, it can take the turn of the others: 8 s, on `Search` 12 s. The 4 s do not grow with the failures, because the return has to show within 5 s; once it has, the waits of NETW-8 hold again. Nothing is asked for without a network path, in the background, or on a page where nothing waits for the internet: `Settings`, `Custom resolution`, and `Offline maps` without a waiting region. The first answer of any server, or a new network path, ends it. | STATE-2, NETW-6, NETW-8 | I-D8 7, pkg 17, review ir3, last review |
| I8 | When iOS ends the app in the background, the next start restores the page, an open dialog with the date or time picked in it, the camera, the selected time, `Sun & shade` and the page's area. It does not restore scroll positions, the search text, custom values not yet saved, or a wait for a position. The launch's attribution card stays collapsed on such a return. After the user closes the app, the next start is a launch. Where iOS takes only the window away and the app goes on running, for example for a download, the return shows it as it was, with the search text too. | VIEW-4, APPLE-3 | I-D8 8, spike S4, pkg 33, review ir3 |
| I9 | A download asks iOS for a continued-processing task at the tap and at each start or return with work left. iOS shows it with the title `Downloading offline map` and `<p> %`, `Waiting for network` or `Waiting for storage`. If iOS refuses, the download pauses in the background and the list says `Paused · open Sunshine to continue`. | REG-5, APPLE-3 | I-D8 9, pkg 31 |
| I10 | Location is asked for While Using only; the heading is not used. The notice for approximate access is `Approximate location only. Allow precise location for your exact position.`, without a `Settings` button. A location switched off on the device counts as missing access. After a refusal in iOS's dialog the notice comes at the next tap, not at once. The first position that iOS repeats from before the request is ignored; with approximate access one up to 20 min old is accepted, because iOS then gives a new one only rarely. | POS-1 to POS-5, APPLE-2 | I-D8 10, pkg 29 |
| I11 | The device's backup holds the settings only, as A21. The last view, the details' state and the dismissed hint are in a file of their own outside the backup. | PRIVACY-3, STATE-4 | I-D8 11, pkgs 19, 23 |
| I12 | Text follows the system's text size up to the largest accessibility size, 310 %. | LOOK-5 | I-D8 12 |
| I13 | On an iPad the app takes every window size and orientation. It has one window. | VIEW-10 | I-D8 13, pkg 33 |
| I14 | The search field's keyboard has a `Search` key, which only hides the keyboard. Autocorrection and automatic capitals are off. | FIND-2 | I-D8 14, pkg 25 |
| I15 | At a memory warning the app drops the tiles in memory and every kept overlay day except the shown one. | BUDGET-6, OVL-8 | I-D8 15, pkg 28 |
| I16 | The app is in English whatever the device's language, the calendar's names too. | PRIN-7 | I-D8 17 |
| I17 | The time tape is 60 pt an hour. A slow release or a tap goes to a step at once. A flung tape slows down as `UIScrollView` does (each millisecond leaves 0.998 of the speed): it runs on for about half of what it would make in a second, in up to 4 s, and stops with a step under the needle, or where the day ends. A touch stops it. `Later` and `Earlier` go to the next step in that direction. | INFO-5 | pkg 24, last review |
| I18 | Places of the floating elements. Narrow window: the attribution button at the left and the location button at the right, both just above the panel. Wide window: both at the foot of the controls' column, or over the panel where large text needs the column. A notice stands above these buttons; without room it takes their place and the buttons go above it. A card without room scrolls down to 96 pt, then hides; an attribution card that the user opened scrolls down to 48 pt. The panel scrolls inside. What large text changes in small and low windows is in I38. | VIEW-10, VIEW-11 | pkgs 26, 33 |
| I19 | The overlay keeps the shown day and four more whatever their size, and more while all kept days are at most 32 days and 64 MiB. | OVL-8, BUDGET-6 | pkg 28 |
| I20 | A move of the map reuses the overlay's cells while the sun shifts by at most 0.12°. The overlay's day pauses while the camera moves. `Off` and then `Sun & shade` tries unknown cells again. | OVL-7, OVL-9, VIEW-8 | pkg 28, early review |
| I21 | `Computing sun and shade …` also shows while the map moves and part of the view has no overlay yet. | OVL-6 | pkg 28 |
| I22 | The strip and the sun periods keep the steps they know while a horizon that lacked tiles is computed again; the other steps read `not computed`. With `Sun & shade` from zoom 11 the progress shown is the overlay's ready steps, otherwise the strip's. | INFO-2, INFO-6 | pkg 27 |
| I23 | The badge `Unknown` has the hatching, with Fog behind its text. | LOOK-3, INFO-7 | pkg 27 |
| I24 | A date that a zone skips (Apia, 2011-12-30) gives the next day at the same time. The last sun period ends at `00:00` where a clock change skips midnight. The time chip does not mark a change of offset that falls exactly on the start of the day (Beirut, 2025-03-30). The date chip gains or loses its year at New Year while the app is open. | INFO-3, INFO-8, CLOCK-3 | pkgs 14, 24, 27, early review |
| I25 | A location notice stays 8 s, and as long as it is needed with a screen reader. A sideways swipe, VoiceOver's `Dismiss` or a tap on its `Settings` removes it, and so does the user who changes in the Settings app what it speaks of, as soon as iOS reports that. The dot is 20 pt with a 2 pt edge; its accuracy circle has the dot's colour at 20 %. | POS-3, POS-4 | pkg 29 |
| I26 | `Offline · showing saved places` also shows with an empty field and with coordinates typed. The attribution of the search also stands under a result from coordinates. | FIND-3, FIND-6 | pkg 25 |
| I27 | `Overlay opacity` takes effect at every stop of its slider, unlike A13. Custom values take effect when the page is left, as A13; a custom choice reads `2 pt, 5 min`. `Clear browsed tiles` is disabled while a region downloads. The two `Clear` messages vanish when Settings opens again. | CFG-1, CFG-2 | pkg 23 |
| I28 | `Offline maps` always shows its heading `Regions`, with `No offline regions yet` under it once the list is read and empty. The line of the download button and the storage used read `…` until they are known. A size is given with one decimal below 10 km (`5.3 × 11 km`). The deletion's dialog is named `Delete region`, as A19. | REG-3, REG-6 | pkg 32 |
| I29 | A region holds the tiles that A17 lists, in A17's order. Elevation tiles go ahead while a map tile is failing. A failed tile waits 5 s before the next request, then twice as long each time, up to 5 min. Free space below 500 MiB counts as low; the app reads it again every 5 s, and `Waiting for storage` goes before `Waiting for network`. In the background without internet the download asks for one tile after 5 s, then after twice as long, up to 5 min. | REG-4, REG-5 | pkg 31 |
| I30 | Tiles are stored in one SQLite database with their bodies, not as files (unlike A18). | KEEP-2, KEEP-4 | pkg 17 |
| I31 | As Android: the crosshair (A12), the 5 s of the attribution card (A14), requests while offline and a failed map tile's waits (A15), the words of saved places (A16), 64 cells of the agreement check (A20). The agreement check gives no result below 50 compared cells. | VIEW-6, VIEW-12, NETW-8, FIND-5, CFG-4 | pkgs 16, 17, 22, 26, 30 |
| I32 | The panel's button for the details is named `Show details` for a screen reader, with the value `Expanded` or `Collapsed`. | LOOK-5, INFO-1 | pkg 24 |
| I33 | A damaged database is removed and made anew at the start, or at the next start where the damage shows only while the app runs. With the database of the tiles its regions are gone, and `Offline maps` lists none; with that of the places, the saved places and recent entries. A failure that may pass (a locked device, a full disk) removes nothing. | STATE-4, KEEP-1 | review ir3 |
| I34 | With VoiceOver, the two-finger Z does what the back arrow does, and in a dialog what `Cancel` does. When a page or a dialog has opened, the focus goes to its first element, on `Search` to the field. When it has closed, the focus returns to the control that opened it; after a deleted region it goes to the page's first element. | LOOK-5, VIEW-2 | pkg 39 |
| I35 | VoiceOver reads a line with links as a whole, then each link. A status message waits for what VoiceOver is saying; one that comes while a page or a dialog opens or closes is read once that stands, and is not cut off. Read out: the notices of the map (offline, overlay, location) and of the search, `No places found`, `Added to the list below.` and what the two `Clear` buttons did, or that `Clear browsed tiles` is not available. The status of a region is not. | LOOK-5 | pkg 39 |
| I36 | The debug box is set in 12 pt, the least that LOOK-2 allows, with 3 pt over and under its lines, so that the latest horizon's tile counts still stand between the first-run hint and the crosshair of a 6.1-inch iPhone. A line without room is neither drawn nor read out; VoiceOver has only what is on the screen, and the same holds for a card that hides (VIEW-11). At the largest text the first-run hint hides like any top card; `Map information` then opens the attribution card in its place. | VIEW-11, VIEW-12, CFG-4, LOOK-5 | simulator round 8 |
| I37 | Every request carries `Accept-Language: *`, whatever the languages of the device. So the search names places as Photon does without a preference, the same on every iPhone, and no server learns the user's languages. | NETW-7, PRIN-7, PRIVACY-2 | last review |
| I38 | The largest text sizes in small and low windows, such as 310 % on a phone held sideways. First the distances between the controls shrink, and the pill, the toggle and the offline notice may stand closer to the crosshair than the 24 pt of decision 2. Where that is not enough, no control covers another and everything can be reached by scrolling, in this order: the offline notice scrolls inside, down to 72 pt; on a narrow window it goes under the crosshair, just above the panel (so does an attribution card that the user opened), and the two buttons stand above it, beside the crosshair; the panel gets as low as 48 pt; the search pill scrolls inside; the toggle scrolls inside. The location notice scrolls inside too where it would cover the crosshair or a control. Where the panel's room is less than its chips and one line need, the chips scroll with the rest: an exception to INFO-3, whose row of chips then would leave no room for anything else. Only on the smallest iPhone the pill and the toggle themselves may reach the crosshair at the largest size, and with its display zoomed (320 × 568 pt) they cover it. At 100 % nothing of this happens in any window. | LOOK-5, VIEW-11, INFO-3, STATE-2 | review 3 |
| I39 | A tap that stops a map still moving after a fling also centres the map on the tapped point, like any other tap: VIEW-6 names no exception. On the time tape such a touch only stops it (I17). | VIEW-6 | review 3 |
