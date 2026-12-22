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
