// The crosshair at the centre of the whole map view (VIEW-7).
import Observation

@MainActor @Observable public final class CrosshairModel {
  public let element = Element(.crosshair, .image, name: "Selected location")
  /// Its centre in pt of the map view.
  public internal(set) var x = 0.0
  public internal(set) var y = 0.0

  /// Its width and height in pt, the light edge included (overview A12).
  public nonisolated static let size = 24.0
  /// The four arms, 2 pt wide and open for 3 pt around the centre, from which the places are counted.
  public nonisolated static let arms = cross(from: 3, to: 11, width: 2)
  /// What lies 1 pt around the arms, so that the cross stands out on every map.
  public nonisolated static let edges = cross(from: 2, to: 12, width: 4)

  private nonisolated static func cross(from start: Double, to end: Double, width: Double) -> [LayoutRect] {
    let length = end - start
    return [
      LayoutRect(x: start, y: -width / 2, width: length, height: width),
      LayoutRect(x: -end, y: -width / 2, width: length, height: width),
      LayoutRect(x: -width / 2, y: start, width: width, height: length),
      LayoutRect(x: -width / 2, y: -end, width: width, height: length),
    ]
  }

  public init(_ app: AppState) {}
}
