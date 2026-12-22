import SunshineAgent
import SunshineCore
import Testing

@testable import SunshineHarness

/// What the checks of STEPS 6.4 and 6.14 say of readings that the stub or the model cannot give: each
/// must be able to fail (QA-2).
@Suite("LocationStorage: the checks")
struct LocationStorageChecksTests {
  typealias Checks = LocationStorageChecks
  static let app = InstalledApp(
    bundleIdentifier: "com.sunshine.app", name: "Sunshine", version: "0.1.0", lowestSystem: "26.0",
    declaredKeys: ["CFBundleName", "NSLocationWhenInUseUsageDescription"])

  @Test("the location dialog is shown, with the text that the step writes")
  func dialog() throws {
    let open = LocationDialog(text: "Why.", offersPreciseAndApproximate: true)
    try Checks.locationDialog(open, isShown: true, text: nil)
    try Checks.locationDialog(open, isShown: true, text: "Why.")
    try Checks.locationDialog(nil, isShown: false, text: nil)
    #expect(throws: StepError.self) { try Checks.locationDialog(nil, isShown: true, text: "Why.") }
    #expect(throws: StepError.self) { try Checks.locationDialog(open, isShown: false, text: nil) }
    #expect(throws: StepError.self) { try Checks.locationDialog(open, isShown: true, text: "why.") }
    #expect(throws: StepError.self) { try Checks.locationDialog(open, isShown: true, text: "") }
  }

  @Test("the dialog must be open and offer both accuracies")
  func accuracies() throws {
    try Checks.offersBothAccuracies(LocationDialog(text: "", offersPreciseAndApproximate: true))
    #expect(throws: StepError.self) { try Checks.offersBothAccuracies(nil) }
    #expect(throws: StepError.self) {
      try Checks.offersBothAccuracies(LocationDialog(text: "", offersPreciseAndApproximate: false))
    }
  }

  @Test("a key for the location in the background is a request for it")
  func background() throws {
    try Checks.backgroundLocation(Self.app, isAsked: false)
    #expect(throws: StepError.self) { try Checks.backgroundLocation(Self.app, isAsked: true) }
    var asking = Self.app
    asking.declaredKeys.append("NSLocationAlwaysAndWhenInUseUsageDescription")
    try Checks.backgroundLocation(asking, isAsked: true)
    #expect(throws: StepError.self) { try Checks.backgroundLocation(asking, isAsked: false) }
  }

  @Test("a request at a lower accuracy is not the highest")
  func accuracy() throws {
    var reading = LocationReading()
    #expect(throws: StepError.self) { try Checks.highestAccuracy(reading) }
    reading.isReceiving = true
    #expect(throws: StepError.self) { try Checks.highestAccuracy(reading) }
    reading.wantsBestAccuracy = true
    try Checks.highestAccuracy(reading)
  }

  @Test("the size's tolerance is relative or in MiB, and none is exact")
  func size() throws {
    let mib = 1_048_576.0
    try Checks.size(bytes: 3 * mib, mib: 3, nil)
    #expect(throws: StepError.self) { try Checks.size(bytes: 3 * mib + 1, mib: 3, nil) }
    try Checks.size(bytes: 3.3 * mib, mib: 3, StepTolerance(value: 10, unit: "%"))
    #expect(throws: StepError.self) { try Checks.size(bytes: 3.4 * mib, mib: 3, StepTolerance(value: 10, unit: "%")) }
    try Checks.size(bytes: 2 * mib, mib: 3, StepTolerance(value: 1, unit: ""))
    #expect(throws: StepError.self) { try Checks.size(bytes: 2 * mib, mib: 3, StepTolerance(value: 1, unit: "s")) }
  }

  @Test("a place's title is compared code point by code point")
  func places() throws {
    let composed = "M\u{fc}rren"
    try Checks.places([composed, "Eiger"], .exactly(1), titled: composed)
    try Checks.places([composed, "Eiger"], .exactly(2), titled: nil)
    #expect(throws: StepError.self) { try Checks.places([composed], .exactly(1), titled: "Mu\u{308}rren") }
    #expect(throws: StepError.self) { try Checks.places([], .atLeast(1), titled: nil) }
  }

  @Test("a notification that is shown fails step 182")
  func notification() throws {
    try Checks.noNotification([])
    #expect(throws: StepError.self) { try Checks.noNotification(["Downloading offline map"]) }
    #expect(throws: StepError("the system asks `“Sunshine” Would Like to Send You Notifications`")) {
      try Checks.noNotification([], questions: ["“Sunshine” Would Like to Send You Notifications"])
    }
  }

  @Test("the installed app's identity and lowest system")
  func installed() throws {
    try Checks.identity(Self.app, "bundle identifier", is: "com.sunshine.app")
    try Checks.identity(Self.app, "name", is: "Sunshine")
    #expect(throws: StepError.self) { try Checks.identity(Self.app, "name", is: "sunshine") }
    #expect(throws: StepError.self) { try Checks.identity(Self.app, "application id", is: "com.sunshine.app") }
    try Checks.lowestSystem(Self.app, is: "iOS 26")
    var app = Self.app
    app.lowestSystem = "26.2"
    #expect(throws: StepError.self) { try Checks.lowestSystem(app, is: "iOS 26") }
    app.lowestSystem = "20.0"
    try Checks.lowestSystem(app, is: "iOS 20")
    #expect(throws: StepError.self) { try Checks.lowestSystem(app, is: "iOS 26") }
  }

  @Test("the fewest tiles whose share, rounded down, is the stated progress")
  func progress() throws {
    let part = World.StoredRegion.incomplete(percent: 40)
    #expect(try World.StoredRegion("incomplete at 40 %") == part)
    #expect(try World.StoredRegion("complete, downloaded 1 day ago") == .complete(agoMs: 86_400_000))
    #expect(throws: StepError.self) { try World.StoredRegion("incomplete at 100 %") }
    #expect(try part.keptTiles(of: 5) == 2)
    for tiles in [101, 137, 853] {
      for percent in 0..<100 {
        let kept = try World.StoredRegion.incomplete(percent: percent).keptTiles(of: tiles)
        #expect(kept * 100 / tiles == percent && (kept == 0 || (kept - 1) * 100 / tiles < percent))
      }
    }
    #expect(throws: StepError.self) { try part.keptTiles(of: 3) }
    #expect(throws: StepError.self) { try part.keptTiles(of: 0) }
    #expect(try World.StoredRegion.complete(agoMs: 0).keptTiles(of: 7) == 7)
  }
}
