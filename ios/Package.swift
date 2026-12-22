// swift-tools-version: 6.2
// The portable package of the iPhone app (design D2, D3): every module that needs no Apple
// framework. It builds and is tested on Linux and macOS; the package in `Apple/` and the project of
// `project.yml` depend on it. Every module of the design is here from the start, so that no later
// package of work changes this file. Trust-critical (QA-8).
//
// The tools version is the lowest that knows iOS 26: the app is built with Xcode 27.1 and, in the
// job `ios26`, with Xcode 26.6, whose Swift is older than Linux's. The language mode is 6 for
// every target; the toolchain itself is pinned by `.swift-version` and `.xcode-version`.
//
// A module depends only on the modules left of it in D3's table; `scripts/check-boundaries.mjs`
// holds the imports to that table. There is no dependency from outside and no unsafe flag.
import PackageDescription

let app = [
  "SunshineCore", "SunshinePlatform", "SunshineData", "SunshineEngine", "SunshineState", "SunshinePresentation",
  "SunshineApp",
]

func module(_ name: String, _ dependencies: [String]) -> Target {
  .target(
    name: name, dependencies: dependencies.map { .init(stringLiteral: $0) }, swiftSettings: [.swiftLanguageMode(.v6)])
}

func tests(_ name: String, _ dependencies: [String]) -> Target {
  .testTarget(
    name: name, dependencies: dependencies.map { .init(stringLiteral: $0) }, swiftSettings: [.swiftLanguageMode(.v6)])
}

/// libwebp's sources lie in `Vendor/libwebp`; the target's own files only include them
/// (`scripts/vendor-libwebp.mjs`). `WEBP_USE_THREAD` guards the start-up of its tables, so that
/// several threads may decode at once; it starts no thread of its own.
func webp(_ name: String, _ dependencies: [String]) -> Target {
  .target(
    name: name, dependencies: dependencies.map { .init(stringLiteral: $0) },
    cSettings: [.headerSearchPath("../../Vendor/libwebp"), .define("WEBP_USE_THREAD")],
    linkerSettings: [.linkedLibrary("m", .when(platforms: [.linux]))])
}

let package = Package(
  name: "Sunshine",
  platforms: [.iOS(.v26), .macOS(.v15)],
  products: [
    // For the package in Apple/ and the app targets. The delivered app links no product of the
    // last line (`scripts/app.mjs` checks its binary).
    .library(name: "SunshineCore", targets: ["SunshineCore"]),
    .library(name: "SunshinePlatform", targets: ["SunshinePlatform"]),
    .library(name: "SunshineData", targets: ["SunshineData"]),
    .library(name: "SunshineEngine", targets: ["SunshineEngine"]),
    .library(name: "SunshineState", targets: ["SunshineState"]),
    .library(name: "SunshinePresentation", targets: ["SunshinePresentation"]),
    .library(name: "SunshineApp", targets: ["SunshineApp"]),
    .library(name: "CWebPDecoder", targets: ["CWebPDecoder"]),
    .library(name: "CWebPEncoder", targets: ["CWebPEncoder"]),
    .library(name: "SunshineAgent", targets: ["SunshineAgent"]),
    .library(name: "SunshineHarness", targets: ["SunshineHarness"]),
    .executable(name: "sunshine-test", targets: ["sunshine-test"]),
  ],
  targets: [
    webp("CWebPDecoder", []),
    webp("CWebPEncoder", ["CWebPDecoder"]),
    .systemLibrary(name: "CSQLite", pkgConfig: "sqlite3", providers: [.apt(["libsqlite3-dev"])]),

    module("SunshineCore", ["CWebPDecoder"]),
    module("SunshinePlatform", ["SunshineCore", "CSQLite"]),
    module("SunshineData", ["SunshineCore", "SunshinePlatform"]),
    module("SunshineEngine", ["SunshineCore", "SunshinePlatform", "SunshineData"]),
    module("SunshineState", ["SunshineCore", "SunshinePlatform", "SunshineData", "SunshineEngine"]),
    module("SunshinePresentation", ["SunshineCore", "SunshinePlatform", "SunshineState"]),
    module(
      "SunshineApp",
      ["SunshineCore", "SunshinePlatform", "SunshineData", "SunshineEngine", "SunshineState", "SunshinePresentation"]),

    // Test builds only: the simulated platform and the app's side of the link; the driver.
    module("SunshineAgent", app),
    module(
      "SunshineHarness",
      [
        "SunshineCore", "SunshinePlatform", "SunshineState", "SunshinePresentation", "SunshineApp", "SunshineAgent",
        "CWebPEncoder",
      ]),
    .executableTarget(
      name: "sunshine-test", dependencies: ["SunshineHarness"], swiftSettings: [.swiftLanguageMode(.v6)]),

    tests("CWebPTests", ["CWebPDecoder", "CWebPEncoder"]),
    tests("SunshineCoreTests", ["SunshineCore", "CWebPDecoder", "CWebPEncoder"]),
    tests("SunshinePlatformTests", ["SunshineCore", "SunshinePlatform"]),
    tests("SunshineDataTests", ["SunshineCore", "SunshinePlatform", "SunshineData", "CWebPEncoder"]),
    tests(
      "SunshineEngineTests", ["SunshineCore", "SunshinePlatform", "SunshineData", "SunshineEngine", "CWebPEncoder"]),
    tests(
      "SunshineStateTests",
      ["SunshineCore", "SunshinePlatform", "SunshineData", "SunshineEngine", "SunshineState", "CWebPEncoder"]),
    tests("SunshinePresentationTests", app + ["CWebPEncoder"]),
    tests("SunshineAppTests", app + ["CWebPEncoder"]),
    tests("SunshineAgentTests", app + ["SunshineAgent", "CWebPEncoder"]),
    tests("SunshineHarnessTests", app + ["SunshineAgent", "SunshineHarness", "CWebPDecoder", "CWebPEncoder"]),
  ]
)
