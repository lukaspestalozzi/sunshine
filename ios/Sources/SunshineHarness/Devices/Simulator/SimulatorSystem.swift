import Foundation
import SunshineAgent

/// The device around the app. Package 42 adds the settings, the location's question, the iPad's
/// windows, the installations and the restart.
struct SimulatorSystem: DeviceSystem {
  let settings: SimulatorSettings
  let simctl: Simctl
  let hands: HandsClient
  let side: SimulatorSide
  let process: SimulatorProcess
  let screen: SimulatorScreen
  /// How long the scene may take to leave the front or to come back.
  var seconds = 20.0

  func prepare(window: WindowMetrics) async throws {
    let isOwn = window.width == settings.width && window.height == settings.height
    // STEPS 4.1's 400 × 850 stands for the iPhone of the untagged scenarios (design D7.3).
    let isDefault = window == .standard && settings.width == 402 && settings.height == 874
    guard isOwn || isDefault else {
      throw SideError(
        .notOnThisDevice, "\(settings.type) has no window of \(Int(window.width)) x \(Int(window.height))")
    }
    if await process.isRunning, try await !appIsInFront() { try await returnToApp() }
  }

  func leaveApp() async throws {
    try await hands.send(HandsCommand("home"))
    try await wait("harness-background", "the app did not leave the front with its state kept")
  }

  func returnToApp() async throws {
    guard await process.isRunning else { return try await process.start() }
    try await hands.send(HandsCommand("activate"))
    try await wait("harness-front", "the app did not come back to the front")
  }

  func appIsInFront() async throws -> Bool {
    guard await process.isRunning else { return false }
    return try await side.harnessBool("harness-front")
  }

  private func wait(_ query: String, _ otherwise: String) async throws {
    let end = Date(timeIntervalSinceNow: seconds)
    while try await !side.harnessBool(query) {
      guard end.timeIntervalSinceNow > 0 else { throw SideError(.broken, "\(otherwise) within \(Int(seconds)) s") }
      try await Task.sleep(for: .milliseconds(100))
    }
  }

  func displayScale() async throws -> Double { try await screen.window().scale }

  func keyboardIsShown() async throws -> Bool {
    try await screen.snapshot().contains { $0.role == "keyboard" && $0.isShown }
  }

  func installedApp() async throws -> InstalledApp {
    let folder = String(decoding: try await simctl.run("get_app_container", [settings.bundle, "app"]), as: UTF8.self)
      .trimmingCharacters(in: .whitespacesAndNewlines)
    let plist = try await Simctl.program(
      ["/usr/bin/plutil", "-convert", "json", "-o", "-", "\(folder)/Info.plist"])
    return try Self.app(infoJSON: plist)
  }

  static func app(infoJSON: Data) throws -> InstalledApp {
    guard let info = try JSONSerialization.jsonObject(with: infoJSON) as? [String: Any] else {
      throw SideError(.broken, "the installed app's Info.plist is no table")
    }
    func text(_ key: String) -> String { info[key] as? String ?? "" }
    return InstalledApp(
      bundleIdentifier: text("CFBundleIdentifier"), name: text("CFBundleDisplayName"),
      version: text("CFBundleShortVersionString"), lowestSystem: text("MinimumOSVersion"),
      declaredKeys: info.keys.sorted())
  }

  func setWindow(width: Double, height: Double, aboutThatSize: Bool) async throws { throw missing("the window's size") }
  func rotate(to o: Orientation) async throws { throw missing("turning the device") }
  func setTextSize(percent: Double) async throws -> Double { throw missing("the text size") }
  func set(_ setting: DeviceSetting, on: Bool) async throws { throw missing("the \(setting.rawValue)") }
  func setLanguage(_ name: String) async throws { throw missing("the device's language") }
  func setLocationAccess(_ access: LocationAccessState) async throws { throw missing("the access to the location") }
  func locationDialog() async throws -> LocationDialog? { throw missing("the location question") }
  func answerLocationDialog(_ answer: LocationDialogAnswer) async throws { throw missing("the location question") }
  func clearData() async throws { throw missing("removing the app") }
  func clearCache() async throws { throw missing("clearing the cache") }
  func installUpdate() async throws { throw missing("installing an update") }
  func restart() async throws { throw missing("a restart of the device") }
  func notifications() async throws -> [String] { throw missing("the notifications") }
  func backupHolds(_ data: KeptData) async throws -> Bool { throw missing("a backup") }

  private func missing(_ what: String) -> SideError { ConnectedSimulator.missing(what) }
}
