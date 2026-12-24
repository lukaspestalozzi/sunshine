// The user's position on the map (POS-4): a dot, red while the position is fresh and grey when it is
// old, in the circle of its accuracy. It shows no direction.
import Observation
import SunshineCore
import SunshineState

@MainActor @Observable public final class PositionDotModel {
  /// Its state: `age`.
  public let dot = Element(.positionDot, .image, name: "Your position")
  public let accuracy = Element(.positionAccuracy, .image)
  /// The dot's centre in pt of the map view; nil: no dot.
  public internal(set) var centre: (x: Double, y: Double)?
  public internal(set) var accuracyRadiusPt = 0.0
  public internal(set) var isFresh = false

  /// The dot's width with its light edge, and the edge's own, in pt.
  public nonisolated static let size = 20.0
  public nonisolated static let edge = 2.0
  /// How much the accuracy circle covers of the map.
  public nonisolated static let circleOpacity = 0.2

  @ObservationIgnored private let location: LocationState
  /// The map as it was last drawn.
  @ObservationIgnored private var frame: MapFrame?

  public init(_ app: AppState) {
    location = app.location
    dot.isShown = false
    accuracy.isShown = false
    app.location.onChange { [weak self] in self?.show() }
  }

  /// The scene draws another frame.
  func place(in frame: MapFrame) {
    self.frame = frame
    show()
  }

  /// Also between two frames of the map: a position that comes in moves the dot alone.
  private func show() {
    guard let position = location.position, let frame else {
      if centre != nil { centre = nil }
      if dot.isShown { dot.isShown = false }
      if accuracy.isShown { accuracy.isShown = false }
      return
    }
    let place = frame.point(of: position.place)
    let radius = position.accuracy / groundMetresPerPt(latitude: position.place.lat, mapZoom: frame.camera.zoom)
    if centre?.x != place.x || centre?.y != place.y { centre = place }
    if accuracyRadiusPt != radius { accuracyRadiusPt = radius }
    if isFresh != location.isFresh { isFresh = location.isFresh }
    let age = location.isFresh ? "fresh" : "old"
    if dot.states["age"] != age { dot.states["age"] = age }
    let isDotInView = isInView(place, reach: Self.size / 2, frame)
    if dot.isShown != isDotInView { dot.isShown = isDotInView }
    let isCircleInView = isInView(place, reach: radius, frame)
    if accuracy.isShown != isCircleInView { accuracy.isShown = isCircleInView }
  }

  /// Whether something round that reaches so far around a place touches the map view.
  private func isInView(_ place: (x: Double, y: Double), reach: Double, _ frame: MapFrame) -> Bool {
    let dx = max(0, -place.x, place.x - frame.widthPt)
    let dy = max(0, -place.y, place.y - frame.heightPt)
    return dx * dx + dy * dy <= reach * reach
  }
}
