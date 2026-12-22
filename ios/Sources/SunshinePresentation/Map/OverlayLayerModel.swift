// The overlay on the map (OVL-3, OVL-5): one image of cells that is fixed to the terrain, so that it
// moves and scales with the map until its replacement is ready (OVL-6).
import Foundation
import Observation
import SunshineCore
import SunshineState

@MainActor @Observable public final class OverlayLayerModel {
  public let element = Element(.overlayLayer, .image)
  /// What to draw; nil: nothing.
  public internal(set) var image: OverlayImage?
  /// Where the image lies, in pt of the map view.
  public internal(set) var frame = LayoutRect.zero
  /// 0.2 to 0.9.
  public internal(set) var opacity = 0.6

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    element.isShown = false
    app.overlay.observe { [weak self] in self?.follow() }
    app.settings.observe { [weak self] in self?.followOpacity() }
    followOpacity()
    follow()
  }

  /// The size of the image at the zoom of its cells, in pt: the view draws it so and scales it.
  public var size: LayoutSize {
    guard let grid = image?.cells.grid else { return .zero }
    return LayoutSize(width: Double(grid.columns) * grid.cellPt, height: Double(grid.rows) * grid.cellPt)
  }

  /// The pattern of the unknown cells in pt of the image, fixed to the world: it goes on across cells,
  /// steps and views (LOOK-3).
  public var hatching: Hatching {
    guard let corner = image?.cells.grid.cornerPt(column: 0, row: 0) else { return Hatching() }
    return Hatching(originX: -(corner.x + corner.y).truncatingRemainder(dividingBy: Hatching.step))
  }

  /// The scene calls it for every frame of the map.
  func place(in frame: MapFrame) { show(in: frame) }

  /// A new image comes with its place, for the camera of this moment.
  private func follow() {
    let camera = app.camera
    show(in: MapFrame(camera: camera.camera, widthPt: camera.widthPt, heightPt: camera.heightPt))
  }

  private func show(in view: MapFrame) {
    // Below zoom 11 the overlay is gone at once, also while the map moves (OVL-2).
    let next = view.camera.zoom < OverlayEngine.lowestZoom ? nil : app.overlay.shown
    let place = next.map { view.frame(of: $0.cells.grid) } ?? .zero
    if frame != place { frame = place }
    if image?.version != next?.version { image = next }
    if element.isShown != (next != nil) { element.isShown = next != nil }
  }

  private func followOpacity() {
    let next = Double(app.settings.values.overlayOpacityPercent) / 100
    if opacity != next { opacity = next }
  }
}

extension MapFrame {
  /// Where a grid of cells lies in the view, in pt.
  func frame(of grid: OverlayGrid) -> LayoutRect {
    let scale = exp2(camera.zoom - grid.mapZoom)
    let corner = grid.cornerPt(column: 0, row: 0)
    let middle = worldPt(camera.centre, mapZoom: grid.mapZoom)
    let (width, height) = (Double(grid.columns) * grid.cellPt, Double(grid.rows) * grid.cellPt)
    // By the shorter way round the world.
    let world = 512 * exp2(grid.mapZoom)
    let east = (corner.x + width / 2 - middle.x).remainder(dividingBy: world) - width / 2
    return LayoutRect(
      x: widthPt / 2 + east * scale, y: heightPt / 2 + (corner.y - middle.y) * scale, width: width * scale,
      height: height * scale)
  }

  /// Whether a rectangle covers the view, but for what rounding leaves.
  func isCovered(by rect: LayoutRect) -> Bool {
    rect.x <= 0.01 && rect.y <= 0.01 && rect.x + rect.width >= widthPt - 0.01 && rect.y + rect.height >= heightPt - 0.01
  }
}
