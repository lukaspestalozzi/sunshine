// Everything that the map view draws, in pt of the view (design D4.5, D4.7). Stub: package 22 writes
// the body.
import Observation
import SunshineCore

/// A map tile to draw; those of a lower zoom that stand in come first (VIEW-6).
public struct SceneTile: Sendable, Hashable, Identifiable {
  public var key: TileKey
  public var frame: LayoutRect
  public var image: MapTileImage
  public var id: TileKey { key }

  public init(key: TileKey, frame: LayoutRect, image: MapTileImage) {
    self.key = key
    self.frame = frame
    self.image = image
  }
}

@MainActor @Observable public final class MapSceneModel {
  /// One element with the actions `Zoom in` and `Zoom out` (LOOK-5).
  public let map = Element(.map, .image, name: "Map")
  public private(set) var centre: LatLon
  public private(set) var zoom: Double
  public internal(set) var tiles: [SceneTile] = []
  public let overlay: OverlayLayerModel
  public let crosshair: CrosshairModel
  public let sunLine: SunLineModel
  public let position: PositionDotModel

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    centre = app.camera.camera.centre
    zoom = app.camera.camera.zoom
    overlay = OverlayLayerModel(app)
    crosshair = CrosshairModel(app)
    sunLine = SunLineModel(app)
    position = PositionDotModel(app)
    map.actions = ["Zoom in", "Zoom out"]
    map.onAction = { [app] in $0 == "Zoom in" ? app.camera.zoomIn() : app.camera.zoomOut() }
  }

  /// The map view has this size, bars and controls included.
  public func viewChanged(widthPt: Double, heightPt: Double) {
    app.camera.viewChanged(widthPt: widthPt, heightPt: heightPt)
  }

  /// The touches on the map view.
  public func touches(_ samples: [TouchSample]) { app.gestures.touches(samples) }

  /// Stamps a touch: the views have no clock.
  public func sample(id: Int, phase: TouchPhase, x: Double, y: Double, realMs: Double) -> TouchSample {
    TouchSample(id: id, phase: phase, x: x, y: y, at: app.platform.clock.now, realMs: realMs)
  }

  /// The elements on the map, from the lowest to the top one.
  public var elements: [Element] {
    [
      map, overlay.element, sunLine.line, sunLine.symbol, position.accuracy, position.dot, crosshair.element,
    ]
  }
}
