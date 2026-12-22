// The overlay on the map (OVL-3, OVL-5). Stub: package 28 writes the body.
import Observation
import SunshineCore

@MainActor @Observable public final class OverlayLayerModel {
  public let element = Element(.overlayLayer, .image)
  /// What to draw; nil: nothing.
  public internal(set) var image: OverlayImage?
  /// Where the image lies, in pt of the map view.
  public internal(set) var frame = LayoutRect.zero
  /// 0.2 to 0.9.
  public internal(set) var opacity = 0.6

  public init(_ app: AppState) {
    element.isShown = false
  }
}
