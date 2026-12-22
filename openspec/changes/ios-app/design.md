# Design: the iPhone and iPad app of Sunshine

Written by the architect (helper i00) on 22 December 2026, from spec draft 0.14, for implementers
with fresh contexts. The briefs in `packages/` say who builds what; this file says how the parts
fit. Where this design and `spec/SPEC.md` differ, the spec applies (GEN-1).

## Context

- The run works on a 4-core Linux machine in a cloud session. It has Swift 6.4.4
  (`/opt/swift-6.4.4`), Node 22 and no Mac. GitHub's macOS runners (3 cores, 7 GB, at most 5 jobs
  at once, one simulator each) are the only place where the app is built and where a simulator
  runs; the orchestrator pushes and reads their results (`docs/generation/ios-preparation.md`,
  which holds the measured facts and the product owner's answers: both bind this design).
- iOS has 994 behaviour scenarios (7089 steps, 1023 launch steps; 25 are timing scenarios), 185
  case scenarios of 96 cases and 39 manual checks. 214 steps of `openspec/STEPS.md` name iOS; 198
  of them are used by an iOS scenario, and all 214 get a definition (gap G12).
- One start of the app through XCUITest costs 9 to 14 s, a tap from outside 0.4 s, a fresh screen
  inside the running app 0.05 s. So the app's process is kept, and each scenario gets a fresh app
  graph, store and screen in it; only the scenarios that observe the process start it anew (58
  use steps 42, 54, 58 to 61, 209 or 219; 14 more need launch arguments, steps 48 and 49).
- An implementer cannot run a simulator. Whatever a package can check must be checkable on
  Linux; what only macOS shows costs a CI round of 10 to 30 min through the orchestrator. The
  design therefore keeps the Apple-only code thin and gives every scenario that needs no pixels
  and no measured layout a second way to run, on Linux, against a model of the screen (D6.4).
- Measured for this design on the Linux machine (`/tmp/i00`, 22 December):

  | What | Result |
  | --- | --- |
  | libwebp 1.6.0 (`src/dec`, `dsp`, `utils`, `enc`, `sharpyuv`) as a C target of a Swift package | Builds in 5 s (release, 4 cores); the binary with decoder and encoder is 2.1 MB. |
  | Decoding the pinned tile `12/2137/1445` with it | 2.6 ms; pixel (237, 454) is `#823800`, as case `ref-42-interlaken` pins it. |
  | Lossless encoding of a noisy 512 × 512 px tile, and the round trip | 150 ms with the default method; the decoded pixels equal the input. |
  | libwebp as the Swift package `SDWebImage/libwebp-Xcode` 1.6.0 | Fetches and compiles, fails to link on Linux (`pow`, `log10`: no `-lm`). |
  | Swift Testing, `Synchronization.Mutex`, `Observation` (`@Observable`) and `@MainActor` on Linux | Work; a small package builds and tests in 5 to 8 s, a filtered rerun takes 0.9 s. |
  | Foundation's time zones on Linux | `Europe/Zurich` and `Australia/Lord_Howe` give the right offsets and transitions (the system's zoneinfo). |
  | SQLite | 3.45.1 with headers is installed (`pkg-config sqlite3`). |
  | `swift format` | Part of the toolchain (6.4.4). |
  | Current releases (git tags, 22 December 2026) | libwebp 1.6.0, XcodeGen 2.49.1, SwiftLint 0.65.1, SwiftFormat 0.64.8, MapLibre Native's distribution 7.1.0. |
  | iOS scenarios that use a step of pixels, measured layout or the installed app (101, 119, 124 to 131, 133 to 137, 140, 183, 221, 226 to 230, 235, 239, 250, 263) | 122 of 994; the other 872 can run against the model on Linux. |

## Goals / Non-Goals

**Goals**

- Every iOS scenario and case runs as an automated test on the simulator in CI, as written, and
  the merged report is complete (QA-3); the run on Linux is the fast loop and decides nothing.
- One code base for the calculations, used by the app, the case runner and the timing tests on
  Linux and on the device, bit for bit the same decoder (QA-4, TERR-1).
- Packages that at most 4 implementers build in parallel without sharing a file, each with a
  check it can run on Linux.
- A pull request's iOS jobs aim at 20 min of wall clock (DX-3); the fast jobs stay under 5 min.

**Non-Goals**

- No code for the website or Android, and no reading of theirs (GEN-7).
- No signing, no device build, no App Store work (answer 2 of the preparation).
- No dark appearance, no other language, no notification (spec 1.2, REG-5).

## Decisions

### D1 Stack

Every version is pinned in the repository; `ios/README.md` lists them, and the files that pin
them are trust-critical (QA-8, D7.6).

| Part | Choice | Pinned by | Alternatives considered |
| --- | --- | --- | --- |
| Language | Swift, language mode 6 (complete concurrency checking). Toolchain 6.4.4 on Linux; on macOS the Swift of Xcode 27.1. | `ios/.swift-version`, `ios/.xcode-version`, `// swift-tools-version` of both packages | Language mode 5 (the probe needed it for speed of writing; the app's own code is written for 6 from the start, so the compiler finds data races that no test would). Spike S5 reads Xcode 27.1's Swift version: if it is older than 6.4, both tools versions and the Linux toolchain go down to it. |
| SDK and lowest version | Xcode 27.1 with the iOS 27 SDK; deployment target iOS 26.0; iPhone and iPad; all orientations (APPLE-1). The scenarios run on the iOS 27 simulator, one smaller job on iOS 26. | `ios/project.yml` | Xcode 26: Apple asks for the iOS 27 SDK from April 2027 (preparation). |
| UI | SwiftUI for the floating elements, the panel, the pages and every sheet. UIKit for three things only: the app and scene delegates (launch, return, scene restoration, the window that the harness replaces), the map view and the time tape. The last two take raw touches and carry their own accessibility, so that their gesture timing runs on the app's clock and not on UIKit's (D5.5). | – | SwiftUI alone: its gesture recognisers and `@SceneStorage` run on timers and rules the app cannot drive or read (STEPS 4.6 items 1, 15, 16). UIKit alone: three times the view code, written blind on Linux. |
| Map | Our own renderer: one `CALayer` per 256 px raster tile under one `UIView`, the overlay as one layer with nearest-neighbour magnification, the crosshair, sun line and dot as shape layers above. No map library. | – | MapLibre Native 7.1.0: a Metal view whose camera animations, tile retries, tile cache and HTTP stack run on its own clock and threads; NETW-4 to NETW-9, VIEW-8 and STEPS 4.6 items 1 and 9 (every frame with its camera, tiles and pixels) would each need to defeat a library feature, and it adds 20 MB and the heaviest licence notice. A raster map that is always north-up and flat needs none of it. MapKit: cannot show OpenTopoMap alone without Apple's base map rules and attribution, and the same clock problem. The website and Android took the same decision (overview, stack lines 4). |
| Elevation tiles | libwebp 1.6.0, its sources vendored under `ios/Vendor/libwebp/` and built as the C target `CWebP` (decoder and, for the harness's synthetic terrain, the lossless encoder). `SunshineCore` decodes with `WebPDecodeRGBInto`: no colour management, no premultiplied alpha, no resampling. The app, the case runner and the timing tests call the same function on Linux and on iOS. | `ios/Vendor/libwebp/VENDOR.json` (tag, commit, the SHA-256 of every file), checked by `node ios/scripts/vendor-libwebp.mjs --check` | ImageIO: converts colours and premultiplies, and does not exist on Linux, so the case runner would use another decoder than the app (QA-4). `libwebp-Xcode` as a package dependency: a wrapper around a submodule at another host, and it does not link on Linux as it is (measured). The delivered app must not hold the encoder: `CWebP` has two products, `CWebPDecoder` (dec, dsp's decoder files, utils) and `CWebPEncoder` (the rest); only the harness links the second, and `app.mjs` checks the delivered binary for `WebPEncode`. |
| Storage | SQLite as the system gives it (iOS's own; `libsqlite3-dev` on Linux, 3.45), through the system-library target `CSQLite`. Settings in `UserDefaults`. | the SDK; CI installs the Linux package where the image lacks it | Files with an index of our own: Android needed a repair pass for files without rows (overview A18); one transaction for a tile and its claims gives KEEP-2 for free. Core Data or SwiftData: do not exist on Linux. GRDB: a dependency for what 300 lines do. |
| HTTP | `URLSession` (ephemeral, no cache, no cookies) under the app's own scheduler; its timeouts are backstops (NETW-6). | – | – |
| Project | XcodeGen 2.49.1 writes `ios/Sunshine.xcodeproj` from `ios/project.yml` in CI; the project is not committed. | `ios/tools.json` (the release's address and SHA-256; `run.mjs setup` on macOS downloads and checks it) | A committed `project.pbxproj`: parallel packages would conflict in a file nobody can merge by hand. Tuist: a larger tool for the same result. A package alone: `xcodebuild` builds no app bundle and no UI test target from one. |
| Format and lint | `swift format` of the pinned toolchain (`format --in-place`, `lint --strict`) with `ios/.swift-format`, run on Linux only so that one version decides; the boundary check (D3) for everything a formatter cannot see. | `ios/.swift-version`, `ios/.swift-format` | SwiftLint 0.65.1 and SwiftFormat 0.64.8: each a second binary to install and pin on Linux for rules we do not need. |
| Licence notices | `ios/licences/manifest.json` names every bundled work (libwebp with its `COPYING` and `PATENTS`, the two fonts, the symbols) with its licence file; `node ios/scripts/notices.mjs` writes `ios/App/Resources/licences.json`, which `Open-source licences` shows (CFG-3), and `--check` fails when the file is stale, when `ios/Vendor/` holds a folder the manifest lacks, or when a `Package.resolved` names a package (there is none). | the manifest | A licence plugin: there are no package dependencies to read. |
| Fonts and icons | Atkinson Hyperlegible Next and Mono (variable TTF, OFL 1.1) and the two marks `′` `″` from Noto Sans (overview decision 12), in `ios/App/Resources/Fonts/`; Material Symbols Rounded as the SVG files of the symbols used, in the asset catalogue as template images (LOOK-2). Downloaded once by package 18 from the projects' own repositories on GitHub, with their SHA-256 in the licence manifest; not copied from `web/` or `android/` (GEN-7). | the manifest | The symbols as a font: 10 MB for 20 icons. SF Symbols: not the symbols LOOK-2 names. |
| Unit tests | Swift Testing through `swift test` on Linux; XCTest only where Xcode needs it (the UI test target, the Apple package's tests). | the toolchain | – |
| Scripts | Node 22 (the root's pin): `ios/scripts/run.mjs` is the one entry to every iOS command, on Linux and on macOS (DX-1). | root `package.json`, `.node-version` | Shell scripts: two dialects (GNU, BSD) for one job. |
| CLI parsing, JSON, PNG and BMP, sockets | Our own small code (Foundation's `JSONSerialization` for JSON). No Swift package from outside anywhere, so there is no `Package.resolved` to trust. | – | swift-argument-parser, swift-nio: pins and notices for little. |

Identity: name `Sunshine`, bundle identifier `com.sunshine.app`, version `0.1.0`, build `100`
(D8 row 1). `Info.plist`, written by XcodeGen from `project.yml`: `NSLocationWhenInUseUsageDescription`
with APPLE-2's text and no other location key (step 204); `BGTaskSchedulerPermittedIdentifiers`
`com.sunshine.app.download.*` with `UIBackgroundModes: [processing]`;
`UIApplicationSceneManifest` with one scene configuration and multiple scenes off;
`UIAppFonts`; every orientation on both idioms; `UIRequiresFullScreen` absent (iPad windows);
`ITSAppUsesNonExemptEncryption: false`; a launch screen of plain Fog. `PrivacyInfo.xcprivacy`
declares no tracking and the reasons for `UserDefaults`, file timestamps and free disk space.

### D2 Layout of `ios/` and the commands

```
ios/
  README.md  .swift-version  .xcode-version  .swift-format  tools.json  project.yml
  Package.swift                 package "Sunshine": builds on Linux and macOS, no platform code
  Vendor/libwebp/               the vendored sources and VENDOR.json
  Sources/
    CWebPDecoder/ CWebPEncoder/ thin targets over Vendor/libwebp (module maps, the file lists)
    CSQLite/                    system library target
    SunshineCore/               the calculations (D4.1)
    SunshinePlatform/           the seam's protocols, value types, the thread pools, SQLite wrapper (D5)
    SunshineData/               scheduler, tiles, places, settings, regions' records (D4.2)
    SunshineEngine/             compute jobs, point, overlay, downloads, works (D4.3)
    SunshineState/              router, camera and gestures, selection, location, search, regions (D4.4)
    SunshinePresentation/       what each screen shows: the element models (D4.5)
    SunshineApp/                AppGraph, launch and return (D4.6)
    SunshineAgent/              test builds only: the simulated platform, the hook, the app's side of the link, the stub (D6)
    SunshineHarness/            the driver: features, runner, world, steps, devices, cases, report (D6)
    sunshine-test/              the executable of every test program (cases, scenarios, selftest, timing)
  Tests/<Module>Tests/          Swift Testing, beside each module
  Apple/
    Package.swift               package "SunshineApple", iOS 26 only, depends on ".."
    Sources/SunshineUI/         the SwiftUI views, the map view, the time tape (D4.7)
    Sources/SunshineApple/      the real platform: URLSession, Core Location, scenes, background task (D5.7)
    Sources/SunshineAgentApple/ test builds only: window reset, capture, accessibility, the location wrapper
    Tests/SunshineAppleTests/   XCTest on the simulator (the real HTTP engine against a loopback server)
  App/                          the app target: main.swift, Resources/ (fonts, licences.json), Assets.xcassets, PrivacyInfo.xcprivacy
  Hands/                        the UI test target: one XCUITest that serves the driver's commands (D6.3)
  harness/                      selftest/*.feature, weights.json, simulators.json, ios26.txt, gallery.json
  licences/                     manifest.json and the licence texts
  scripts/                      run.mjs, check-boundaries.mjs, vendor-libwebp.mjs, notices.mjs, features.mjs,
                                shards.mjs, simulator.mjs, app.mjs, verify-model-report.mjs, ci-rerun.mjs, their tests
  build/  reports/              written by builds and runs; ignored by git
```

Two app targets come from the same sources (`project.yml`): `Sunshine`, the delivered app, which
links `SunshineApp`, `SunshineUI` and `SunshineApple`; and `SunshineHarnessApp`, the same with
`SunshineAgent` and `SunshineAgentApple` added, the compilation condition `HARNESS` in `App/main.swift`
alone, and the same bundle identifier, name, version and `Info.plist`. Both are built with the
`Release` settings (optimised, with debug symbols): the scenarios, the cases and the timing
tests on the simulator all test optimised code, as the delivered build is (the Android run tested
its release build type for the same reason). `app.mjs` checks that the delivered binary holds no
symbol of `SunshineAgent`, `SunshineHarness` or `WebPEncode`.

Commands, all `node ios/scripts/run.mjs <command>`; each prints what it runs and writes long output
to `ios/build/logs/`. "Linux" means Linux and macOS; "macOS" needs Xcode 27.1.

| Command | Where | What |
| --- | --- | --- |
| `setup` | Linux; macOS | Checks the toolchain's version against `.swift-version`; checks the vendored sources; on macOS also checks Xcode, fetches XcodeGen and generates the project. |
| `style` (`--fix`) | Linux | The boundary check, `swift format lint --strict`, the notices' and vendor checks. |
| `build` | Linux | `swift build` of the portable package (debug); `--release` for the test program. |
| `unit` (`--module <name>`, `--filter <test>`) | Linux | `swift test`, by module. |
| `cases` (`--case <id>`) | Linux | The case runner, the part `cases`, and the report check with `--only cases`. |
| `selftest` (`--complete`) | Linux | The self-test against the stub on the model device. |
| `scenarios` (`--rule`, `--name`, `--capability`, `--failed <part>`, `--shard i/n`) | Linux | The model run (D6.4). |
| `timing` | Linux | The timing scenarios on the model device: a local reading, no verdict that counts. |
| `app` | macOS | Generates the project, builds both apps and Hands for the simulator, runs `app.mjs`, zips the delivered app. |
| `sim <what>` (`cases`, `selftest`, `scenarios`, `timing`, `devices`, `process`, `gallery`; the same selectors; `--runtime 26`) | macOS | Boots the simulator of `harness/simulators.json`, installs the harness app, starts Hands and runs the driver against them. |
| `run` | macOS | Builds the delivered app, boots a simulator, installs and opens it (DX-1). |
| `verify` | Linux; macOS | Every iOS step of `scripts/verify-local.sh` that the machine can run. |

### D3 Modules, their dependencies and the boundary check

A module imports only the modules left of it in its row. `node ios/scripts/check-boundaries.mjs`
(part of `style`, of the quick check and of CI) reads every `import` and every forbidden name line
by line and fails on anything else; it holds the exact tables, and its tests pin them.

| Module | May import | Never names (the seam, D5) |
| --- | --- | --- |
| `SunshineCore` | `CWebPDecoder`, Foundation for `Data`, math and `JSONSerialization` only | `Date`, `TimeZone`, `Calendar`, `Locale`, any formatter, `String(format:`, `FileManager`, `UserDefaults`, `URLSession`, `ProcessInfo`, `Dispatch*`, `Thread`, `Timer`, `Task`, `async`, `SystemRandomNumberGenerator`, `.random(` |
| `SunshinePlatform` | Core, `CSQLite`, Foundation, `Synchronization` | – (it is the seam) |
| `SunshineData` | Core, Platform | the names above, and `sqlite3_` |
| `SunshineEngine` | Core, Platform, Data | the same |
| `SunshineState` | Core, Platform, Data, Engine, `Observation` | the same |
| `SunshinePresentation` | Core, Platform (types only), State, `Observation` | the same |
| `SunshineApp` | all of the above | the same |
| `SunshineUI` (Apple) | Core (types and formats), Presentation, SwiftUI, UIKit, QuartzCore | State, Engine, Data, Platform's services; `URLSession`, `CLLocationManager`, `UserDefaults`, `FileManager`, `Timer`, `DispatchQueue`, `Task.sleep`, `withAnimation` and `.animation(` outside `Look/Motion.swift`, `UIGestureRecognizer` subclasses outside `Look/Pages.swift` |
| `SunshineApple` (Apple) | Core, Platform, App, UIKit, Core Location, Network, BackgroundTasks | – (the real seam) |
| `SunshineAgent` | Core, Platform, Data, Engine, State, Presentation, App | nothing of `SunshineHarness` |
| `SunshineAgentApple` (Apple) | Agent, Apple, UI, UIKit | – |
| `SunshineHarness` | Core, Platform (types), Agent through `Side` alone, `CWebPEncoder`, Foundation | In `Steps/**`: any app module but Core's value types. Outside `Devices/Model/`: `SunshineApp`, `SunshineState`, `SunshinePresentation`. |

Further rules of the check: no `static var`, no global `var`, no `nonisolated(unsafe)` and no
singleton (`static let shared`) in the app's modules (everything of the app lives in `AppGraph`,
so that a new graph is a new app, D6.5); no `@unchecked Sendable` outside `SunshinePlatform`; no
`print(` in the app's modules; every file under `Apple/` and `App/` that names `HARNESS`,
`SunshineAgent` or `SunshineHarness` is one of `App/main.swift` and `Sources/SunshineAgentApple/**`;
every `accessibilityIdentifier(` takes a `TestID` (no string literal outside `Presentation/TestIDs.swift`).

Threads: `SunshineState`, `SunshinePresentation`, `SunshineApp` and `SunshineUI` are `@MainActor`.
`SunshineData`'s services are called on the main actor and do their slow work through `Tasks`
(D5.2). `SunshineCore` is plain synchronous functions and value types, `Sendable`, called from any
thread. The app uses no `Task`, no `async` function and no actor of its own: Swift's shared
executor cannot be counted or paused, and "idle" (D5.3) must be decidable. The harness may use
`async` freely.

### D4 Interfaces

Package 04 writes every type and member below as a compiling stub; later packages keep the names
and signatures and replace the bodies. Where a package needs more, it adds a member with a
default and reports it (`packages/00-common.md`). Times are `Instant` (milliseconds since the
Unix epoch, `Int64`) and durations are milliseconds (`Int64`) everywhere outside `SunshineCore`'s
astronomy, which uses seconds as `Double`. Sizes on the screen are pt as `Double`.

#### D4.1 `SunshineCore` (one file per line; packages 14, 15, 16, 20)

```swift
// Types.swift
public struct LatLon: Hashable, Sendable, Codable { public var lat, lon: Double }
public struct TileKey: Hashable, Sendable, Codable { public var z, x, y: Int }      // "z/x/y"
public struct Instant: Hashable, Comparable, Sendable, Codable { public var ms: Int64 }
public struct CivilDate: Hashable, Comparable, Sendable, Codable { public var year, month, day: Int }
public struct WallTime: Hashable, Sendable, Codable { public var hour, minute: Int }
public protocol ZoneRules: Sendable {                      // the device's zone, given through the seam
  var id: String { get }
  func offsetSeconds(at: Instant) -> Int
  func transitions(from: Instant, to: Instant) -> [Instant]   // offset changes in [from, to)
}
public struct FixedZone: ZoneRules                          // for tests and cases without a zone
public struct TableZone: ZoneRules                          // a zone as a table of transitions (cases, the harness)

// Earth.swift   EARTH-1 to EARTH-4, EARTH-6
public enum Earth { static let radius = 6_371_000.0; static let refraction = 0.13; static let latitudeLimit = 85.0511287798 }
public func clampToMap(_ p: LatLon) -> LatLon
public func groundMetresPerPt(latitude: Double, mapZoom: Double) -> Double
public func mapTileZoom(forMapZoom z: Double) -> Int                       // min(17, z + 1 rounded half up)
public func worldPt(_ p: LatLon, mapZoom: Double) -> (x: Double, y: Double) // 512 · 2^z wide
public func latLon(worldPtX: Double, y: Double, mapZoom: Double) -> LatLon
public func demPixel(_ p: LatLon, demZoom: Int) -> (x: Double, y: Double)   // TERR-1's pixel centres
public func distanceMetres(_ a: LatLon, _ b: LatLon) -> Double
public func destination(from: LatLon, bearingDegrees: Double, metres: Double) -> LatLon
public func initialBearingDegrees(from: LatLon, to: LatLon) -> Double
public func wgs84ToLV95(_ p: LatLon) -> (east: Double, north: Double)
public func lv95ToWGS84(east: Double, north: Double) -> LatLon
public func isInLV95Area(_ p: LatLon) -> Bool

// Coords.swift, CoordsParse.swift   EARTH-5, FIND-6
public enum CoordinateFormat: String, Sendable, Codable, CaseIterable { case decimal, dms, lv95 }
public func coordinatesText(_ p: LatLon, format: CoordinateFormat) -> String
public struct TypedCoordinates: Sendable { public var position: LatLon; public var title: String }
public func parseCoordinates(_ text: String) -> TypedCoordinates?

// Time.swift   CLOCK-1 to CLOCK-4, INFO-4, INFO-5
public struct Day: Sendable { public var date: CivilDate; public var start, end: Instant }
public func day(of date: CivilDate, in zone: any ZoneRules) -> Day
public func civilDate(of t: Instant, in zone: any ZoneRules) -> CivilDate
public func wallTime(of t: Instant, in zone: any ZoneRules) -> (WallTime, second: Int)
public func resolve(_ date: CivilDate, _ time: WallTime, in zone: any ZoneRules, keeping old: Instant?) -> Instant  // CLOCK-2, INFO-4
public func steps(of day: Day, stepMinutes: Int) -> [Instant]
public func nearestStep(to t: Instant, of day: Day, stepMinutes: Int) -> Instant
public func hourTicks(of day: Day, in zone: any ZoneRules) -> [(Instant, label: String)]
public func dateChipText(_ date: CivilDate, currentYear: Int) -> String
public func timeText(_ t: Instant, in zone: any ZoneRules, offsetIfDiffersFrom ref: Instant?, alwaysOffset: Bool) -> String
public func utcOffsetText(seconds: Int) -> String
public func addDays(_ d: CivilDate, _ n: Int) -> CivilDate;  public func weekday(_ d: CivilDate) -> Int

// Sun.swift   SKY-1 to SKY-4
public struct SunPosition: Sendable { public var azimuth, geometricElevation: Double }  // degrees
public func sunPosition(at t: Instant, _ p: LatLon) -> SunPosition
public func apparentElevation(geometric h: Double) -> Double;  public func upperEdge(geometric h: Double) -> Double
public struct SunEvents: Sendable { public var civilDawn, sunrise, sunset, civilDusk: Instant?; public var dayLengthSeconds: Double }
public func sunEvents(of day: Day, _ p: LatLon) -> SunEvents

// Terrarium.swift, Terrain.swift   TERR-1 to TERR-3, TERR-5's bound
public final class ElevationTile: Sendable { public let key: TileKey; public func height(column: Int, row: Int) -> Float }  // 512 × 512 Float32, exact
public enum DecodeFailure: Error { case notWebP, wrongSize(Int, Int), heightOutOfRange }
public func decodeElevationTile(_ webp: Data, key: TileKey) throws -> ElevationTile     // reads the size from the header before it decodes
public func terrariumHeight(r: UInt8, g: UInt8, b: UInt8) -> Float
public enum TileHeights: Sendable { case tile(ElevationTile), sea, notPublished, unavailable }
public protocol TerrainReader: AnyObject, Sendable {       // given by the engine, by a case, by the harness
  func heights(_ key: TileKey) -> TileHeights              // may block its calling compute thread until the tile is there
  func want(_ keys: [TileKey])                             // a hint: these will be read soon
}
public struct TerrainSampler { public init(_ reader: any TerrainReader); public func height(_ p: LatLon, demZoom: Int) -> Double? }  // bilinear, across borders and the 180° meridian; TERR-2's fall-back
public func altitude(at p: LatLon, _ reader: any TerrainReader) -> Double?;  public func altitudeTiles(at p: LatLon) -> [TileKey]
public func heightBound(at p: LatLon) -> Double

// Horizon.swift   TERR-4, TERR-5
public struct Horizon: Sendable { public var lower: [Float]; public var upper: [Float]?; public var groundHeight: Double }  // 1440 azimuths; upper nil when complete
public struct CancelFlag: Sendable { public var isCancelled: Bool { get } }
public func traceHorizon(at p: LatLon, _ reader: any TerrainReader, towards azimuths: ClosedRange<Double>?, cancel: CancelFlag) -> Horizon?   // nil: no ground height, or cancelled
public func horizonBounds(_ h: Horizon, azimuth: Double) -> (lower: Double, upper: Double)   // between grid azimuths

// Sunshine.swift   LIGHT-1 to LIGHT-3
public enum SunState: UInt8, Sendable, Codable { case sun, shade, unknown }
public func sunState(sun: SunPosition, horizon: Horizon?) -> SunState
public struct SunPeriods: Sendable, Equatable { public var periods: [(start: Instant, end: Instant)] }
public func sunPeriods(of day: Day, at p: LatLon, horizon: Horizon?) -> SunPeriods?     // nil: unknown
public enum StepState: UInt8, Sendable, Codable { case night, sun, shade, unknown, notComputed }
public func isNight(at t: Instant, _ p: LatLon) -> Bool

// Overlay.swift   OVL-3, OVL-4
public struct OverlayGrid: Hashable, Sendable { /* the lattice fixed to the world: map zoom, cell in pt, the cells' index range over a view */ 
  public init(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, cellPt: Double) }
public struct OverlayCells: Sendable { public let grid: OverlayGrid; public let states: [UInt8] }   // SunState per cell, row by row
public func computeOverlay(_ grid: OverlayGrid, sun: SunPosition, _ reader: any TerrainReader, reuse: OverlayCells?, cancel: CancelFlag) -> OverlayCells?
public func overlayTiles(_ grid: OverlayGrid, sun: SunPosition) -> [TileKey]

// Search.swift, Recent.swift, Regions.swift   FIND-2 to FIND-8, NETW-7, EARTH-6, REG-3, REG-4
public struct Place: Hashable, Sendable, Codable { /* osm id, title, line, position, extent */ }
public func photonQuery(text: String, bias: LatLon) -> [(name: String, value: String)]
public func parsePhotonAnswer(_ json: Data) throws -> [Place]
public func mergeAndCap(_ places: [Place]) -> [Place];  public func distanceText(metres: Double) -> String
public func matches(_ place: Place, words: String) -> Bool;  public func normalisedSearchText(_ text: String) -> String
public func zoom(for place: Place, currentZoom: Double, viewPt: (Double, Double)) -> Double        // FIND-7
public struct RegionPlan: Sendable { public var mapTiles: [TileKey]; public var elevationTiles: [TileKey] }
public func regionPlan(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double) -> RegionPlan?  // nil across the 180° meridian
public func regionEstimate(_ plan: RegionPlan, latitude: Double) -> (widthKm: Double, heightKm: Double, minutes: Int)
```

The horizon and the overlay take the algorithms that `spec/notes.md` measured (D10); the notes
bind nothing, the cases decide.

#### D4.2 `SunshineData` (packages 17, 23, 25, 31)

```swift
// Scheduler.swift   NETW-2, NETW-4, NETW-6, NETW-8, NETW-9: every request of the app goes through it
public enum RequestClass: Sendable { case mapTile, elevationTile, regionTile, search }
public struct Answer: Sendable { public var status: Int; public var headers: [String: String]; public var body: Data; public var receivedAt: Instant }
public enum RequestFailure: Error, Sendable { case offline, timeout, network, status(Int), dropped }
@MainActor public final class Scheduler {
  public func request(_ url: String, _ c: RequestClass, headers: [String: String], _ done: @escaping @MainActor (Result<Answer, RequestFailure>) -> Void) -> Cancel
  public func pausedUntil(host: String) -> Instant? }

// Connectivity.swift   STATE-2:  isOnline, onChange (the offline notice, the 5 s of the return)
// TileStore.swift      REG-1, REG-7, KEEP-2, KEEP-4, NETW-5: kept tiles and stored 404s in tiles.sqlite
public enum TileKind: String, Sendable, Codable { case map, elevation }
public struct KeptTile: Sendable { public var body: Data?; public var notPublished: Bool; public var freshUntil: Instant; public var etag, lastModified: String? }
@MainActor public final class TileStore {
  public func read(_ kind: TileKind, _ key: TileKey, _ done: @escaping @MainActor (KeptTile?) -> Void)
  public func keep(_ kind: TileKind, _ key: TileKey, _ answer: Answer, _ done: @escaping @MainActor (Bool) -> Void)
  public func refresh(_ kind: TileKind, _ key: TileKey, sentEtag: String?, sentLastModified: String?, _ answer: Answer)
  public func sizes(_ done: @escaping @MainActor ([TileKind: Int64]) -> Void)
  public func clearBrowsed(_ done: @escaping @MainActor (Bool) -> Void);  public func setLimit(mib: Int)
  public func claim(region: Int64, _ kind: TileKind, _ keys: [TileKey]);  public func release(region: Int64) }
// ElevationStore.swift NETW-3, TERR-2: memory, then TileStore, then Scheduler; one request per tile; gives TerrainReader to the engine
@MainActor public final class ElevationStore { public func reader(for need: NeedID) -> any TerrainReader; public func needChanged(_ need: NeedID); public var counts: TileCounts { get } }
// MapTiles.swift       VIEW-6, NETW-3, NETW-8: images for the tile layer, the retry waits, the stand-ins
@MainActor public final class MapTiles { public func image(_ key: TileKey) -> MapTileImage; public func setVisible(_ keys: [TileKey]); public var onChange: (@MainActor () -> Void)? }
// Photon.swift         FIND-2, NETW-7: one request in progress
// Settings.swift, SettingsFormat.swift   CFG-1, STATE-4: typed settings over the two key-value stores; each value falls back on its own
@MainActor public final class Settings { public var values: SettingsValues { get }; public func set<V>(_ key: SettingKey<V>, _ value: V); public func observe(_ f: @escaping @MainActor () -> Void) }
public enum SettingsFormat { public static func entries(for row: (setting: String, value: String)) -> [(store: StoreName, key: String, value: Any)] }   // step 33 writes through it
// Places.swift         FIND-5, FIND-8: places, answers and recent entries in places.sqlite; the limits of 20 000
// Regions.swift        REG-3 to REG-6: the regions' records and their tiles' progress in tiles.sqlite
```

#### D4.3 `SunshineEngine` (packages 21, 27, 28, 30, 31)

```swift
// Compute.swift    jobs on the compute threads: selected work before background work (OVL-7, overview A20)
// PointAltitude.swift, Point.swift   INFO-1, INFO-2, INFO-6 to INFO-8: altitude, horizon, periods, the strip's own states
@MainActor public final class PointEngine { public var altitude: Loadable<Double> { get }; public var horizon: Loadable<Horizon> { get }; public var periods: Loadable<SunPeriods> { get }
  public func moved(to p: LatLon); public func rested(at p: LatLon); public func networkReturned(); public func observe(_ f: @escaping @MainActor () -> Void) }
public enum Loadable<T: Sendable>: Sendable { case loading, known(T), unknown }
// OverlayEngine.swift   OVL-2, OVL-6 to OVL-9: the day's steps, kept days, reuse after a pan
@MainActor public final class OverlayEngine { public func show(area: OverlayArea, day: Day, resolution: Resolution, selected: Instant); public func hide()
  public var shown: OverlayImage? { get }; public var notice: OverlayNotice? { get }; public func stepState(at t: Instant) -> StepState; public var readySteps: Int { get } }
// Agreement.swift, Stats.swift   CFG-4
// Works.swift      the works of STEPS 6.16, run through the engines above (step 195)
public enum Work: String, Sendable, Codable { case sunPosition, altitude, horizon, sunPeriods, overlay, freshDay, dayAfterPan, freshDayAfterPan }
@MainActor public final class Works { public func run(_ work: Work, view: TimedView, _ done: @escaping @MainActor (WorkResult) -> Void) }   // real milliseconds and the tiles read cold
// RegionDownloader.swift   REG-5, NETW-4, NETW-8, KEEP-3, APPLE-3: one region at a time, the background task, pause and resume
// Overrides.swift  a stated horizon and a stated sun (STEPS 4.3, step 202), taken from Platform.hook's inputs in test builds; none in the delivered app
```

#### D4.4 `SunshineState` (packages 18, 22, 24, 25, 29, 32)

```swift
// Router.swift, Saved.swift   VIEW-1 to VIEW-5, STATE-3: page, dialog, back; what a return restores
public enum Page: String, Sendable, Codable { case map, settings, search, customResolution, offlineMaps }
public enum Dialog: Sendable, Codable, Equatable { case date, clock, choice(SettingName), deleteRegion(Int64), licences }
@MainActor @Observable public final class Router { public private(set) var page: Page; public private(set) var dialog: Dialog?
  public func open(_ p: Page); public func back(); public func present(_ d: Dialog); public func dismissDialog() }
public struct SavedState: Codable, Sendable { /* page, camera, selected instant, overlay choice, the page's area, the dialog */ }
// Camera.swift, StartView.swift, MapGestures.swift, TileLayout.swift   VIEW-6 to VIEW-9, EARTH-2, EARTH-4
public struct Camera: Equatable, Sendable, Codable { public var centre: LatLon; public var zoom: Double }
@MainActor @Observable public final class CameraState { public private(set) var camera: Camera; public private(set) var isAtRest: Bool
  public func set(_ c: Camera, animated: Bool); public func viewChanged(widthPt: Double, heightPt: Double); public func onRest(_ f: @escaping @MainActor (Camera) -> Void) }
public struct TouchSample: Sendable { public var id: Int; public var phase: TouchPhase; public var x, y: Double; public var at: Instant }   // pt in the map view
@MainActor public final class MapGestures { public func touches(_ samples: [TouchSample]) }    // drag, fling, pinch, tap, double tap, two-finger tap; rotation and tilt do nothing
public func tileLayout(_ camera: Camera, widthPt: Double, heightPt: Double) -> [PlacedTile]   // key and bounds in pt of every map tile in view
// Selection.swift    INFO-4, INFO-5, CLOCK-1 to CLOCK-4: selected instant, day, step size, Now, the zone at start and return
// TapeGestures.swift INFO-5: drag, fling and tap on the tape from TouchSamples; TapeGeometry (pt per hour, the strip's span)
// LocationState.swift  POS-1 to POS-5, APPLE-2
// SearchState.swift    FIND-1 to FIND-8
// RegionsState.swift   REG-2 to REG-7
// KeepScreenOn.swift   CFG-2
```

#### D4.5 `SunshinePresentation`: what a screen shows (package 04 for the types; each feature package for its screens)

Every element that carries a test id of STEPS 10.2 is one object of an `Element` class. The views
draw these objects and nothing else; the model device (D6.4) reads and operates the same objects.
That is what makes a run on Linux mean something, and what keeps the views thin.

```swift
public struct TestID: Hashable, Sendable { public let raw: String }       // TestIDs.swift lists every id of STEPS 10.2 as a constant
public enum Role: String, Sendable { case text, button, toggle, slider, adjustable, link, heading, field, choiceGroup, option, image, group, page, dialog }
@MainActor @Observable open class Element {
  public let id: TestID;  public let role: Role
  public var isShown = true                       // on the current screen and not hidden (step 100)
  public var text = ""                            // its own visible text (STEPS 3.4); a group's text is its children's
  public var name: String?;  public var value: String?     // accessible name and value (LOOK-5)
  public var isEnabled = true;  public var isSelected: Bool?;  public var isOn: Bool?
  public var symbol: String?                      // the Material Symbol it shows (10.3)
  public var states: [String: String] = [:]       // the readable states of 10.3
  public var actions: [String] = []               // named accessibility actions
  public var children: [Element] = []
  public var onActivate: (@MainActor () -> Void)?            // a tap
  public var onAction: (@MainActor (String) -> Void)?        // a named action
}
public final class FieldElement: Element { public var placeholder = ""; public var isFocused = false; public var onChange: (@MainActor (String) -> Void)? }
public final class SliderElement: Element { public var stops: [String] = []; public var index = 0; public var onMove: (@MainActor (Int, _ letGo: Bool) -> Void)? }
public final class LinkLineElement: Element { public var links: [(text: String, address: String)] = []; public var onOpen: (@MainActor (String) -> Void)? }
public final class ListElement<Row: Element>: Element { public var rows: [Row] = [] }
```

One `@MainActor @Observable` class per screen holds its elements as properties and gives the tree
as `root: Element`: `MapScreenModel` (with `PanelModel`, `ChromeModel`, `MapSceneModel`),
`SettingsPageModel`, `CustomResolutionPageModel`, `SearchPageModel`, `OfflineMapsPageModel`, and
the dialogs `DatePickerModel`, `ClockPickerModel`, `ChoiceDialogModel`, `DeleteDialogModel`,
`LicencesDialogModel`. `ScreenModel` joins them: `page`, `dialog`, `notice`. `MapSceneModel` is not
made of elements: it gives the map view its camera, the placed tiles with their images, the
overlay image with its opacity, the crosshair, the sun line (end point, style, symbol fill) and
the position dot with its accuracy circle, all in pt of the map view. The layout of the floating
elements is arithmetic over measured sizes; its decisions that a test reads (compact or wide,
what has given way, VIEW-11) are functions in `Presentation/Chrome/Layout.swift` that take the
window, the insets and the elements' measured sizes and return each element's frame, so that
`Tests/` can check VIEW-11's order on Linux and the views only measure and place.

#### D4.6 `SunshineApp` (package 04; `AppGraph.swift` is changed only by the packages whose briefs say so)

```swift
@MainActor public final class AppGraph {
  public init(platform: Platform)                                   // builds every service, in order; reads the settings before anything draws (STATE-4)
  public let platform: Platform
  public let settings: Settings, scheduler: Scheduler, tiles: TileStore, elevation: ElevationStore, mapTiles: MapTiles /* … every service of D4.2 to D4.4 */
  public let screen: ScreenModel
  public func start(_ how: Start)                                   // .launch (VIEW-5) or .return(SavedState) (VIEW-4)
  public func enteredBackground() -> SavedState;  public func enteredForeground()
  public func shutDown(_ done: @escaping @MainActor () -> Void)     // stops timers and jobs, closes the databases; the harness waits for it (D6.5)
}
```

#### D4.7 `SunshineUI` (Apple only; packages 18, 22 to 33 for their views)

- `RootView(screen: ScreenModel)`: the page host and the sheets. `Look/`: the palette, type and
  spacing tokens, the fonts' registration, `Symbol`, `Hatching`, the primitives that draw one
  element each (`ElementText`, `ElementButton`, `ElementToggle`, `ElementSlider`,
  `ElementField`, `ElementLinkLine`, `ElementRow`), `SheetHost`, `PageHost` with the edge swipe,
  `Motion` (the only place that animates; it reads reduce motion from the model).
- Each primitive applies, from its element: the accessibility identifier (the test id), label,
  value, traits by role, selected, disabled; a hit area of at least 48 × 48 pt (LOOK-5); and
  nothing that the element does not say. A view never formats a value and never decides a state.
- `MapView: UIView` (tile layers, overlay layer, shape layers; forwards `touchesBegan` and the
  rest as `TouchSample`s; `accessibilityCustomActions` from the model) and `TimeTapeView: UIView`
  (draws the strip from the model; forwards touches; adjustable, APPLE-3), each wrapped by a
  `UIViewRepresentable`.
- A view file imports `SunshinePresentation` and `SunshineCore` only (D3). So a view package's
  logic is finished and tested on Linux before its first macOS build.

### D5 The seam, the clock and idle

#### D5.1 `Platform`

Every effect that a test must control goes through one value that `App/main.swift` builds once
and `AppGraph` holds. `SunshineApple` holds the real parts; `SunshineAgent` holds the simulated
ones; `SunshinePlatform/Testing.swift` holds a fake platform for unit tests.

```swift
public struct Platform: Sendable {
  public var clock: any Clock;  public var tasks: any Tasks;  public var http: any HttpEngine
  public var connectivity: any ConnectivitySource;  public var storage: any Storage
  public var location: any LocationSystem;  public var background: any BackgroundWork
  public var system: any SystemServices;  public var hook: (any Hook)?        // nil in the delivered app
}
public protocol Clock: Sendable {
  var now: Instant { get }                                        // S under test
  var zone: any ZoneRules { get }                                  // as at the start or the last return (CLOCK-1)
  func refreshZone()                                               // called at a return to the front
  @discardableResult func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel
  func animate(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (_ progress: Double) -> Void) -> Cancel   // ends with progress 1
  func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel     // the next display frame: redraws that follow input
  func stopwatch() -> @Sendable () -> Double                       // real milliseconds, for the app's own durations (CFG-4)
}
public protocol Tasks: Sendable {
  var computeThreads: Int { get }
  func compute<T: Sendable>(_ label: String, _ lane: Lane, _ work: @escaping @Sendable (CancelFlag) -> T, then: @escaping @MainActor (T) -> Void) -> Cancel
  func io<T: Sendable>(_ label: String, _ work: @escaping @Sendable () -> T, then: @escaping @MainActor (T) -> Void)
  func main(_ label: String, _ f: @escaping @MainActor () -> Void)  // the next turn of the main thread
  func busy(_ label: String) -> BusyToken                           // for work that the three above do not cover
  func waiting<T>(_ label: String, _ block: () -> T) -> T           // a compute thread that blocks for a tile is not busy while it waits
}
public enum Lane: Sendable { case selected, background }
public protocol HttpEngine: Sendable {
  func start(_ r: HttpRequest, _ events: @escaping @MainActor (HttpEvent) -> Void) -> Cancel
}
public struct HttpRequest: Sendable { public var url: String; public var headers: [String: String] }   // GET only; the User-Agent is set by the Scheduler (NETW-2)
public enum HttpEvent: Sendable { case connected, headers(status: Int, [String: String]), progress(bytes: Int), done(Data), failed(HttpFailure) }
public protocol ConnectivitySource: Sendable { var isOnline: Bool { get }; func onChange(_ f: @escaping @MainActor (Bool) -> Void) }
public protocol Storage: Sendable {
  var settings: any KeyValueStore { get }          // follows the device's backup (PRIVACY-3): the settings of CFG-1
  var local: any KeyValueStore { get }             // on the device only: last view, details, hint (overview A21)
  func database(_ name: String) throws -> SQLiteDatabase            // in the folder that the system neither purges nor backs up (KEEP-1, APPLE-3)
  func checkpoint(_ what: StoragePoint) throws     // Data calls it before each commit of a tile or a removal; the harness fails or ends the process here
  var freeBytesForImportantUse: Int64? { get }     // APPLE-3's count
}
public protocol LocationSystem: Sendable {         // as thin as Core Location, so that the app's own rules are under test
  var servicesEnabled: Bool { get };  var access: LocationAccess { get }   // notDetermined, denied, whenInUse(precise: Bool)
  func requestWhenInUse();  func onAccessChange(_ f: @escaping @MainActor () -> Void)
  func start(bestAccuracy: Bool, _ f: @escaping @MainActor (Position) -> Void);  func stop()
}
public protocol BackgroundWork: Sendable {         // APPLE-3's continued-processing task
  func begin(title: String, onStop: @escaping @MainActor () -> Void) -> (any BackgroundTask)?     // nil: the platform refuses
}
public protocol SystemServices: Sendable {
  var reduceMotion: Bool { get };  var screenReaderOn: Bool { get };  func onSettingsChange(_ f: @escaping @MainActor () -> Void)
  func keepScreenOn(_ on: Bool);  func open(_ address: String);  func openAppSettings()
}
public protocol Hook: Sendable {                   // what the app reports to a harness (STEPS 4.6 items 3, 7 to 12)
  func frame(_ f: FrameReport);  func computation(_ e: ComputationEvent);  func positionTaken(_ p: Position, at: Instant)
  func tileRead(_ kind: TileKind, _ key: TileKey, at: Instant);  var overrides: any EngineOverrides { get }
}
```

`SunshinePlatform` also holds `ThreadTasks` (the one implementation of `Tasks`: its own threads,
`max(1, cores − 1)` compute threads of which the background lane uses at most half, one I/O
thread per database and two for the rest, and the busy count), `SQLiteDatabase` (the only user
of `CSQLite`) and `Cancel`. The real and the simulated platform both use `ThreadTasks`, so the
threads under test are the delivered ones.

#### D5.2 The clock S

- Under test `Clock` is `SimulatedClock` (`SunshineAgent`): `now` is S; `after` and `animate`
  put entries into one ordered queue; nothing fires by itself. The driver moves S (D5.4).
  `animate` gets one entry per 1/60 s of S up to its end, so a motion of 300 ms is 18 frames of
  S and has ended inside the settle second, whatever the machine's speed. `onFrame` fires at
  the next idle check without S moving. `stopwatch` is real time.
- Every timer whose effect a scenario can observe is the app's own, on `Clock` (STEPS 4.6 item
  1): the camera's rest (200 ms, overview decision 6), the double-tap window (250 ms, decision
  7), flings and every motion of LOOK-4 (through `Motion`), the attribution's 5 s, the notices'
  8 s, the search pause, the freshness of a position, timeouts, retries, pauses, windows and
  freshness. The boundary check keeps `Timer`, `DispatchQueue.asyncAfter`, `Task.sleep`,
  `withAnimation` and UIKit's gesture recognisers out of the app (D3).
- **The UI toolkit's clock (STEPS 4.6 item 15).** UIKit and SwiftUI have no clock that a test can
  advance. The app therefore gives them nothing to time: its own recognisers for the map and the
  tape, its own motions, its own notices. What is left on real time is what STEPS 5.1 allows:
  drawing, the presentation of a sheet, the keyboard, a scroll view's own deceleration. The
  harness waits for those in real time (D5.3) and shortens them where spike S1 says so.
- The time zone is part of the seam: the simulator has the host's zone and cannot change it for
  one app. The simulated clock gives the world's zone as a `TableZone` built by the driver from
  Foundation's rules for the zone's id; the real clock wraps `TimeZone.current` after
  `NSTimeZone.resetSystemTimeZone()`.

#### D5.3 Idle

The app is idle (STEPS 5.2) when all of these hold, read twice with one turn of the main thread
and one display frame between the readings:

1. `ThreadTasks`' busy count is 0: no compute or I/O job runs or waits to run, no result waits for
   the main thread, no `main` post is pending, no `BusyToken` is held. A compute thread inside
   `waiting` (blocked for a tile whose request is held or unanswered) is not busy.
2. No entry of `SimulatedClock` is due at or before S, and no `onFrame` callback is pending.
3. The app's side of the link has no message in work: no answer being delivered, no seed being
   written.
4. On the simulator only (`SunshineAgentApple`): the key window has no pending layout, no layer
   under it has an animation (`animationKeys`), no view controller is in a transition, and the
   keyboard is not moving. The location button's pulse is drawn by `Clock.onFrame` under test and
   never counts.
5. In the driver: no answer is due at S and undelivered, and Hands has returned from its last
   command.

Each step ends with a wait for idle. Its real-time limit is 60 s; 300 s for a step after which a
whole `Sun & shade` day computes at the reference view (STEPS 5.5). At the limit the step fails
and names the busy labels, the due timers and what of point 4 did not settle. The background day,
the agreement check and a region download are busy work (STEPS 5.2).

#### D5.4 Advancing S

The driver owns S and the simulated servers; the app owns its timers. To advance from t to t + d
the driver asks the app for its next due instant, takes the earlier of that and its own next due
answer or pause end, sets S there through the link, lets everything due there happen in the order
of scheduling (answers in the order of sending, each complete before the next: its `done` event
has returned), waits for idle, and repeats (STEPS 5.4). A request counts as sent when the
`Scheduler` hands it to `HttpEngine`: the simulated engine tells the driver at once, with S. More
than 100 000 due instants in one advance fail the step. On the model device the same loop runs
without a socket.

#### D5.5 Touches enter at one door

`MapView` and `TimeTapeView` forward every touch as `TouchSample`s, stamped with `Clock.now`, to
`MapGestures` and `TapeGestures`. All recognition is there, in portable code under unit tests: the
slop of 8 pt, drag, the release velocity (from the samples' real spacing: a sample also carries
`realMs`), pinch about its focus, tap, the app's own double tap, the two-finger tap. So the same
gesture can come from a finger, from XCUITest, or from the driver as samples (the model device,
and the fall-back of D6.3), and a step's meaning does not depend on which.

#### D5.6 Process, scene and restoration

`App/main.swift` holds the `UIApplicationDelegate` and the `UIWindowSceneDelegate`. The scene
delegate calls `SceneController` (`SunshineApple`), which builds the platform and the graph and
calls `AppGraph.start(.launch)` or `.return(saved)`: a return when the scene session carries a
state restoration activity with a `SavedState` that decodes, else a launch (APPLE-3, VIEW-4).
`sceneDidEnterBackground` stores `AppGraph.enteredBackground()` in the scene's
`stateRestorationActivity`. Spike S4 decides between this and the alternative it names. After a
device restart the app starts as the platform's restoration gives it (preparation; STEPS step 60).

#### D5.7 The real platform (`SunshineApple`, package 19)

| Part | Real implementation |
| --- | --- |
| `Clock` | `Date`, `DispatchSourceTimer` on the main queue, `CADisplayLink` for `animate` and `onFrame`. |
| `HttpEngine` | `URLSession` with a delegate for the events; `timeoutIntervalForRequest` 60 s and `timeoutIntervalForResource` 120 s as backstops; no cache, no cookies, `waitsForConnectivity` off. |
| `ConnectivitySource` | `NWPathMonitor`: online while the path is satisfied (decision I7). |
| `Storage` | `UserDefaults.standard`; a second suite for `local`, its file excluded from backups; databases in `Library/Application Support/Sunshine/local/`, the folder marked `isExcludedFromBackup`; free space from `volumeAvailableCapacityForImportantUsage`. |
| `LocationSystem` | One `CLLocationManager`, `kCLLocationAccuracyBest`, `requestWhenInUseAuthorization` only; no heading (POS-4). |
| `BackgroundWork` | `BGTaskScheduler` with a `BGContinuedProcessingTaskRequest` per download, submitted at the user's tap; its expiration handler is `onStop`. |
| `SystemServices` | `UIAccessibility`, `isIdleTimerDisabled`, `UIApplication.open`, `UIApplication.openSettingsURLString`. |
