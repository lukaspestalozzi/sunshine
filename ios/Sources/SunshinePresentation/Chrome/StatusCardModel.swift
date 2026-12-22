// The status card with the overlay's notice (OVL-2, OVL-6): there is a card only while there is a
// notice (OVL-5).
import Observation
import SunshineState

@MainActor @Observable public final class StatusCardModel {
  public let card: Element
  public let notice = Element(.overlayNotice, .text)

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    notice.isAnnounced = true
    card = Element(.overlayStatusCard, .group, children: [notice])
    app.overlay.observe { [weak self] in self?.follow() }
    app.selection.onChange { [weak self] in self?.follow() }
    app.camera.onMove { [weak self] _ in self?.follow() }
    app.camera.onRest { [weak self] _ in self?.follow() }
    follow()
  }

  private func follow() {
    let current = current
    let text =
      switch current {
      case .zoomIn: "Zoom in to see sun and shade"
      case .computing: "Computing sun and shade …"
      case nil: ""
      }
    if notice.text != text { notice.text = text }
    if card.isShown != (current != nil) { card.isShown = current != nil }
    if notice.isShown != (current != nil) { notice.isShown = current != nil }
  }

  /// The engine speaks for the camera at rest. While the map moves, this says what holds for the view of
  /// this moment: whether it is too far away, or has a part that the overlay does not cover.
  private var current: OverlayNotice? {
    let camera = app.camera
    guard app.selection.overlay == .sunShade, camera.isPlaced else { return nil }
    if camera.camera.zoom < OverlayEngine.lowestZoom { return .zoomIn }
    guard !camera.isAtRest else { return app.overlay.notice }
    guard app.overlay.notice == nil, let shown = app.overlay.shown, shown.at == app.selection.selected else {
      return .computing
    }
    let view = MapFrame(camera: camera.camera, widthPt: camera.widthPt, heightPt: camera.heightPt)
    return view.isCovered(by: view.frame(of: shown.cells.grid)) ? nil : .computing
  }
}
