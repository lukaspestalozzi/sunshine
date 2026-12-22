// TERR-4, TERR-5. Stubs: package 15 writes the bodies.

public struct Horizon: Sendable {
  public var lower: [Float]
  public var upper: [Float]?
  public var groundHeight: Double

  public init(lower: [Float], upper: [Float]?, groundHeight: Double) {
    self.lower = lower
    self.upper = upper
    self.groundHeight = groundHeight
  }
}

public func traceHorizon(
  at p: LatLon, _ reader: any TerrainReader, towards azimuths: ClosedRange<Double>?, cancel: CancelFlag
) -> Horizon? { nil }
public func horizonBounds(_ h: Horizon, azimuth: Double) -> (lower: Double, upper: Double) { (0, 0) }
