// The crosshair at the centre of the whole map view (VIEW-7). Stub: package 22 writes the body.
import Observation

@MainActor @Observable public final class CrosshairModel {
  public let element = Element(.crosshair, .image, name: "Selected location")
  /// Its centre in pt of the map view.
  public internal(set) var x = 0.0
  public internal(set) var y = 0.0

  public init(_ app: AppState) {}
}
