// The crosshair at the centre of the whole map view (VIEW-7).
import Observation

@MainActor @Observable public final class CrosshairModel {
  public let element = Element(.crosshair, .image, name: "Selected location")
  /// Its centre in pt of the map view.
  public internal(set) var x = 0.0
  public internal(set) var y = 0.0

  /// The lines of the cross, outwards from the gap at its centre, for the view to draw (overview A12).
  public nonisolated static let size = 24.0
  public nonisolated static let gap = 3.0
  public nonisolated static let arm = 2.0
  /// How far the light edge reaches beyond the arms on each side.
  public nonisolated static let edge = 1.0

  public init(_ app: AppState) {}
}
