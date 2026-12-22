// swift-tools-version: 6.0
import PackageDescription

// The reference loop of spike S6: a horizon and a day of an overlay on the pinned tiles, decoded by
// libwebp. Throwaway code of its own (design D6.9), not the app's. The driver puts libwebp's
// sources into Sources/CWebP before a build (shared/rig.mjs, `libwebp`).
let package = Package(
  name: "Loop",
  platforms: [.iOS("26.0"), .macOS("15.0")],
  products: [.library(name: "Loop", targets: ["Loop"])],
  targets: [
    .target(
      name: "CWebP", cSettings: [.headerSearchPath(".")],
      linkerSettings: [.linkedLibrary("m", .when(platforms: [.linux]))]),
    .target(name: "Loop", dependencies: ["CWebP"]),
    .executableTarget(name: "loop-cli", dependencies: ["Loop"]),
  ],
  swiftLanguageModes: [.v5]
)
