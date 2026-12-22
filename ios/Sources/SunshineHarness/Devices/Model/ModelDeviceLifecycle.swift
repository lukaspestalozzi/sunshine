import SunshineAgent

/// The model's part of steps 44 to 49, 60, 209 and 210. Package 09 fills what D6.6 allows.
extension ModelSystem {
  func setWindow(width: Double, height: Double, aboutThatSize: Bool) async throws {
    throw ModelDevice.cannot("a change of the window")
  }
  func rotate(to o: Orientation) async throws { throw ModelDevice.cannot("a rotation of the device") }
  func setTextSize(percent: Double) async throws -> Double { throw ModelDevice.cannot("the text size") }
  func set(_ setting: DeviceSetting, on: Bool) async throws { throw ModelDevice.cannot("the \(setting.rawValue)") }
  func setLanguage(_ name: String) async throws { throw ModelDevice.cannot("the device's language") }
  func displayScale() async throws -> Double { throw ModelDevice.cannot("the display's scale") }
  func installUpdate() async throws { throw ModelDevice.cannot("an update of the app") }
  func restart() async throws { throw ModelDevice.cannot("a restart of the device") }
}
