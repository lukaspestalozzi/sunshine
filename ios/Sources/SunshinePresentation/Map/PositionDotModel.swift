// The user's position on the map (POS-4). Stub: package 29 writes the body.
import Observation

@MainActor @Observable public final class PositionDotModel {
  /// Its state: `age`.
  public let dot = Element(.positionDot, .image, name: "Your position")
  public let accuracy = Element(.positionAccuracy, .image)
  /// The dot's centre in pt of the map view; nil: no dot.
  public internal(set) var centre: (x: Double, y: Double)?
  public internal(set) var accuracyRadiusPt = 0.0
  public internal(set) var isFresh = false

  public init(_ app: AppState) {
    dot.isShown = false
    accuracy.isShown = false
  }
}
