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
| Language | Swift, language mode 6 (complete concurrency checking). Toolchain 6.4.4 on Linux; on macOS the Swift 6.3 of Xcode 26.6, so everything the Mac builds must compile with both (S5). | `ios/.swift-version`, `ios/.xcode-version`, `// swift-tools-version` of both packages | Language mode 5 (the probe needed it for speed of writing; the app's own code is written for 6 from the start, so the compiler finds data races that no test would). Spike S5 reads Xcode 27.1's Swift version: if it is older than 6.4, both tools versions and the Linux toolchain go down to it. |
| SDK and lowest version | Xcode 26.6 with the iOS 26.5 SDK (`ios/.xcode-version`); deployment target iOS 26.0; iPhone and iPad; all orientations (APPLE-1). The scenarios run on the iOS 26.5 simulator, and about 65 of them also on iOS 27 (`ios27`, D7.1). | `ios/project.yml` | Xcode 27.1 with iOS 27: the choice of the first design. On 22 December 2026 GitHub's runners with it started late or never, those with an Intel chip and Xcode 26.6 within seconds; STEPS section 3 lets the definitions pin any iOS from 26 on. Apple asks for the iOS 27 SDK from April 2027 (preparation), so the pin moves before a release in the App Store. |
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
`<bundle id>.download.*` with `UIBackgroundModes: [processing]`;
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
    Tests/SunshineAppleTests/   XCTest on the simulator (the real HTTP engine against a loopback server, touches on the map view and the tape)
  App/                          the app target: main.swift, Resources/ (fonts, licences.json), Assets.xcassets, PrivacyInfo.xcprivacy
  Hands/                        the UI test target: one XCUITest that serves the driver's commands (D6.3)
  harness/                      selftest/*.feature, steps/*.json, weights.json, simulators.json, ios27.txt, gallery.json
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
to `ios/build/logs/`. "Linux" means Linux and macOS; "macOS" needs the Xcode of `ios/.xcode-version`.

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
| `sim <what>` (`cases`, `selftest`, `scenarios`, `timing`, `devices`, `process`, `gallery`; the same selectors; `--runtime 27`) | macOS | Boots the simulator of `harness/simulators.json`, installs the harness app, starts Hands and runs the driver against them. |
| `sim start` | macOS, cut off from the map servers | Boots a simulator, installs the delivered app and starts it twice (D7.1). |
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
| `SunshineUI` (Apple) | Core (types and formats), Presentation, SwiftUI, UIKit, QuartzCore | State, Engine, Data, Platform's services; `URLSession`, `CLLocationManager`, `UserDefaults`, `FileManager`, `Timer`, `DispatchQueue`, `Task.sleep`, `withAnimation` and `.animation(`, `UIGestureRecognizer` subclasses outside `Look/Pages.swift` |
| `SunshineApple` (Apple) | Core, Platform, App, UIKit, Core Location, Network, BackgroundTasks, Foundation, Synchronization | – (the real seam) |
| `SunshineAgent` | Core, Platform, Data, Engine, State, Presentation, App | nothing of `SunshineHarness` |
| `SunshineAgentApple` (Apple) | Core, Platform, Agent, Apple, UI, UIKit, Foundation, Synchronization | – |
| `SunshineHarness` | Core, Platform (types), Agent through `Side` alone, `CWebPEncoder`, Foundation | In `Steps/**`: any app module but Core's value types. Outside `Devices/Model/`: `SunshineApp`, `SunshineState`, `SunshinePresentation`. |

Further rules of the check: no `static var`, no global `var`, no `nonisolated(unsafe)` and no
singleton (`static let shared`) in the app's modules (everything of the app lives in `AppGraph`,
so that a new graph is a new app, D6.5); no `@unchecked Sendable` outside `SunshinePlatform`; no
`print(` in the app's modules; every file under `Apple/` and `App/` that names `HARNESS`,
`SunshineAgent` or `SunshineHarness` is one of `App/main.swift` and `Sources/SunshineAgentApple/**`;
every `accessibilityIdentifier(` takes a `TestID` (no string literal outside `Presentation/TestIDs.swift`).

Threads: `SunshineState`, `SunshinePresentation`, `SunshineApp` and `SunshineUI` are `@MainActor`.
`SunshineData`'s services are called on the main actor and do their slow work through `Tasks`
(D5.1). `SunshineCore` is plain synchronous functions and value types, `Sendable`, called from any
thread. The app uses no `Task`, no `async` function and no actor of its own: Swift's shared
executor cannot be counted or paused, and "idle" (D5.3) must be decidable. The harness may use
`async` freely.

### D4 Interfaces

Package 04 writes every type and member below as a compiling stub; later packages keep the names
and signatures and replace the bodies. Where a package needs more, it adds a member with a
default and reports it (`packages/00-common.md`). Times are `Instant` (milliseconds since the
Unix epoch, `Int64`) and durations are milliseconds (`Int64`) everywhere outside `SunshineCore`'s
astronomy, which uses seconds as `Double`. Sizes on the screen are pt as `Double`.

#### D4.1 `SunshineCore` (one file per comment line; `Types.swift` package 01, `Terrarium.swift` package 03, the rest 14, 15, 16, 20)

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

#### D4.2 `SunshineData` (packages 16 and 17)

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

#### D4.4 `SunshineState` (packages 18, 22, 23, 24, 25, 29, 31, 33)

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
  `ElementField`, `ElementLinkLine`, `ElementRow`), `SheetHost`, `PageHost` with the edge swipe. The motions come from `Motion` in `SunshinePresentation`, the only
  place that animates; it knows whether the device reduces motion.
- `RootController` is the root of the window: it posts to UIKit what `VoiceModel` says (a page or a
  dialog has come or gone, where the focus goes, the messages that waited) and takes VoiceOver's
  escape (`ScreenModel.escape()`) where no SwiftUI view has.
- `ElementLinkLine` draws through `LinkText`, a UIKit view that sets its lines with Core Text:
  SwiftUI's links are as high as their letters. `LinkLineLayout` (portable) gives each link its
  24 × 24 pt without two of them overlapping.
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

The code has grown since; `ios/Sources/SunshinePlatform/` and, for D6.2, `ios/Sources/SunshineAgent/Side/Side.swift`
hold the interfaces as they are.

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
- **Motions of the page host, the sheets and the details** (LOOK-4) run on `Clock.transition`, not
  on S: a step without σ takes no S (STEPS 5.1), and a dialog that waits for S would lie outside
  the window for the next step. Under test the idle wait drives a transition's frames to its end
  without moving S, and the app is busy until then. The camera's motions stay on `animate`: the
  steps that start them have a σ. The tape's glide after a fling is a transition too: it slows down
  as the platform's lists do (INFO-5), which takes longer than σ, and has to end in its step.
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
between the readings. The app's drawing ends with its commit, which each reading flushes. Where S
does not move on at once, the driver also waits for one display frame of the simulator, so that a
touch or a picture that follows meets what the app drew; at every due instant inside an advance
that frame would cost more than the work. A step that only read asks the app again whether it is
idle, and for no further frame unless the app has worked since.

1. `ThreadTasks`' busy count is 0: no compute or I/O job runs or waits to run, no result waits for
   the main thread, no `main` post is pending, no `BusyToken` is held. A compute thread inside
   `waiting` (blocked for a tile whose request is held or unanswered) is not busy.
2. No entry of `SimulatedClock` is due at or before S, and no `onFrame` callback is pending.
3. The app's side of the link has no message in work: no answer being delivered, no seed being
   written.
4. On the simulator only (`SunshineAgentApple`): the key window has no pending layout, no layer
   under it has an animation (`animationKeys`), no view controller is in a transition, and the
   keyboard is not moving. The location button's pulse is drawn by `Clock.decorate`, which
   never counts.
5. In the driver: no answer is due at S and undelivered, and Hands has returned from its last
   command.

Each step ends with a wait for idle. Its real-time limit is 240 s; 300 s for a step after which a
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
delegate calls the application's one `SceneController` (`SunshineApple`), which hands what UIKit says
to `AppHost` (`SunshineApp`, portable). `AppHost` holds the only graph of the process: the same scene
that connects again shows the graph that still runs; a scene of another name comes after the user
closed the app, and the old graph ends before the next begins. It builds the graph and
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
| `Storage` | `UserDefaults.standard`; for `local` a property list, `local.plist`, in the folder that backups leave out (a second suite's file would lose the exclusion when the system writes it again); databases in `Library/Application Support/Sunshine/local/`, the folder marked `isExcludedFromBackup`; free space from `volumeAvailableCapacityForImportantUsage`. |
| `LocationSystem` | One `CLLocationManager`, `kCLLocationAccuracyBest`, `requestWhenInUseAuthorization` only; no heading (POS-4). |
| `BackgroundWork` | `BGTaskScheduler` with a `BGContinuedProcessingTaskRequest` per download, submitted at the user's tap; its expiration handler is `onStop`. |
| `SystemServices` | `UIAccessibility`, `isIdleTimerDisabled`, `UIApplication.open`, `UIApplication.openSettingsURLString`. |

### D6 The test harness

#### D6.1 The parts and who talks to whom

```text
 host (Linux or macOS)                          simulator (macOS only)
┌─────────────────────────────────────┐        ┌───────────────────────────────────────────┐
│ sunshine-test  (SunshineHarness)    │  TCP   │ SunshineHarnessApp  (one process, kept)   │
│  features → runner → steps          │◄──────►│  SunshineAgent: simulated platform, hook, │
│  World: S, servers, terrain,        │  Side  │  side server; builds a fresh AppGraph and │
│   request log, device model         │        │  window per scenario                      │
│  Device ── ModelDevice (in-process) │  TCP   ├───────────────────────────────────────────┤
│         └─ SimulatorDevice ─────────┼◄──────►│ Hands: one XCUITest that stays running,   │
│  simctl (xcrun) for the device      │ Hands  │  performs touches and reads the screen    │
└─────────────────────────────────────┘        └───────────────────────────────────────────┘
```

- **The driver** (`sunshine-test`, `SunshineHarness`) is one program for both runs. It reads the
  generated feature files, holds the world of STEPS 4 (S, the simulated servers with their
  answers and defects, the synthetic terrain, the request log, the device's stated settings),
  runs the step definitions and writes the report. It survives everything that ends the app, so
  what a scenario stated before a process end still holds after it.
- **`Device`** is the driver's only way to the app: a protocol of five parts (`side`, `touch`,
  `screen`, `system`, `process`; D6.2). `ModelDevice` builds the app graph in the driver's own
  process (Linux and macOS, no simulator). `SimulatorDevice` reaches the kept app process through
  the agent, the screen through Hands and the device through `simctl`.
- **The agent** (`SunshineAgent`, portable; `SunshineAgentApple` for what needs UIKit) is linked
  into `SunshineHarnessApp` only. It holds the simulated platform, the hook, and the side server:
  a TCP client that connects to the driver's port (given as a launch argument) on the Mac's
  loopback, which the simulator shares with its host (measured by the probe).
- **Hands** (`ios/Hands/`, an XCUITest bundle) is one test method that connects to the driver and
  then serves commands until told to stop: tap, drag, pinch and typing at coordinates, the
  element snapshot, the system's alerts, the device's orientation. It knows nothing of Sunshine.

Step definitions are written once, against `Device` and the world. No step definition knows
which device it runs on; where a step cannot be performed on one, the device answers
`notOnThisDevice` and the scenario is reported `not run` with that reason, never passed (QA-3).

Alternatives considered: (a) the scenario runner inside an XCUITest bundle, the world in the test
process (the usual shape): one process on the simulator fewer, but the driver could not run on
Linux, a crash of the runner loses the report, and `xcodebuild test` owns the app's life cycle,
which the process scenarios need themselves; (b) the whole harness inside the app (an "inside"
test build with no XCUITest): fastest, but every touch is then synthetic and the world dies with
the process; (c) Appium or a WebDriverAgent fork: a large dependency for what 300 lines of Hands
do. The host-side driver also ran in the probe (`host.py`).

#### D6.2 `Device` and the `Side` protocol

```swift
public protocol Device: Sendable {
  var kind: DeviceKind { get }                    // .model or .simulator(runtime, type)
  var side: any Side { get };  var touch: any Touch { get };  var screen: any Screen { get }
  var system: any DeviceSystem { get };  var process: any AppProcess { get }
}
public protocol Side: Sendable {                  // the agent, by messages; ModelDevice calls the same code directly
  func newScenario(_ seed: ScenarioSeed) async throws -> IsolationReport       // tears the old graph down, wipes, seeds, does not launch
  func launch(_ start: LaunchRequest) async throws                              // builds the graph and the screen
  func setTime(_ s: Instant) async throws -> DueReport;  func nextDue() async throws -> Instant?
  func idle(limitMs: Int) async throws -> IdleReport                            // D5.3; names what is busy on failure
  func deliver(_ e: HttpDelivery) async throws;  func setConnectivity(_ c: ConnectivityState) async throws
  func location(_ c: LocationCommand) async throws;  func storage(_ c: StorageCommand) async throws
  func system(_ c: SystemCommand) async throws;  func background(_ c: BackgroundCommand) async throws
  func overrides(_ c: OverrideCommand) async throws                             // steps 23, 24, 202
  func read(_ q: SideQuery) async throws -> SideAnswer    // readable states, camera, frames, computations, stored tiles, opened addresses, position requests
  func accessibilityAction(_ name: String, on: TestID) async throws           // steps 87, 188 (D6.6)
  func pixels(_ area: PixelArea) async throws -> PixelBlock                     // sRGB, 8 bit, in pixels (S2)
  func run(_ work: WorkRequest) async throws -> WorkResult                      // step 195
  var events: AsyncStream<SideEvent> { get }      // request sent (with S), address opened, process about to end
}
public protocol Touch: Sendable { func tap(_ p: Point, count: Int, fingers: Int) async throws; func path(_ fingers: [[TimedPoint]]) async throws; func type(_ text: String) async throws; func key(_ k: Key) async throws }
public protocol Screen: Sendable { func snapshot() async throws -> [ElementSnapshot]; func window() async throws -> WindowMetrics; func screenshot() async throws -> Data /* PNG, for the report */ }
public protocol DeviceSystem: Sendable { /* window and insets, orientation, text size, appearance, the device's settings of step 48, location privacy, alerts, home, clear data, clear cache, install, restart */ }
public protocol AppProcess: Sendable { func start(_ a: ProcessStart) async throws; func end(_ how: EndKind) async throws; var isRunning: Bool { get async } }
public struct ElementSnapshot: Sendable { public var id: String; public var role: String; public var frame: Rect; public var text, name, value: String; public var isEnabled, isSelected, isShown: Bool; public var hasFocus: Bool; public var children: [Int] }
```

The link's messages are length-prefixed JSON (`Codable`), one request and one answer at a time
per direction; tile bodies and pixel blocks go as a binary frame after their header. Both ends
are in `SunshineAgent/Link/`, written on POSIX sockets (Foundation on Linux has no
`Network.framework`), so the link itself is tested on Linux. `ModelDevice` uses the same message
handlers without the socket, and one unit test sends every message through a socket pair, so the
two devices cannot drift apart in what a message means.

**Which reading comes from where.** STEPS 10.1 lets a platform publish states by another
documented form. On iOS:

| What a step reads | Simulator | Model |
| --- | --- | --- |
| Presence, bounds, text, accessible name, value, role, enabled, selected, focus (steps 100 to 110, 124 to 134, 185 to 187, 226 to 229) | Hands' snapshot of the accessibility tree: what a user's assistive technology gets | the `Element` tree; bounds only where `Layout.swift` computes them (D6.4) |
| The readable states of 10.3, the camera, strip steps, the sun line, the dot, the button's state, symbols (6.12, 139) | the hook, from the same `Element.states` and `MapSceneModel` that the views draw | the same objects |
| Pixels (135, 136, 137, 144 to 146, 230, 235; 239 also for the present frame) | the app's own window drawn to sRGB (S2) | not on this device |
| The map's frames (143, 238 to 240) | what the map view's layers hold in each frame, by the agent | the hook's records |
| Computations, tile reads, positions taken (241, 242, 248, 206) | the hook's records | the hook's records |
| Requests (6.13) | the driver's request log | the same log |
| Stored data (177 to 180, 260) | the agent reads the databases through `SunshineData` after idle | the same |
| Identity, backup, lowest version (183, 259, 263) | the driver reads the installed bundle and its container on the host (`simctl get_app_container`, `Info.plist`, the resource values of the folders) | `notOnThisDevice` |

A state read through the hook is also checked against the screen once per kind: the self-test
(D6.7) has a scenario per readable state in which the stub draws the opposite of what it
reports, and the pixel or snapshot step must fail it. That keeps the hook from being a second
truth.

#### D6.3 Touches, text and the screen on the simulator

**Preferred (A): real events from outside.** Hands performs every tap, drag, fling and
key press of 6.7 to 6.9 with XCUITest's coordinate API on the app's window, so a touch goes
through the system's hit testing, and an element that is covered or off the screen cannot be
operated. A step targets an element by its test id; the driver resolves it to the centre of its
frame from the last snapshot (taken fresh after each idle) and sends coordinates, because the
probe measured a coordinate tap at 0.4 s and a query by identifier at more.

- Drags with a stated length: `press(forDuration:thenDragTo:withVelocity:thenHoldForDuration:)`
  with a hold, so no fling follows; flings: without the hold. The app stamps samples with S and
  keeps their real spacing (D5.5), so a real drag's velocity is real.
- A drag "until the needle is at" a time (step 75), "pans the map to" (64) and the slider (89)
  are closed loops: drag, read, correct, at most 6 rounds, then fail. A slider's thumb is taken where
  UIKit has it, rested on, moved slowly and held before it is let go (round 8): iOS lets a thumb go on
  that is let go in motion.
- The driver notes everything that can change the screen: a message, a command of Hands, a call of
  `simctl`, a wait in which the app worked. Until the next such thing a second reading of the screen is
  the first one, if the app's process still says the same of its elements (`Stillness`).
- Pinch (66): XCUITest's `pinch(withScale:velocity:)` misses its centre by 5 pt (S1), so pinches come
  as touch samples through the door of D5.5.
- Two-finger rotate (69): XCUITest's `rotate(_:withVelocity:)` also pinches (round 7), and tilt (a
  two-finger vertical drag) has no public XCUITest gesture: the driver sends both as touch samples
  through the door of D5.5 and the report's legend says so (D6.6).
- Text (84, 85, 94): Hands taps the field and uses `typeText`; "replaces" selects all first.
  The software keyboard is shown (step 119 reads it from Hands). Keys of step 86 that a phone
  has (Return/Search) are tapped on the keyboard; the others are hardware keys, sent with
  `XCUIDevice`'s keyboard support where it exists, else as `UIKeyCommand` input to the app
  (S5 says which).
- The date and clock dialogs (92, 93, 95, 96) hold the system's `UIDatePicker`. Hands sets it by
  its accessibility (`adjust(toPickerWheelValue:)` for the wheels, taps on the graphical
  calendar's day cells and month arrows). If S5 finds that slower than 3 s per pick or
  unreliable, the picker's value is set in-process (`setDate` and its value-changed action) and
  the dialog's own Cancel and OK are still tapped for real.
- System alerts (29, 31, 256): Hands reads and taps SpringBoard's alert. Whether the system would ask
  is read from a new location manager each time, and a reset by `simctl` is repeated until that says so:
  the running app was not always told of a reset that followed an answer (round 10).
- After a tap or a drag of XCTest the driver waits, at most 30 s, until the app's window has seen the
  finger leave: XCTest said that a tap was done 2.4 s before the app had it (round 10). A gesture
  recogniser of the agent counts; it recognises nothing and holds nothing back. A touch of which the
  window has seen nothing in that time is made once more, with a note in the run's output: iOS had lost
  a tap 0.7 s after the app's return to the front (round 12), and the app cannot have had a part in it.
  A second loss is an error of the harness, and so is a first touch that comes after all.
- XCTest itself waits before and after a touch until the app's animations have ended, for at most 60 s, and
  sometimes misses that end in a process for good (rounds 9 and 12). `ios/Hands/Waits.swift` lets it wait in
  vain once in a process and not again; the driver's own wait for idle stays.

**Fall-back (B): events injected in the app.** If S1 fails rule A, taps and drags enter at
`UIWindow.sendEvent`'s level where a public route exists, else at the two doors the app owns:
`TouchSample`s for the map and the tape, and `accessibilityActivate()` on the element under the
point after the agent's own hit test (`hitTest(_:with:)` from the window, so covered elements
still cannot be operated). Hands then only reads snapshots and handles alerts. B is less of a
user's touch; the report's legend states which one a run used.

**Decision rule (spike S1, run on `xcode-27`; it decided for A, with pinches as touch samples; the main
run is on `macos-26-intel` since round 5):** A stays if, over 200 actions each, the
median of a tap is at most 0.6 s and of a 300 pt drag at most 1.5 s, no action is lost, Hands
stays connected for 30 min, and a scenario of usual size (counted from the scenarios: 7 steps, 1.3
of them touches, about 3 snapshots) therefore fits 5 s. Else B for the actions over the limit, A for the rest.

**Screenshots** for the report and the gallery come from the host: `simctl io screenshot` after
a failed step and where the gallery's list asks (D7.5). **Pixels that a step judges** come from
the app (S2), because a host screenshot of a P3 display is colour-managed and the spec's colours
are sRGB.

#### D6.4 The model run on Linux

`ModelDevice` builds the same `AppGraph` with the same simulated platform, in the driver's
process. Its `touch` resolves a point to the element at that point from `Layout.swift`'s frames
and the pages' own list geometry, calls `onActivate` or feeds `TouchSample`s to the gesture
classes; its `screen` returns the `Element` tree as snapshots. It has no pixels, no fonts and
no system dialogs.

What it can run: every step whose row in `harness/steps/*.json` (one file per package 02, 03 and 06 to 13,
checked against the step definitions by a unit test) says `model: true`. A scenario runs on the
model when all its steps do; the driver decides that before it starts, and reports the others as
`not run: needs the simulator`. From the steps' kinds and the counts of the scenarios that use
them, 784 of the 969 behaviour scenarios run on the model; the rest need pixels (122
layout and pixel scenarios), the real permission dialog, the bundle or a real process.

What the model run is for, and what it is not:

- It is the implementers' test on Linux: a package's scenarios run in seconds, with the same step
  definitions, world and clock as on the simulator. It is a CI job on every pull request
  (`ios-model`), so a logic regression shows in 5 min without a Mac.
- **It is not the product owner's evidence.** QA-3's report for iOS is the merged report of the
  simulator's shards, and only that; `verify-model-report.mjs` checks the model's report on its
  own terms (every scenario that the model can run has run; every other one is `not run` with the
  reason) and it is never merged into the simulator's. A scenario green on the model and red on
  the simulator is a finding about a view or the real platform, which is exactly what the split
  is meant to show early.
- The process on the model: "the app's process ends" discards the graph and every object of the
  platform's memory, keeps the files, and builds anew. That models steps 58, 59 and 61; steps 42,
  54, 60, 209 and 219 are `model: false`.

Alternative considered: no model device, Linux runs unit tests only. Rejected: the generation
runs on Linux with four parallel implementers and macOS minutes are the scarce resource (5
concurrent jobs, 140 to 179 s of boot each); without the model an implementer's first feedback
on a scenario would be a 15 min round through CI.

#### D6.5 One process, a fresh app per scenario, and the proof

Between scenarios the driver calls `newScenario`: the agent (1) dismisses every presented view
controller and removes the window's root, (2) calls `AppGraph.shutDown` and waits for its
callback and for the busy count 0, (3) drops the graph and checks that a weak reference to it is
nil after two turns of the main thread, (4) closes and deletes the databases, removes both
key-value stores' contents, empties the caches and temporary folders, (5) resets the simulated
platform, the hook's records and the gesture door, (6) on the simulator, the driver resets the
location privacy (`simctl privacy reset location`), the text size, the appearance, the
orientation and the window, each only if the last scenario changed it, (7) seeds what the new
scenario states before launch. `IsolationReport` says what was found. If the graph is still
alive, a file could not be removed or a thread of `ThreadTasks` did not end within 5 s, the
driver ends the process, starts it anew, and writes the leak with the two scenarios' names into
the report's notes: the run goes on, the finding is not hidden.

The process is ended and started only where a scenario observes it: steps 42, 54, 58 to 61, 209
and 219, and steps 49 and the 12-hour setting of 48, which the system reads at process start.
Those 67 scenarios run in jobs of their own: 63 in `ios-process`, the 4 of step 60 in `ios-restarts`.

How isolation is proven rather than assumed:

1. **By construction.** The boundary check forbids a stored `static var`, a global `var`, a
   `static let` of a class type and a singleton accessor (`.shared`, `.standard`, `.default`,
   `.current`) outside `SunshineApple` and `App/` (D3). Everything lives in the `AppGraph`.
2. **By the teardown's checks** above, on every scenario of every run.
3. **By the self-test**: pairs of scenarios against the stub in which the first leaves state of
   each kind (a setting, a stored tile, a held request, a running timer, a busy job, an open
   dialog, a granted permission, a changed text size) and the second fails if it sees any.
4. **By order**: each shard runs in an order shuffled by a seed that the report prints
   (`--seed`); a failure that depends on order reproduces with the seed.
5. **By one audit**, in wave 7: the whole suite once with `--fresh-process` (a process per
   scenario, about 4 h of macOS time over the shards) and the two reports compared scenario by
   scenario. Any difference is a finding and is fixed or reported before the release. CI runs it by hand
   (`-f platform=ios -f select=suite -f value=fresh-process`); `ios/scripts/compare-reports.mjs` compares.

#### D6.6 What the simulator cannot perform, and what is modelled (GEN-19)

"Real" means the device or the system does it; "seam" means the simulated platform of D5.1
states it; "host" means `simctl` from the driver; "read in the app" means that the agent reads it in
the app's process, from the app's own objects, and that the step does not see it on the screen by
itself. **This table is the one full list of what is modelled or read in the app (GEN-19).**
`ios/README.md`, "What the simulator cannot show", has it shorter, for whoever judges a result; `docs/generation/ios-report.md` 6.2 names the most important; `docs/test-report.md` 7 points
here. A change of a row changes the README in the same commit. A step's real counterpart is a manual
check of QA-7 where the spec has one.

| Step | On the simulator | Why, and what stays unproven |
| --- | --- | --- |
| 1 to 4 time, 2 zone | seam (S, `TableZone`) | The simulator has the host's clock and zone. Unproven: the real clock and `TimeZone`; covered by `SunshineApple`'s unit tests on macOS CI. |
| 5 to 19 network | seam (`HttpEngine`, `ConnectivitySource`) | STEPS 4.1. Unproven: `URLSession` and `NWPathMonitor`; `SunshineApple`'s tests run them against a local server on macOS CI. |
| 25 location off | seam | No command switches Location Services off in the simulator. |
| 26 access | real: host `simctl privacy grant/revoke/reset location`, but approximate access (below) | Revoking ends the process on a real system; in the simulator the process goes on (S3, 0 of 5 ended). |
| 29, 31 permission dialog | real: the system's alert, read and tapped by Hands (S3: 20 of 20) | "Allow Once" is real. |
| Approximate access (26, 29) | seam (S3): `access` reports `whenInUse(precise: false)` and positions carry the reduced accuracy that the world states | The alert has no Precise switch in the simulator, and the way through Settings took over 15 s. Unproven: that iOS reports reduced accuracy as the app expects. |
| 256 the dialog offers both | read from the harness app's bundle: it does not ask for reduced accuracy by default | The switch does not appear in the simulator (S3). Unproven: what iOS's dialog offers. |
| 27, 28 positions | seam | `simctl location set` gives no accuracy, no time under S and no last known position. The request itself is real code up to `LocationSystem`. |
| 203 heading | seam: the world states it, nothing delivers it, since `LocationSystem` has no heading | The simulator has no compass. POS-4's scenarios assert that the dot shows no direction and that the app never asked; the boundary check forbids `startUpdatingHeading`. |
| 32, 204, 205 | 204: the usage keys of the harness app's bundle. 32, 205: seam, which records the calls of the app's own code | `app.mjs` holds the keys of both apps' `Info.plist` to the same values. Unproven: what `SunshineApple`'s `LocationSystem` asks of Core Location with these calls. |
| 33 to 37, 257, 258 stored data | real files and stores, written by the agent through `SunshineData`'s formats before launch | |
| 38, 39 storage low, free space | seam (`Storage.checkpoint` fails, `freeBytesForImportantUse`) | A simulator's disk is the Mac's. |
| 41 removal fails | seam (`checkpoint`) | |
| 42 clear data | host: uninstall and install; then start | iOS has no "clear data": removing the app is how a user does it (G5). |
| 43 cache cleared | host: the driver deletes `Library/Caches` and `tmp` in the app's container while the app is in the background | This is what the system's purge does. |
| 44 window, 251 iPad window | host: the device type of the tag (D7.3); on the iPad 410 × 1180 and 820 × 1180 pt by Hands, 590 × 820 pt by the seam (S5) | A stated window that no device of the runner has is `not run` with that reason (G7). |
| 45 rotate | real: `XCUIDevice.orientation` through Hands | |
| 46 text size | host: `simctl ui content_size` | 100 to 310 % map to the content size categories; the table is in package 09's brief. |
| 48 device settings | dark mode: host `simctl ui appearance`; reduce motion: host (`simctl spawn defaults write` with the accessibility notification, S5), and then told to the seam as well, which is what the app reads; screen reader: seam (`screenReaderOn`); 24-hour time: launch argument `-AppleICUForce24HourTime` | VoiceOver cannot be switched on in the simulator. The accessibility tree that VoiceOver reads is real (6.15). Unproven: that `SunshineApple` hears of a change of reduce motion. |
| 49 language | launch arguments `-AppleLanguages`, `-AppleLocale` | Read at process start: the step restarts the process. |
| 51, 52 launch | a fresh `AppGraph` and window in the process that is there; 52 states the last view in storage | No start of a process. The process scenarios (42, 49, 54, 58 to 61, 209, 219) start one, from the icon where the system must give the scene its state. All of them are the harness app's: `SceneController`, which gives the delivered app its graph, runs only in `sim start` (D7.1). |
| 54 the app is closed | The process ends and the saved state of the scene is discarded (STEPS 4.6 item 16). The driver ends the process and starts it with `--discard-restoration`, which the harness app alone understands (S4: iOS refuses `requestSceneSessionDestruction` on an iPhone). For its own ends between two scenarios and before an update it presses Home first, for at most 5 s. An end in front, here and in 58 and 61, waits until the app has been in front for 16 s of real time: iOS takes an end within some 12 s for a crash, and then gives no later process its scene's state, until the app is installed again (round 10) | No public command performs the user's swipe in the app switcher. S4 saw iOS drop the state after it, 5 of 5 (G1). Manual check. |
| 55, 56 background, foreground | real: Hands presses Home, then activates the app. The driver keeps the process at the priority of an app out of sight: iOS gives it the lowest one, and a busy Mac then gave it no time for up to 29 s (rounds 10 and 11) | How much time iOS gives an app in the background on an iPhone. |
| 57 screen off/on | modelled as 55 and 56 | The simulator's lock is a device button that XCUITest cannot press on every runtime; the app sees the same scene events. |
| 58 process ends | real: host `simctl terminate` after the agent flushed nothing (a kill), then a start from the icon through Hands | State restoration follows as the system does it. Where iOS had taken the state and the next process does not get it, the step that starts it fails and says where the state was lost. |
| 59 platform ends the app in the background | real: background (55), wait for the scene's saved state (the agent reports it written), then `simctl terminate`, then start; a lost state fails as in 58 | Jetsam itself cannot be asked for. |
| 60 device restarts | host: `simctl shutdown`, `boot`, wait for boot, start the app from its icon through Hands | 5 to 7 min each on the Intel runner, most of it until Hands is back (round 9): 4 scenarios, in `ios-restarts`. What iOS restores after a restart is what the simulator does (G5). |
| 61 process ends while storing | seam + real: `checkpoint` blocks at the stated tile, tells the driver, the driver kills the process (`simctl terminate`), then starts it | The kill is real; the instant is chosen. |
| 219 loses power while storing | as 61, and the driver then also shuts the simulator down and boots it | A power loss also drops unsynced file data; the simulator's files are the Mac's and survive. The database's journal mode and `synchronous=FULL` on commits are asserted by unit tests instead (KEEP-2). |
| 209 updated | host: install the same build with a higher `CFBundleVersion` (the driver makes it from the built app with `plutil`) over the install, then start. Before it the driver waits until the preferences file holds the settings that the app had at its end, at most 60 s | Real install over real data. Unproven: an update within seconds of a setting, before iOS has written it. |
| 255 platform stops the region download | seam: `BackgroundWork`'s simulated task calls `onStop` | `BGContinuedProcessingTask` is not available in the simulator (measured). Unproven: the real task's submission and its Live Activity; `SunshineApple`'s code for it is compiled and unit-tested up to the system's call, and it is a manual check (G2). |
| 62 to 65, 67, 68, 74 to 85, 88 to 91, 93, 94, 96 to 99 touches | real (D6.3); a drag shorter than 24 pt or one that ends outside the window: touch samples given to the app's map or tape | Unproven for those: that UIKit gives the view such a touch. What the map view and the tape make of one, and of a cancelled one, is shown by the XCTest `TouchTests`. |
| 66 pinch, 69 rotate and tilt | touch samples given to the app's map | XCUITest's pinch is off its centre by 5 pt (S1), its turn also pinches, and for the tilt it has no public gesture. Unproven: that UIKit gives the map the two fingers so. What the map view makes of two is shown by the XCTest `TouchTests`. |
| 86 keys | real, but `Enter`, `Escape` and `Backspace` as input to the app | They did not reach the app from outside (S5). |
| 92, 95 a day of the calendar | the picker's own value and event, set in the app; `Cancel` and `OK` are real taps | A tap on a day took over 3 s on one runner (S5). The clock's wheels (93, 96) are turned for real. |
| 87, 188 accessibility actions | in-process: the agent reads `accessibilityCustomActions` of the real view and calls the action's handler | XCUITest cannot invoke a custom action. Unproven: VoiceOver's rotor showing them (manual check). |
| 102, 103 text | the accessibility label in Hands' snapshot | A text that is drawn cut off, covered or in the colour of its ground passes. Step 132 is not for iOS. Manual check (LOOK-5 text size). |
| 104 lines, 225 the debug box's counts | read in the app: the element's own `lines`; which of the box's lines had no room is told by comparing with the labels on the screen | A line that is drawn in another order or on the line of another passes. |
| 109 keyboard focus | read in the app: UIKit's first responder and its frame | XCTest does not say which field has the focus. |
| 115 to 117 date and clock dialogs | read from the view: the day, the wheels and the range of the system's `UIDatePicker` that is on the screen | |
| 127, 129, 130, 229 touch targets | the accessibility frame of the control in Hands' snapshot | A hit area smaller than its frame passes: SwiftUI's hosting view answers a hit test for all its controls itself, so asking it proves nothing. |
| 139, 147 to 160, 236, 237, 261 readable states | read in the app: `Element.states` and `symbol`, which the views draw from | A view that draws something else than its element says passes these steps; pixels (135 to 137, 144 to 146, 230) and the self-test's scenario per state (D6.2) stand against it. |
| 135 to 137, 140, 144 to 146, 230, 235 pixels | the app's own window drawn to sRGB, in the app (S2) | Exact on the iPhone 17; the iPad was not measured. |
| 141, 142, 247 camera | read in the app | |
| 143 north-up and flat | read from the view: the turn and the tilt of what the map view shows | |
| 144, 145 the overlay's classes | pixels, judged with the `Overlay opacity` that the scenario's own steps have set | |
| 206, 241, 242, 248 records | read in the app: the hook counts positions, computations and reads of tiles where the app's code does them | Work that the app's code does not report is not counted. |
| 238 to 240 the frames of the map | read from the view: what the map view's layers hold, noted in each frame | Not the pixels of past frames: a frame is gone when the step reads it. |
| 177 to 180, 260 stored data | read in the app, through the app's own `SunshineData`; 260 from the list on the screen, or from the page's model while it is closed | A fault that writes and reads alike passes. The formats have unit tests. |
| 111 to 113 opened outside | seam (`SystemServices.open` records) | Opening Safari or Settings would leave the app. |
| 161 keep screen on | seam records `keepScreenOn`; `SunshineApple` sets `isIdleTimerDisabled` | |
| 182 no progress notification, 31 the notification permission dialog | real: Hands reads SpringBoard: its banners, and any question of the system but the one for the location. The boundary check (rule `notifications`) forbids the system's calls | iOS shows no banner without a permission, and nobody gives it: an app that began to notify would show itself by its question, not by a banner. |
| 183, 259, 263 | host reads the installed bundle and container | They are the harness app's. `app.mjs` holds the identity and the keys of both apps' `Info.plist` to the same values. |
| 194 to 198 timing | real time on the simulator, the Release build (D10) | A simulator on a 3-core runner is not an iPhone. |
| 199 to 201 cases | the driver, on Linux and on macOS, and once inside the simulator (D10) | |

Steps 30, 40, 47, 50, 53 and the others that STEPS marks as not for iOS have no definition. The
16 iOS steps that no iOS scenario uses today (210, 65, 80, 98, 104, 125, 134, 140, 229, 153,
162, 164, 166, 167, 171, 178) get definitions and a self-test scenario each (G12).

#### D6.7 The stub and the self-test

`SunshineAgent/Stub/` is a second, tiny "app" behind the same `Element` types and seam: a page
with one element of every role, a map scene that draws stated colours, timers, requests and jobs
on command. The harness app shows it instead of Sunshine when launched with `--stub`; the model
device builds it directly. `ios/harness/selftest/*.feature` hold, for every step definition, at
least one scenario that must pass and one that must fail against it (QA-2: a harness that cannot
fail proves nothing), with the expected outcome in the scenario's tag (`@expect-fail: <message
part>`). `sunshine-test selftest` runs them and fails unless every outcome is the expected one.
It runs on the model on Linux (all model steps) and on the simulator (`ios-selftest`, all
steps).

#### D6.8 Runner, report and limits

- Features: the driver reads `openspec/specs/**/features` as the generator wrote them for
  `--platform ios` (the generated files are made by `tools/spec/` in CI and locally; D2).
  `features.mjs` lists them; the driver's Gherkin reader takes exactly the format of STEPS 2.
- A step definition is registered by its step number and pattern from `vocabulary.json`:
  `steps.register(26) { world, device, args in … }`. At start the driver fails if a step on iOS
  has no definition, has two, or if a definition's parameters differ from the vocabulary's.
- The report is the format of `docs/test-report.md`, one part per shard, written after every
  scenario (a crash of the driver loses one scenario at most), merged by `tools/checks/` as the
  other platforms' are. A scenario's entry has its real duration, the seed, the device, and for
  a failure the step, the message, the idle report and a screenshot's file name.
- Real-time limits: 240 s of waiting for idle per step (300 s for the whole-day step; STEPS 5.5),
  360 s per scenario, 1200 s for one with a device restart (over 12 min once, round 10). A timing step has
  600 s, a timing scenario 1200 s (16 whole days a step; rounds 9 and 10). A scenario over its limit fails; the
  process is restarted. What XCTest, `simctl` and the process's start take is no waiting for idle:
  it counts for the scenario, and `<part>.times.txt` says it.
- `--only <rule|scenario|capability|case>`, `--failed-in <report>`, `--shard i/n`
  (by `weights.json`, written from a run's durations by `weights.mjs`), `--device model|simulator`,
  `--seed`, `--fresh-process`, `--list`, `--list-missing` (steps on iOS without a definition) and
  `--allow-missing` (until the gate of wave 3 only).

#### D6.9 The spikes of wave 1

The orchestrator runs each on macOS CI from the generation branch (workflow `ios-spike.yml`, started
by a push that changes `ios/spikes/run.txt`, deleted in wave 7), on `xcode-27` and, where marked, on `macos-26`.
Package 01b writes them under `ios/spikes/` (deleted in wave 7), each a script that prints one
JSON line per measurement and a last line `DECISION S<n>: <A|B|…>` computed by the rule below;
the orchestrator records the line in `docs/generation/ios-spikes.md` and tells the packages of
wave 2. No spike's code becomes app code.

| Spike | Builds and measures | Decision rule |
| --- | --- | --- |
| **S1 links and Hands** | A stub app with the agent's link, Hands, a Swift driver on the host. Measures: connect time of both links; 200 taps, 200 drags of 300 pt, 50 pinches, 50 `typeText` of 12 characters, 200 snapshots of a 120-element screen; Hands kept for 30 min; `simctl launch` to first message; a fresh window in the kept process; the pinch's centre error on the anchor element. | **A** (real events) if median tap ≤ 0.6 s, drag ≤ 1.5 s, snapshot ≤ 0.5 s, nothing lost, Hands alive after 30 min. Per action over its limit: **B** for that action. Snapshot > 0.5 s: snapshots are taken only when a step reads the tree, and bounds come from the hook's layout report checked against one snapshot per scenario. Pinch centre error > 4 pt: pinches as touch samples. |
| **S2 pixels** | The stub draws the palette's colours, a 1 px line and an overlay image with hard cell edges. Reads them (a) in-process with `drawHierarchy` into an sRGB 8-bit context, (b) from `simctl io screenshot` converted to sRGB. On iPhone 17 and iPad. | **In-process** if every colour is exact (±0 per channel) and the layer-backed map view is in the image. Else **host screenshot** if exact after conversion within ±1. Else in-process `CALayer.render` for the map and report the difference. Also records ms per read: > 300 ms means pixel steps read one area, not the screen. |
| **S3 location** (both runners) | An app that requests when-in-use. Measures: does the alert appear on a fresh simulator; can Hands tap each of its buttons, the Precise toggle included; what `simctl privacy grant/revoke/reset` do while the app runs (does it end the process?) and before start; does "Allow Once" end at the next launch; can the Settings app's Precise switch be reached by Hands in ≤ 15 s. | Dialog **real** if it appears and is tappable in 20 of 20 on both runners, else seam. Approximate **real** if the toggle in the alert works 20 of 20, else through Settings if ≤ 15 s, else **seam**. A revoke that ends the process: mid-scenario changes of access restart the app and the step says so. |
| **S4 close and return** (both runners) | An app that saves a counter by `stateRestorationActivity`, and the same by SwiftUI's `@SceneStorage`. For each: Home then `simctl terminate` then icon; `requestSceneSessionDestruction` then start; `terminate` with `--discard-restoration`; the app switcher's swipe by Hands (drag from the bottom, swipe the card up). | Restoration: **scene activity** if the counter returns after a background kill 10 of 10 on both runtimes, else `@SceneStorage`, else the app's own file read only when the scene session is one the system connected again. Step 54: **scene destruction** if the counter is gone 10 of 10 after it; else the launch flag. If the swipe can be performed and the counter survives it on either runtime, that is APPLE-3 against the platform: reported to the product owner with the numbers (G1), and the scenarios keep STEPS 4.6 item 16's meaning. |
| **S5 device and toolchain** (both runners) | Prints `xcodebuild -version`, `swift --version`, `xcrun simctl list devicetypes runtimes`. Tries: a 375 × 667 device on each runtime; iPad windows of step 251's sizes (Stage Manager or windowed apps by `defaults`, else Split View by Hands); `content_size` for every category; reduce motion, bold text, increase contrast by `defaults write` + notification and whether `UIAccessibility` reports them without a restart; `UIDatePicker` wheels and calendar by Hands (time per pick); hardware keys; XcodeGen as a pinned binary (download + checksum, no brew); build time of an empty app and of the package with libwebp, cold and with the cache. | Each setting: **host** if it works 10 of 10, else **seam**. Window sizes without a device on a runtime: `not run` on that runtime with the reason, and the tag runs on the other runtime if it has one (G7). Pickers: Hands if ≤ 3 s a pick 20 of 20, else in-process value. Swift language version: the lower of the two runners' and the Linux container's (D1). Build cold > 6 min: `ios-build` caches DerivedData by the lock files' hash. |
| **S6 timing noise** | The Linux-proven reference loop (a horizon and an overlay day on the pinned tile sets, from package 01b's own throwaway code, not app code) built Release for the simulator; 10 runs each on 3 runners. | Sets the timing jobs' form (D10): bounds stay the spec's. If the spread max/min on one runner is > 1.5, a timing scenario takes the median of 5 instead of 3. If the simulator's median is over a bound that Linux meets by a factor 2, package 20 gets the finding before it starts. |

Until a spike is decided, packages build the preferred option; each fall-back is confined to the
files that the table of D6.6 and the briefs name, so that a late decision moves one package.

### D7 CI and the local check

The web's and Android's jobs are not touched. Every iOS job runs one `run.mjs` command, and each
command is a step of `scripts/verify-local.sh` (GEN-9), but `sim start` and the job `ios27`, which need
CI's machines. On Linux the script skips the macOS ones and says so in its summary.

#### D7.1 Jobs

Minutes are estimates: the Linux jobs' from the measurements on Linux (Context), the macOS jobs' from
rounds 6 to 8 (`docs/generation/ios-simulator-rounds.md`: 12 to 14 min before a job's first scenario,
10.4 s for a scenario). Round 9: `ios-process` 48 min, `ios-timing` 19; the devices and the restarts in one job
did not end within 60, so they are two. `ios27` has not been measured.
The first full run replaces them in `ios/README.md`. "Push" jobs run on every push; "PR" jobs on pull
requests and on `main`.

| Job | Runner | When | Command | Est. min |
| --- | --- | --- | --- | --- |
| `ios-checks` | Linux | push | `style`, `node --test ios/scripts/`, `build` | 3 |
| `ios-unit-core` | Linux | push | `unit --module CWebP,SunshineCore,SunshinePlatform` | 4 |
| `ios-unit-app` | Linux | push | `unit --module SunshineData,SunshineEngine,SunshineState,SunshinePresentation,SunshineApp` | 5 |
| `ios-unit-harness` | Linux | push | `unit --module SunshineAgent,SunshineHarness` | 5 |
| `ios-cases` | Linux | push | `cases` (96 cases, report check `--only cases`) | 3 |
| `ios-model-selftest` | Linux | push | `selftest --complete` | 3 |
| `ios-model` (2 shards) | Linux | PR | `scenarios --shard i/2`, then `verify-model-report.mjs` in `ios-model-report` | 5 each |
| `ios-build` | `macos-26-intel` | PR | `app`; uploads the harness app, Hands' runner, the delivered app's zip, the driver | 12 |
| `ios-selftest` (2 parts) | `macos-26-intel` | PR, after `ios-build` | `sim selftest --shard i/2 --complete`; part 1 also the XCTests | 37 each |
| `ios-scenarios` (5 shards) | `macos-26-intel` | PR, after `ios-build` | `sim scenarios --shard i/5` (892 scenarios) | 45 each at round 8's speed |
| `ios-process` (2 parts) | `macos-26-intel` | PR, after `ios-build` | `sim process --shard i/2` (the 63 scenarios that start a process, but step 60's) | 35 each |
| `ios-timing` | `macos-26-intel` | PR, after `ios-build` | `sim timing`, `sim cases` (part `cases-simulator`, checked `--only cases`, not part of the report) | 30 |
| `ios-devices` | `macos-26-intel` | PR, after `ios-build` | `sim devices --gallery`: the 10 scenarios of the tagged windows on three devices, and the gallery's views there | 40 |
| `ios-restarts` | `macos-26-intel` | PR, after `ios-build` | `sim restarts --gallery` (the 4 scenarios of step 60 and the views on the iPhone 17), `sim start` | 55 |
| `ios27` | `xcode-27` (Apple chip) | PR, after `ios-build` | builds with Xcode 27.1 for iOS 26.0 and later, and runs `harness/ios27.txt` on iOS 27 | 35 |
| `report-ios` | Linux | PR, after the simulator jobs | merges the parts, `report-check.mjs --platform ios` (docs/test-report.md section 6), `verify-ios27-report.mjs`, `ci-plan.mjs --all` | 2 |
| `ios-targeted` | `macos-26-intel` | by hand | DX-2, D7.4 | 12 + what it runs |

Sum on macOS: about 470 runner minutes for a pull request. GitHub runs 5 macOS jobs at once, so the
wall time is about: the build 12, then the five scenario parts together 45, then the two parts of the
self-test, `ios-process`, `ios-timing`, `ios-devices`, `ios-restarts` and `ios27` in the places that become free, 60.
**About 1 h to the scenarios' verdict and about 2 h to `report-ios`, without the wait for a runner.
DX-3's aim of 20 min is not met by this plan**, and cannot be with 5 concurrent macOS jobs and a build
of 12 min (G16). What keeps the everyday loop short instead: the Linux jobs (every push, each within 5
min) and `ios-model` show a logic failure before the first simulator boots. The levers: (1) shards by
measured weights (done); (2) fall-back B of D6.3 for taps if real taps dominate; (3) a DerivedData cache
for the build; (4) `ios-selftest` and `ios27` only on `main` and on pull requests that touch
`ios/Sources/SunshineHarness`, `SunshineAgent*`, `Hands/` or the workflow, which needs no rule's consent
but a change of `ci-plan.mjs --all`; (5) more concurrent macOS jobs, which only the product owner can buy.

**As built (22 December 2026):** macOS runners were so scarce on the first day (a job waited 5 to 46
min, and about half of them were dropped) that the jobs run on the image that gets runners. **The final
run uses `macos-26-intel`**: Xcode 26.6 (`ios/.xcode-version`) and iOS 26.5, of APPLE-1's lowest version.
Every scenario of the platform's report comes from there; `ios27` alone runs on `xcode-27`. The
workflow's input `runner` can name `macos-26` for a run by hand, for every job but `ios27`.

The self-test, about 500 scenarios, is a job of its own after `ios-build`, `ios-selftest`, in two
parts (`sim selftest --shard i/2`): inside `ios-build` one simulator had to run all of them, and a round showed nothing before its end. The price: each part
waits for a runner of its own, on 22 December between 33 s and 14 min for an Intel one.

Round 8 measured the scenarios at 10.4 s each in the mean, after 12 to 14 min of preparation (the
boot, the install, the start of Hands). With the 892 scenarios of `ios-scenarios` that is 155 min:
five parts of 31 min, which take the five places that GitHub gives at once and end after about 45 min.
The two parts of the self-test and the other jobs follow in the places that become free. Six parts would
end 5 min sooner each, but one of them would wait for a place. In round 10 the machines differed by more
than half in their speed: one booted its simulator in 251 s and ran 179 scenarios in 24 min, another took
584 s and had run 155 of its 176 after 28 min, when the limit of 50 min ended it. So no scenario begins
after 80 min, and GitHub ends the job after 95: between them lie the last scenario, the logs and the upload.

Why build once: the simulator jobs download one artifact (the two `.app` folders, the
`Hands-Runner.app` with its `.xctestrun`, the driver's binary) and run `xcodebuild
test-without-building`; nothing compiles in a shard. Why `ios-process` is its own job: its
scenarios cost a process start each (9 to 14 s) and would make the shards uneven.

The small job on the newest iOS, `ios27`: the main run covers the lowest version of APPLE-1, so this one
shows that the app also works on iOS 27. `harness/ios27.txt` lists about 65 scenarios by name, one to
three per capability and those of `platform-ios` that an iPhone 17 can run; a unit test of the scripts
fails if a listed name no longer exists. It builds the app itself, because Xcode 27 is on GitHub's image
`xcode-27` alone, whose Macs have an Apple chip: the input `runner` does not change it. A targeted run
with the runner `xcode-27` runs on iOS 27 too. `SUNSHINE_XCODE`
in the job names the image's version, and `setup` fails when the image has another one. Its report part
is `ios27` and is not merged into the platform's report (one scenario, one result): `report-ios` checks
it complete against the list. Considered: the main run on iOS 27 and the small one on iOS 26, as first
planned; then all other macOS jobs would wait for the runners that hardly come.

A job that is switched off in `harness/ci.json` is green or skipped with nothing run. So `report-ios`
runs for every pull request whose build succeeded, and fails while a job is off, with its name
(`ci-plan.mjs --all`).

The delivered app's start, `sim start`: every scenario runs the harness app, so nothing else would show
that `Sunshine.app` starts. It is the last command of `ios-restarts` and not a step of `ios-build`,
because it boots a simulator (1 to 5 min) and every macOS job waits for `ios-build`. It installs the app
that `ios-build` packed, starts it, and wants after 20 s that its process lives and that at least 1 % of
the screen between the bars of iOS has another colour than the commonest (a slow Mac gets 120 s to
draw). Then another app comes in front, Sunshine is ended, and the same must hold for a second start,
which finds what the first one stored. It does not get the scene's state: iOS gives that only to a start
from the icon (S4), which the process scenarios have.

The delivered app knows only the real servers, which a test must not call (QA-6), and a simulator uses
its Mac's network. So the runner, which GitHub throws away, is first cut off from the three servers:
`/etc/hosts` leads their names to the machine itself, and the packet filter refuses the addresses they
had, because iOS may also take addresses from a name's HTTPS record in DNS, which `/etc/hosts` does not
hide (`tiles.mapterhorn.com` has one). Before each start the script tries every name and every address;
if one answers, the app is not started and the step fails. While the app runs, a connection that leads
off the machine fails the step too. Considered: a proxy setting of the Mac (we do not know whether iOS
goes around a dead proxy), and a filter for the whole network (the runner would lose GitHub).

#### D7.2 A job that got no runner

GitHub drops a queued macOS job after about 15 min "due to capacity constraints" (measured
twice). That is not a failure of the code, and a red run that nobody reads right is worse than a
slow one. Rule, carried out by `node ios/scripts/ci-rerun.mjs <run id>` (the orchestrator runs it
when a run ends red; the closers too):

1. It reads the run's jobs through `gh`. A job counts as runner-less when it failed or was
   cancelled with no step started and no runner name.
2. If every failed job is runner-less, was skipped because it needed one that was, or is `report-ios`,
   which then lacks a part (a scenario that failed makes its own job red as well), it runs
   GitHub's `rerun-failed-jobs` for the run, appends a row (run, jobs, time) to
   `docs/generation/ios-ci-notes.md`, and exits 0. At most 3 times per commit.
3. If any job failed with a step started, it reruns nothing and exits 1: a real failure is never
   retried into green (QA-3: a scenario has one result per run).

Alternative considered: a `workflow_run` workflow that reruns by itself. Rejected: it runs only
from the default branch, which a run never changes before the merge; and an unattended rerun
loop spends macOS minutes without anyone seeing why.

#### D7.3 Simulators

`ios/harness/simulators.json` names the device type of each window that a scenario states, written by
package 05 from S5's listing:

| Window (tag) | Device type |
| --- | --- |
| untagged (the reference window of STEPS 3) | iPhone 17 |
| `@window-402x874` | iPhone 17 (its own size; checked against the device at start) |
| `@window-440x956` | iPhone 17 Pro Max |
| `@window-375x667`, `@window-667x375` | iPhone SE (3rd generation), portrait and landscape |
| `@window-820x1180`, step 251 | iPad (A16), full screen and windowed |

`simulator.mjs` creates the device by type and runtime identifier, boots it, waits for
`bootstatus`, sets the status bar's time to 09:41 (the app does not read it), and deletes it at the
end. One simulator per runner (two failed on iOS 26). If a type is missing on a runtime, the
command ends with 2 and the window's scenarios are missing in the report (G7), which its check
finds incomplete.

#### D7.4 Targeted runs (DX-2)

`gh workflow run ci.yml --ref <branch> -f platform=ios -f select=<rule|name|capability|case|failed-scenarios|failed-cases|suite> -f value=<…>`
starts `ios-targeted` alone: it builds (or takes the build artifact of the given run with
`-f build_run=<id>`), boots the device that the selection needs, and runs `sim scenarios` with the
selector. On Linux the same selectors work with `run.mjs scenarios` and `run.mjs cases` without
CI. `failed-scenarios` and `failed-cases` take the id of an earlier run; cases run on Linux. The inputs reach a script through the
environment only, as the other platforms' do.

#### D7.5 Screenshots and the gallery

There is no Apple Developer account and no iPhone in this run, so the product owner sees the app
through CI: (1) every failed step's screenshot, in the shard's artifact, named in the report;
(2) `ios-devices` and `ios-restarts` make the gallery with `--gallery` (alone: `sim gallery`): the list `harness/gallery.json` (about 40 views: every page, every dialog, the panel's states, the device in dark mode (the app stays light, LOOK-1), the smallest phone, the largest, iPad
full and windowed, text size 310 %) as PNG files with an `index.html`; the artifacts
`ios-gallery-devices` and `ios-gallery-restarts` are kept 30 days;
(3) `ios-build` uploads the delivered simulator build, which runs in any Mac's simulator
(`ios/README.md` says how). The 39 manual checks of QA-7 stay open and are listed in the report.

#### D7.6 Trust-critical files (QA-8)

Package 02 and those after it add their rows to `docs/trust-critical-files.md` as they create
the files, and `node tools/checks/trust.mjs --check` holds the list complete: the step
definitions (`ios/Sources/SunshineHarness/Steps/**`), the case runner (`…/Cases/**`), the report
writer (`…/Report/**`), the world's servers and clock (`…/World/**`, `SunshineAgent/Simulated/**`),
the test configuration (`ios/harness/**`, `ios/scripts/*report*.mjs`, `ci-rerun.mjs`,
`shards.mjs`), Hands (`ios/Hands/**`), and the pins (`ios/.swift-version`, `.xcode-version`,
`tools.json`, `Package.swift` twice, `project.yml`, `Vendor/libwebp/VENDOR.json`).

### D8 Decisions a user could notice

Package 41 copies these into `docs/implementation-overview.md` as the iOS decisions (I1 …), with
whatever the packages added. Where the spec is silent the app does what the iPhone's user
expects, and where the Android app took a reading of the same sentence, the same reading.

| # | Decision | Why |
| --- | --- | --- |
| I1 | Version 0.1.0, build 100; name Sunshine; bundle identifier `com.sunshine.app`. | The product owner's terms; as Android. |
| I2 | Pages slide in from the right and leave by the back button of their top bar or a swipe from the left edge; dialogs are sheets from the bottom in a window less than 600 pt wide and centred cards in a wider one, dismissed by their buttons, a tap outside, or a swipe down. | APPLE-3's back; the platform's habits. The page host is our own so that its motion runs on the app's clock. |
| I3 | The date dialog holds the system's calendar, the clock dialog the system's wheels in 24-hour form whatever the device's setting; both have Cancel and OK and change nothing before OK. | INFO-4; the spec's times are 24-hour. |
| I4 | The map moves under the finger with the app's own drag, fling, pinch, double tap and two-finger tap; it never rotates or tilts. | VIEW-7, VIEW-8; overview decisions 6 and 7 for the timings. |
| I5 | No haptics, no sounds, no notifications; the app asks for no notification permission. | The spec names none; step 182. |
| I6 | Links open in the default browser; "Open settings" opens Sunshine's page in the Settings app. | APPLE-2. |
| I7 | The device is online while iOS reports a usable network path and nothing says that no internet is behind it. It counts as offline when requests to two of the three servers have failed without a word from them and none has answered since (one silent server may be down itself), or when a request finds no connection. From then on the app, while in front, asks every 4 s for one thing that waits (a map tile in view, a missing elevation tile, the text of the search), the servers and the tiles in turn, first the server that failed last; the first answer of any server, or a change of the path, ends it. | STATE-2: "offline" is no working internet, and the notice goes within 5 s of the return; iOS does not tell such a network from another, and says nothing when its internet returns. No request is sent only to see, and none reaches a server while there is no internet (NETW-8). |
| I8 | After the system ended the app in the background, the next start returns to where the user was (page, camera, selected time, open dialog). After the user closed it, it starts fresh (S4, G1). | VIEW-4, VIEW-5, APPLE-3. |
| I9 | A region download goes on in the background as a continued-processing task that iOS shows with its progress; if iOS refuses or stops it, the download pauses and goes on when the user returns. | APPLE-3, REG-5. |
| I10 | Location: "While Using the App" only; with approximate access the app shows what APPLE-2 says; the dot never shows a direction. | APPLE-2, POS-4. |
| I11 | Settings follow the device's backup; maps, elevation tiles, regions, saved places, the last view, the opened details and the dismissed hint stay on the device. | PRIVACY-3, KEEP-1; overview A21. |
| I12 | Text follows the device's text size up to the largest accessibility size; at large sizes the layout gives way in VIEW-11's order. | LOOK-3, APPLE-3. |
| I13 | On an iPad the app runs in any window size and shows the wide layout from the width that the spec names. | APPLE-1, VIEW-10. |
| I14 | The search field has the Search key, no autocorrection and no capitalisation. | FIND-1; place names are not dictionary words. |
| I15 | On a memory warning the app drops its in-memory tiles and the kept days of the overlay; nothing the user sees changes but the time to show them again. | Everyday behaviour the spec is silent on (GEN-6). |
| I16 | The app's icon is a disc of Sun with an Ink edge on Fog, drawn from the palette; there is no designer's icon. | LOOK-1's palette. |
| I17 | The interface is English with the spec's own formats, whatever the device's language and region. | The spec's texts; step 49's scenarios. |

### D9 Contradictions and gaps, with the reading taken (GEN-6)

Each is also a row of `docs/generation/findings.md` (package 01 adds them), so that the product
owner sees them in one place.

| # | What | Reading taken |
| --- | --- | --- |
| G1 | APPLE-3 and STEPS 4.6 item 16 expect iOS to discard the scene's state when the user closes the app. The probe saw the state survive a swipe on iOS 26. | The scenarios mean item 16: closed = process ended and state discarded. S4 measures the real swipe again, with a start from the icon. If the state survives, the app cannot tell the two ends apart; the product owner hears it with the numbers, and the app is not bent to fake it. |
| G2 | APPLE-3 asks for a continued-processing task; the simulator refuses it on both versions. | Seam `BackgroundWork` (step 255, STEPS 4.6 item 17); the real task is compiled, reviewed and a manual check. Without an iPhone in this run it is never executed: stated in the report. |
| G3 | Approximate access cannot be set by any command the probe found. | S3; fall-back the seam (D6.6). |
| G4 | Positions with accuracy, age and S cannot come from the simulator. | The seam gives positions; the permission is real. |
| G5 | Steps 42 ("clears the app's data") and 60 ("the device restarts") have no iOS meaning in the spec. | 42 = the app is removed and installed again (how an iPhone's user clears data). 60 = the simulator shuts down and boots, the app is started from its icon; what is restored is what iOS restores. |
| G6 | "Allow Once" ends when iOS says the session has ended, which is not an instant a test can state. | The scenario's next launch after a process end asks again, as iOS does; S3 confirms. |
| G7 | A stated window may have no device on a runtime (375 × 667 on iOS 27). | `not run` with the reason on that runtime; never a scaled window, which would prove nothing about the device. |
| G8 | DX-1 asks that a new session can run the app locally; an iOS app needs a Mac with Xcode, and this run's machine is Linux. | `ios/README.md` gives both: everything on Linux (build, unit, cases, model run) and the Mac's commands; CI's artifact is the runnable app. |
| G9 | GEN-9's local check cannot run the macOS jobs on Linux. | `verify-local.sh` runs every Linux step and lists the skipped macOS steps by name; a pull request is ready only when CI is green, as GEN-9 says anyway. |
| G10 | 6.15's steps read what a screen reader would announce; VoiceOver cannot run in the simulator. | The accessibility tree is read (real); "the screen reader is on" is a seam value. VoiceOver itself is a manual check. |
| G11 | STEPS 4.6 item 15 asks that the UI toolkit's clock be S; UIKit has none to set. | The app times nothing through UIKit (D5.2); what remains on real time is drawing, as STEPS 5.1 allows. |
| G12 | 16 steps on iOS are used by no iOS scenario. | They get definitions and self-test scenarios: the vocabulary is the contract (QA-1), and the next spec may use them. |
| G13 | Step 86's keys assume a hardware keyboard on a phone. | Return/Search on the software keyboard; other keys through a connected hardware keyboard as the simulator has it (S5). |
| G14 | Real touches cannot reach a point that a floating element covers; some scenarios state map points near the panel. | The step fails with "covered by <test id>" rather than tapping through: a user could not tap there either. Of two fingers (66, 69) the place of each counts, and the middle between them. If a spec scenario does that, it is reported, not worked around. |
| G15 | The time zone of step 2 cannot be set per app on a simulator. | The clock seam gives the zone (D5.2). |
| G16 | DX-3's 20 min for a pull request's checks. | Not met on this plan (D7.1): reported with the numbers after the first full run. |

### D10 Performance and the timing tests

- **Bounds.** The bounds of section 4 (BUDGET-*) are the spec's and are asserted as the
  scenarios state them, by steps 194 to 198, on the Release build. Nothing is relaxed for the
  simulator (QA-2); a bound that the simulator misses stays red and is reported with the
  measurement on Linux beside it.
- **Horizon** (`traceHorizon`): the ray march of `spec/notes.md` over 1440 azimuths with
  distance bands of doubling step and DEM zoom, the exact early end by `heightBound` (a ray
  stops when even the bound could not raise the angle), heights read through a per-thread
  tile cursor (no lock per sample), `Float` heights and `Double` geometry. Azimuth ranges run in
  parallel on the compute threads. Alternative considered: a sweep over tiles in polar order;
  the notes measured the march as faster for a single point.
- **Overlay** (`computeOverlay`): each cell follows its own line to the sun, as TERR-4 defines it,
  and skips blocks of terrain by their maxima; cancellation is checked every 64 cells. A pan
  reuses the cells of the kept lattice (`reuse:`), and a day's steps share the decoded tiles.
  Parts of the grid run in parallel on the background lane; the selected instant's step runs
  first on the selected lane (OVL-7). Measured in release on one thread with the tiles in memory:
  a whole day at the reference view 10.3 s (December) and 12.6 s (June) against 110 s, a step in
  `Normal` 81 to 118 ms against 500 ms. Planned first and not needed: sweeping the cells in
  strips along the sun's azimuth with far terrain taken once per bundle, which is faster but no
  longer exact.
- **Decoding and memory.** A tile decodes in about 3 ms on Linux (measured); decoded tiles are
  1 MiB each (`Float32`), kept in an LRU of 256 MiB, dropped on a memory warning (I15). While a
  day is shown that needs more, the LRU grows to what the day needs and 64 MiB beside it, up to
  672 MiB; after a memory warning it stays at 256 MiB. A phone's day at zoom 11 needs up to 221
  tiles, one on the largest iPad up to 584. Measured there on Linux (1032 × 1376 pt, zoom 11, 21
  December, 4 cores): with 256 MiB a day decoded 46 590 tiles and peaked at 696 MiB, with room for
  the day 532 tiles, each once, and 602 MiB; a step after a pan by half the view decoded 214.
  Considered and not taken: heights in 16 bits, which every part would unpack into 1 MiB of its
  own. Tile images for the map are decoded by ImageIO off
  the main thread and kept by `MapTiles`.
- **Frames.** The map draws by moving layers; no drawing code runs per frame on the main
  thread. The hook's `FrameReport` (camera, time, layers) is what steps 238 to 240 read.
- **Where timing is tested.** `ios-timing` on the simulator of the `macos-26-intel` runner (4 cores):
  each timing scenario runs alone, after a warm-up run that is not counted, as the median of 3
  (5 if S6 says so), with the tiles cold where step 194 says so. Its part of the report is the
  one that counts. `run.mjs timing` on Linux gives an implementer the same works in seconds, as
  a reading only. The works are the engine's own entry points (`Works`), not copies.
- **Cases twice.** The 96 cases run on Linux in every push (`ios-cases`) and once in the
  simulator per pull request (`cases-simulator`): the same `SunshineCore` compiled for the
  simulator's CPU by Xcode's Swift. A difference between the two is a finding about floating
  point or the toolchain and fails the job.

## Risks / Trade-offs

- **Apple code is written without a compiler.** The helpers are on Linux; `SunshineUI`,
  `SunshineApple`, `SunshineAgentApple`, `App/` and `Hands/` compile only in CI. → These hold
  no decision (D4.7) and use a named subset of SwiftUI (`packages/00-common.md`); everything
  else is portable and tested on Linux; each gate has a macOS round with fix tasks
  (`tasks.md`); the packages with the most Apple code (05, 42, 19) start first in their waves.
  This is the plan's largest risk: budget two to three compile rounds per wave.
- **Nobody in the run can run macOS.** Every simulator fact arrives through CI, 30 to 50 min a
  round, 5 jobs at once. → The portable split and the model device move most failures to Linux;
  wave 2 ends with a real simulator run of the stub, so the link, Hands and the build are proven
  before 30 packages depend on them; closers are planned by capability with targeted runs.
- **The model run passes and the simulator fails** (a view that does not draw its element, a
  SwiftUI layout that differs from `Layout.swift`). → Views are thin by rule (D4.7); the
  self-test proves that pixel and snapshot steps fail a lying hook; wave 4's gate is a simulator
  run of the finished capabilities, not only the model's.
- **Real touches are slow or flaky on the shared runners.** → S1's rule and fall-back B per
  action; the report says which was used.
- **The kept process leaks state between scenarios.** → D6.5's five proofs; a leak restarts the
  process and is reported.
- **Swift 6 concurrency checking slows implementers down.** → The app has one model: main actor
  plus `Tasks`; `00-common.md` gives the three patterns that compile. If S5 finds the runners'
  Swift too old for a feature, the language features used are the common subset.
- **`@Observable` classes read from SwiftUI across a package boundary on Linux and on iOS behave
  alike only in what Observation specifies.** → Presentation's tests use
  `withObservationTracking` on Linux; views read properties only.
- **macOS minutes**: about 160 per run of a pull request; a busy day of closers can queue. →
  Linux first; targeted runs; `ci-rerun.mjs` never loops.
- **APPLE-3's background task and step 54 may not be provable or even true on the platform.** →
  G1, G2: reported, modelled, manual checks named.
- **Our own gestures and page host feel unlike the system's.** → They follow the system's
  measured constants where the spec is silent (edge swipe from 20 pt, fling deceleration 0.998
  per ms); the product owner tries them in the simulator build.
- **XcodeGen or the runner image changes under us.** → Pinned binary with checksum; the runner's
  label names the Xcode; `setup` fails on another version with the two versions in its message.

## Migration Plan

Nothing is migrated: `ios/` is new, and no other platform's file changes but the shared ones
that the briefs name (`.github/workflows/ci.yml` by packages 01, 05 and 40, in their own
job blocks; `scripts/verify-local.sh`; `CLAUDE.md`'s table; `docs/`). The change is built on the
branch of the run in waves (`tasks.md`), merged by the orchestrator package by package; one pull
request at the end, which the product owner reviews and merges (GEN-5). To back out: the branch
is not merged. `ios/spikes/`, `ios-spike.yml` and `ios-runners.yml` existed from wave 1 to wave 7 only.

## Open Questions

Decided by the spikes, not by people: S1 to S6 (D6.9). For the product owner, none blocks the
run; these are reported at its end:

1. G1: if a user's close keeps the scene's state on iOS, should APPLE-3 change, or should the
   app give up system restoration for its own?
2. G2 and the 39 manual checks need an iPhone and an Apple Developer account.
3. G16: more concurrent macOS jobs would bring the pull request's time towards DX-3's aim.
