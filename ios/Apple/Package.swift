// swift-tools-version: 6.2
// The package of the iPhone app's Apple code (design D2, D3): the views, the real platform and the
// app's side of the test build. It compiles only on macOS, for iOS 26 and later; `project.yml` links
// its products into the two app targets. Everything that decides something is in the package above
// it. Trust-critical (QA-8).
//
// The delivered app links SunshineUI and SunshineApple. SunshineAgentApple is for the harness app
// alone (`scripts/app.mjs` checks the delivered binary). There is no dependency from outside.
import PackageDescription

/// A target over modules of the portable package and of this one.
func module(_ name: String, _ portable: [String], _ own: [String] = []) -> Target {
  .target(
    name: name,
    dependencies: portable.map { .product(name: $0, package: "Sunshine") } + own.map { .target(name: $0) },
    swiftSettings: [.swiftLanguageMode(.v6)])
}

let package = Package(
  name: "SunshineApple",
  platforms: [.iOS(.v26)],
  products: [
    .library(name: "SunshineUI", targets: ["SunshineUI"]),
    .library(name: "SunshineApple", targets: ["SunshineApple"]),
    .library(name: "SunshineAgentApple", targets: ["SunshineAgentApple"]),
  ],
  dependencies: [.package(name: "Sunshine", path: "..")],
  targets: [
    module("SunshineUI", ["SunshineCore", "SunshinePresentation"]),
    module("SunshineApple", ["SunshineCore", "SunshinePlatform", "SunshineApp"]),
    module(
      "SunshineAgentApple", ["SunshineCore", "SunshinePlatform", "SunshineAgent"], ["SunshineApple", "SunshineUI"]),
  ]
)
