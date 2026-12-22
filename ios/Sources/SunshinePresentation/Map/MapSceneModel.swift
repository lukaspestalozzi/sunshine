// Everything that the map view draws, in pt of the view (design D4.5, D4.7). The scene follows the
// camera and the tiles once per display frame, and says so to the hook (D10).
import Foundation
import Observation
import SunshineCore
import SunshinePlatform
import SunshineState

/// A map tile to draw; those of a lower zoom that stand in come first (VIEW-6).
public struct SceneTile: Sendable, Hashable, Identifiable {
  /// The tile whose place it fills: once in a scene.
  public var place: TileKey
  /// The tile whose image it is: `place` itself, or the one that stands in for it.
  public var key: TileKey
  public var frame: LayoutRect
  public var image: MapTileImage
  /// The part of the image that is drawn, in shares of its width and height.
  public var part: LayoutRect
  public var id: TileKey { place }

  public init(
    key: TileKey, frame: LayoutRect, image: MapTileImage, place: TileKey? = nil,
    part: LayoutRect = LayoutRect(x: 0, y: 0, width: 1, height: 1)
  ) {
    self.place = place ?? key
    self.key = key
    self.frame = frame
    self.image = image
    self.part = part
  }

  /// The bounds that the whole image has at this size.
  var whole: LayoutRect { Self.whole(of: part, in: frame) }

  static func whole(of part: LayoutRect, in frame: LayoutRect) -> LayoutRect {
    let (width, height) = (frame.width / part.width, frame.height / part.height)
    return LayoutRect(x: frame.x - part.x * width, y: frame.y - part.y * height, width: width, height: height)
  }
}

/// The map in one display frame.
struct MapFrame {
  let camera: Camera
  let widthPt, heightPt: Double

  /// Where a position is drawn, in pt of the view.
  func point(of p: LatLon) -> (x: Double, y: Double) {
    let (x, y) = camera.offset(of: p)
    return (widthPt / 2 + x, heightPt / 2 + y)
  }
}

/// A layer over the tiles that lies on the terrain. It takes its place in the same frame as they do: a
/// model writes its own `place`, and the scene calls it.
@MainActor protocol MapLayerModel: AnyObject {
  func place(in frame: MapFrame)
}

extension MapLayerModel {
  func place(in frame: MapFrame) {}
}

extension OverlayLayerModel: MapLayerModel {}
extension SunLineModel: MapLayerModel {}
extension PositionDotModel: MapLayerModel {}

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
  @ObservationIgnored private let pictures: TilePictures
  @ObservationIgnored private var nextFrame: Cancel?
  @ObservationIgnored private var asked: [TileKey] = []
  @ObservationIgnored private var isDrawing = false
  @ObservationIgnored private var watchesOverlay = false
  @ObservationIgnored private var layers: (@MainActor () -> DrawnMap?)?

  public init(_ app: AppState) {
    self.app = app
    pictures = TilePictures(app)
    centre = app.camera.camera.centre
    zoom = app.camera.camera.zoom
    overlay = OverlayLayerModel(app)
    crosshair = CrosshairModel(app)
    sunLine = SunLineModel(app)
    position = PositionDotModel(app)
    map.actions = ["Zoom in", "Zoom out"]
    map.onAction = { [app] in app.gestures.zoom(in: $0 == "Zoom in") }
    app.camera.onMove { [weak self] _ in self?.redraw() }
    app.camera.onRest { [weak self] _ in
      // Also a tile that is asked for already may have to be asked for again.
      self?.asked = []
      self?.redraw()
    }
    app.mapTiles.onChange = { [weak self] in self?.redraw() }
    // At a return from a page the map view is a new one, which draws the map as it was left (VIEW-3).
    app.router.onPage { [weak self] in if $0 == .map { self?.redraw() } }
    pictures.onReady = { [weak self] in self?.redraw() }
  }

  /// The map view has this size, bars and controls included.
  public func viewChanged(widthPt: Double, heightPt: Double) {
    app.camera.viewChanged(widthPt: widthPt, heightPt: heightPt)
    redraw()
  }

  /// The touches on the map view.
  public func touches(_ samples: [TouchSample]) { app.gestures.touches(samples) }

  /// Stamps a touch: the views have no clock.
  public func sample(id: Int, phase: TouchPhase, x: Double, y: Double, realMs: Double) -> TouchSample {
    TouchSample(id: id, phase: phase, x: x, y: y, at: app.platform.clock.now, realMs: realMs)
  }

  /// How the map view makes a picture of a tile's file; the scene calls it off the main thread, and
  /// shows a tile once its picture is there. Without one, as on the model device, the file is enough.
  public func decode(_ decoder: @escaping @Sendable (Data) -> (any Sendable)?) {
    pictures.decoder = decoder
    redraw()
  }

  /// The picture of a tile of `tiles`; nil: there is none.
  public func picture(of key: TileKey) -> (any Sendable)? { pictures.picture(of: key) }

  /// The map view tells a test build what its layers show (STEPS 4.6 item 9): `read` lays out what is
  /// pending and reads the layers; nil: the view is on no screen. Without a view, as on the model device,
  /// the scene's own values stand in. The delivered app has no hook, and nothing is ever read.
  public func drawn(by read: @escaping @MainActor () -> DrawnMap?) {
    guard app.platform.hook != nil else { return }
    layers = read
  }

  /// A new view begins with the map as it is now, and not as it was when the last frame was drawn (VIEW-3):
  /// a page may have moved it since, and the next display frame comes after the view's first one.
  public func viewBegins() {
    guard nextFrame != nil, !isDrawing else { return }
    isDrawing = true
    defer { isDrawing = false }
    _ = place()
  }

  /// The view has drawn the scene for the first time: a frame of the map without a redraw of the scene.
  public func viewIsNew() {
    guard !isDrawing, let frame = placedFrame() else { return }
    report(frame)
  }

  /// What the map shows at this moment, for a test build; nil: no map is on the screen.
  public func frameNow() -> FrameReport? { placedFrame().flatMap(frameReport) }

  /// The elements on the map, from the lowest to the top one.
  public var elements: [Element] {
    [
      map, overlay.element, sunLine.line, sunLine.symbol, position.accuracy, position.dot, crosshair.element,
    ]
  }

  // MARK: Frames

  /// Draws the next display frame anew, once however often it is called.
  func redraw() {
    guard nextFrame == nil else { return }
    nextFrame = app.platform.clock.onFrame { [weak self] in
      self?.nextFrame = nil
      self?.draw()
    }
  }

  /// nil: the map has no place or no size yet.
  private func placedFrame() -> MapFrame? {
    let state = app.camera
    guard state.isPlaced, state.widthPt > 0, state.heightPt > 0 else { return nil }
    return MapFrame(camera: state.camera, widthPt: state.widthPt, heightPt: state.heightPt)
  }

  private func draw() {
    isDrawing = true
    defer { isDrawing = false }
    if let frame = place() { report(frame) }
  }

  /// Puts everything on the map where the camera has it now.
  private func place() -> MapFrame? {
    guard let frame = placedFrame() else { return nil }
    centre = frame.camera.centre
    zoom = frame.camera.zoom
    let layout = tileLayout(frame.camera, widthPt: frame.widthPt, heightPt: frame.heightPt)
    ask(for: layout.map(\.key))
    tiles = scene(of: layout)
    crosshair.x = frame.widthPt / 2
    crosshair.y = frame.heightPt / 2
    for layer in [overlay, sunLine, position] as [any MapLayerModel] { layer.place(in: frame) }
    watchOverlay()
    return frame
  }

  /// During a motion only its end is worth a request (NETW-3); a finger may stop anywhere.
  private func ask(for keys: [TileKey]) {
    guard !app.camera.isInMotion, keys != asked else { return }
    asked = keys
    app.mapTiles.setVisible(keys)
  }

  private func scene(of layout: [PlacedTile]) -> [SceneTile] {
    var standIns: [SceneTile] = []
    var own: [SceneTile] = []
    pictures.beginFrame()
    for tile in layout {
      let frame = LayoutRect(x: tile.x, y: tile.y, width: tile.width, height: tile.height)
      let image = app.mapTiles.image(tile.key)
      // Nothing stands in for a tile that failed or is not published: it is Fog (overview decision 23).
      if image == .blank { continue }
      if case .png(let file) = image, pictures.isReady(tile.key, file) {
        own.append(SceneTile(key: tile.key, frame: frame, image: image))
      } else if let standIn = standIn(for: tile.key, in: frame) {
        standIns.append(standIn)
      }
    }
    pictures.endFrame()
    return standIns + own
  }

  /// The part of the nearest tile of up to 4 lower zooms (overview A12) that lies in a tile's place. As
  /// `MapTiles.standIn`, but also while the tile's own file is there and its picture is not.
  private func standIn(for key: TileKey, in frame: LayoutRect) -> SceneTile? {
    for step in 1...4 where key.z >= step {
      let lower = TileKey(z: key.z - step, x: key.x >> step, y: key.y >> step)
      let image = app.mapTiles.image(lower)
      guard case .png(let file) = image, pictures.isReady(lower, file) else { continue }
      let share = exp2(Double(-step))
      let part = LayoutRect(
        x: Double(key.x - lower.x << step) * share, y: Double(key.y - lower.y << step) * share, width: share,
        height: share)
      return SceneTile(key: lower, frame: frame, image: image, place: key, part: part)
    }
    return nil
  }

  /// One call per drawn frame, with what the view's layers then show.
  private func report(_ frame: MapFrame) {
    guard let hook = app.platform.hook, let drawn = frameReport(frame) else { return }
    hook.frame(drawn)
  }

  private func frameReport(_ frame: MapFrame) -> FrameReport? {
    guard app.platform.hook != nil, let drawn = layers.map({ $0() }) ?? ownDrawing() else { return nil }
    return FrameReport(
      at: app.platform.clock.now, centre: frame.camera.centre, zoom: frame.camera.zoom, bearing: drawn.attitude.bearing,
      tilt: drawn.attitude.tilt, tiles: drawn.tiles, overlays: drawn.overlays, widthPt: frame.widthPt,
      heightPt: frame.heightPt, motions: drawn.motions)
  }

  /// What a view that does as the scene says would show.
  private func ownDrawing() -> DrawnMap? {
    var drawn = DrawnMap()
    for tile in tiles {
      let whole = tile.whole
      // A tile that stands in for several is one image.
      guard tile.place == tile.key || !drawn.tiles.contains(where: { $0.key == tile.key }) else { continue }
      drawn.tiles.append(
        DrawnTile(key: tile.key, x: whole.x, y: whole.y, width: whole.width, height: whole.height))
    }
    if overlay.image != nil {
      let place = overlay.frame
      drawn.overlays.append(
        DrawnOverlay(
          x: place.x, y: place.y, width: place.width, height: place.height, opacity: overlay.opacity, hardEdges: true))
    }
    return drawn
  }

  /// Another overlay is another frame of the map, also while the camera stands.
  private func watchOverlay() {
    guard !watchesOverlay else { return }
    watchesOverlay = true
    withObservationTracking {
      _ = (overlay.image?.version, overlay.opacity)
    } onChange: { [weak self] in
      MainActor.assumeIsolated {
        guard let self else { return }
        // The next frame watches again: it draws every change until then.
        self.watchesOverlay = false
        if !self.isDrawing { self.redraw() }
      }
    }
  }
}
