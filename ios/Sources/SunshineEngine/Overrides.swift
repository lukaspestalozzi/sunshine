// The stated horizon and the stated sun of a scenario (STEPS 4.3, step 202), from the hook of a
// test build; the delivered app has none. Stub: package 21 writes the body.
import SunshineCore
import SunshinePlatform

public struct Overrides: Sendable {
  private let source: (any EngineOverrides)?

  public init(platform: Platform) {
    source = platform.hook?.overrides
  }

  /// The horizon to use at a location in place of a computed one; the ground height stays the
  /// terrain's.
  public func horizon(at p: LatLon) -> StatedHorizon? { source?.horizon(at: p) }

  /// The sun to use at the selected location and instant in place of a computed one.
  public var sun: StatedSun? { source?.sun }
}
