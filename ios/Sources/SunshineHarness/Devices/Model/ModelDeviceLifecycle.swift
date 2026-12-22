import SunshineAgent

/// The model's part of steps 44 to 49, 60, 209, 210 and 251: the window's size, which the app's own
/// layout reads, and nothing that only a screen, the system or an installed bundle could show. Leaving
/// and coming back are in `ModelDevice.swift`, the process's ends in `ModelProcess.swift`.
extension ModelSystem {
  private var window: WindowMetrics { process.agent?.window ?? .standard }

  /// The app hears of it as from its view; before a launch it is the window that the app will have.
  private func resize(to new: WindowMetrics) async throws {
    guard let agent = process.agent, new != window else { return }
    if case .failed(let error) = await agent.answer(.resize(new)) { throw error }
  }

  func setWindow(width: Double, height: Double, aboutThatSize: Bool) async throws {
    if aboutThatSize {
      // Every size: which ones the iPad gives, only the simulator knows.
      var new = window
      (new.width, new.height) = (width, height)
      return try await resize(to: new)
    }
    guard let new = WindowMetrics.fullScreen(width: width, height: height) else {
      throw ModelDevice.cannot("no device has a window of \(Int(width)) × \(Int(height)) pt")
    }
    // A running app stays on its device, whose window may have been made smaller on the iPad.
    let isSameDevice = new.hasSize(of: window) || new.hasSize(of: window.turned)
    let isSmallWindow = WindowMetrics.fullScreen(width: window.width, height: window.height) == nil
    guard process.agent?.app == nil || isSameDevice || isSmallWindow else {
      throw ModelDevice.cannot("the window of another device")
    }
    try await resize(to: new)
  }

  func rotate(to o: Orientation) async throws {
    guard (window.width > window.height) != (o == .landscape) else { return }
    try await resize(to: window.turned)
  }

  func setTextSize(percent: Double) async throws -> Double { throw ModelDevice.cannot("the text size") }

  func set(_ setting: DeviceSetting, on: Bool) async throws {
    switch setting {
    // The seam's: the step tells it, and the app hears of it there.
    case .reduceMotion, .screenReader: break
    case .darkMode, .twelveHourClock: throw ModelDevice.cannot("the \(setting.rawValue)")
    }
  }

  func isDark() async throws -> Bool { throw ModelDevice.cannot("the device's appearance") }
  func setLanguage(_ name: String) async throws { throw ModelDevice.cannot("the device's language") }
  func displayScale() async throws -> Double { throw ModelDevice.cannot("the display's scale") }
  func installUpdate() async throws { throw ModelDevice.cannot("an update of the app") }
  func restart() async throws { throw ModelDevice.cannot("a restart of the device") }
}
