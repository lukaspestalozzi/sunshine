import SunshineCore
import SunshinePlatform

extension FakePlatform {
  /// The horizon at 0° everywhere, in place of a computed one. A whole app over a platform without
  /// threads needs it: its computations run on the test's own thread, where one that waits for an
  /// elevation tile would wait for ever.
  func withStatedHorizon() -> FakePlatform {
    let flat = StatedHorizon(lower: [Float](repeating: 0, count: Horizon.azimuths))
    hook.stateHorizon { _ in flat }
    return self
  }
}
