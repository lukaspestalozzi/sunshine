import SunshineAgent

/// The model's part of steps 100 to 123 and 185 to 188 beyond the snapshot. Package 11 fills it.
extension ModelSystem {
  func keyboardIsShown() async throws -> Bool { throw ModelDevice.cannot("the on-screen keyboard") }
}
