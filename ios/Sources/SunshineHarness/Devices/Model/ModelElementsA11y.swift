import SunshineAgent

/// The model's part of steps 101 to 123 and 185 to 188 beyond the snapshot. Package 11.
extension ModelSystem {
  func keyboardIsShown() async throws -> Bool { throw ModelDevice.cannot("the on-screen keyboard") }
}

extension ModelScreen: PlacedScreen {
  /// The window, and what the app's own layout has put somewhere: a row of the model's list is no
  /// place on a screen.
  func placed() throws -> Set<Int> {
    let app = try process.app()
    return Set(
      try read().enumerated().filter { _, one in one.element.map { app.hostedFrame(of: $0) != nil } ?? true }
        .map(\.offset))
  }
}
