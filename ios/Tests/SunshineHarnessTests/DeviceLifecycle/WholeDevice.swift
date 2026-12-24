import Foundation
import SunshineAgent
import SunshineCore

@testable import SunshineHarness

/// The model with what only a simulator has, as a double of it: a text size, a dark mode, a scale, an
/// installation, a restart. With it the definitions whose steps are `model: false` run on Linux too; it
/// proves the definitions, never a device.
@MainActor
final class WholeDevice: Device, DeviceSystem, AppProcess, Side {
  let model: ModelDevice
  private(set) var log: [String] = []
  /// What UIKit would say.
  private(set) var reading = DeviceReading()
  private var dark = false
  /// Why the system would not give the app its state back.
  var lost: String?

  init(folder: String) { model = ModelDevice.stub(folder: folder) }

  nonisolated var kind: DeviceKind { .simulator(runtime: "a double", type: "of an iPhone") }
  nonisolated var side: any Side { self }
  nonisolated var touch: any Touch { model.touch }
  nonisolated var screen: any Screen { model.screen }
  nonisolated var system: any DeviceSystem { self }
  nonisolated var process: any AppProcess { self }

  // MARK: The agent, with the harness app's own reading

  func send(_ r: SideRequest) async throws -> SideResponse {
    guard case .read(.other(name: "harness-device", values: _)) = r else { return try await model.side.send(r) }
    return .answer(.texts([String(decoding: try JSONEncoder().encode(reading), as: UTF8.self)]))
  }

  // MARK: The process

  var isRunning: Bool { get async { await model.process.isRunning } }
  func start() async throws { try await model.process.start() }
  func missingState() async throws -> String? { lost }
  func end(_ how: EndKind) async throws {
    log.append("end \(how.rawValue)")
    try await model.process.end(how == .powerLoss ? .whileStoring : how)
    if how == .powerLoss { try await restart() }
  }

  // MARK: What the model cannot do

  func prepare(window: WindowMetrics) async throws {
    (reading, dark) = (DeviceReading(), false)
    try await model.system.prepare(window: window)
  }
  func setTextSize(percent: Double) async throws -> Double {
    let size = DynamicType.nearest(to: percent)
    reading.textSize = size.category
    return size.percent
  }
  func set(_ setting: DeviceSetting, on: Bool) async throws {
    switch setting {
    case .darkMode: dark = on
    case .reduceMotion: reading.reduceMotion = on
    case .screenReader, .twelveHourClock: log.append("\(setting.rawValue) \(on)")
    }
  }
  func isDark() async throws -> Bool { dark }
  func setLanguage(_ name: String) async throws { log.append("language \(name)") }
  func displayScale() async throws -> Double { 3 }
  func installUpdate() async throws {
    log.append("update")
    try await model.process.end(.discarded)
  }
  func restart() async throws {
    log.append("restart")
    guard await !model.process.isRunning else { throw SideError(.broken, "the app runs over the restart") }
  }

  // MARK: The model's

  func setWindow(width: Double, height: Double, aboutThatSize: Bool) async throws {
    try await model.system.setWindow(width: width, height: height, aboutThatSize: aboutThatSize)
  }
  func rotate(to o: Orientation) async throws { try await model.system.rotate(to: o) }
  func setLocationAccess(_ access: LocationAccessState) async throws {
    try await model.system.setLocationAccess(access)
  }
  func locationDialog() async throws -> LocationDialog? { try await model.system.locationDialog() }
  func answerLocationDialog(_ answer: LocationDialogAnswer) async throws {
    try await model.system.answerLocationDialog(answer)
  }
  func leaveApp() async throws { try await model.system.leaveApp() }
  func returnToApp() async throws { try await model.system.returnToApp() }
  func appIsInFront() async throws -> Bool { try await model.system.appIsInFront() }
  func clearData() async throws { try await model.system.clearData() }
  func clearCache() async throws { try await model.system.clearCache() }
  func keyboardIsShown() async throws -> Bool { try await model.system.keyboardIsShown() }
  func otherAlerts() async throws -> [String] { try await model.system.otherAlerts() }
  func notifications() async throws -> [String] { try await model.system.notifications() }
  func installedApp() async throws -> InstalledApp { try await model.system.installedApp() }
  func backupHolds(_ data: KeptData) async throws -> Bool { try await model.system.backupHolds(data) }
}
