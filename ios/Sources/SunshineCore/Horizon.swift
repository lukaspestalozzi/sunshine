// The horizon of a position (TERR-4, TERR-5). Stub: package 15 writes the bodies.

/// The angle of the terrain in 1440 directions: 0°, 0.25°, … from north, clockwise.
public struct Horizon: Sendable, Hashable {
  public static let azimuths = 1440

  /// Degrees; the lower bounds where data was missing.
  public var lower: [Float]
  /// The upper bounds; nil when the horizon is complete.
  public var upper: [Float]?
  /// Metres.
  public var groundHeight: Double

  public init(lower: [Float], upper: [Float]? = nil, groundHeight: Double) {
    self.lower = lower
    self.upper = upper
    self.groundHeight = groundHeight
  }
}

/// Traces the horizon, or only the azimuths of `towards`. nil: no ground height, or cancelled.
public func traceHorizon(
  at p: LatLon, _ reader: any TerrainReader, towards azimuths: ClosedRange<Double>?, cancel: CancelFlag
) -> Horizon? { nil }

/// The bounds of the angle in any direction, between the grid's azimuths.
public func horizonBounds(_ h: Horizon, azimuth: Double) -> (lower: Double, upper: Double) { (-90, 90) }
