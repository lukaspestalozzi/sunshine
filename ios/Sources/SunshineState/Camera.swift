// The map's camera: its limits, its motions and its rest (EARTH-2, EARTH-4, VIEW-6 to VIEW-8).
import Foundation
import Observation
import SunshineCore
import SunshineData
import SunshineEngine
import SunshinePlatform

public struct Camera: Equatable, Sendable, Codable {
  public var centre: LatLon
  public var zoom: Double

  public init(centre: LatLon, zoom: Double) {
    self.centre = centre
    self.zoom = zoom
  }

  /// VIEW-9.
  public static let alpsOverview = Camera(centre: LatLon(lat: 46.8182, lon: 8.2275), zoom: 10)

  /// The map's zooms (EARTH-4).
  public static let zooms = 5.0...17.0

  /// The nearest camera that the map has: the centre on the map (EARTH-2), the zoom within its range.
  public var onMap: Camera {
    Camera(centre: clampToMap(centre), zoom: min(max(zoom, Self.zooms.lowerBound), Self.zooms.upperBound))
  }

  /// The position that is drawn so many pt right of the view's centre and below it.
  public func position(right x: Double, below y: Double) -> LatLon {
    let world = worldPt(centre, mapZoom: zoom)
    return clampToMap(latLon(worldPtX: world.x + x, y: world.y + y, mapZoom: zoom))
  }

  /// How far right of the view's centre and below it a position is drawn, by the shorter way round the
  /// world.
  public func offset(of p: LatLon) -> (x: Double, y: Double) {
    let (from, to) = (worldPt(centre, mapZoom: zoom), worldPt(p, mapZoom: zoom))
    let width = 512 * exp2(zoom)
    return ((to.x - from.x).remainder(dividingBy: width), to.y - from.y)
  }

  /// The camera after the map has moved so many pt to the right and down, as under a finger.
  func dragged(right x: Double, down y: Double) -> Camera {
    Camera(centre: position(right: -x, below: -y), zoom: zoom).onMap
  }

  /// The camera at another zoom, with the position in place that is drawn so far from the centre.
  func zoomed(to zoom: Double, aboutRight x: Double, below y: Double) -> Camera {
    var next = Camera(centre: centre, zoom: zoom).onMap
    guard next.zoom != self.zoom else { return self }
    // The point stays, so the centre comes nearer to it as the map grows.
    let share = 1 - exp2(self.zoom - next.zoom)
    next.centre = position(right: x * share, below: y * share)
    return next.onMap
  }

  /// The camera on the way to another one, after a share of the way. A zoom about a point keeps that
  /// point in place all the way.
  func towards(_ end: Camera, _ share: Double) -> Camera {
    guard share < 1 else { return end }
    let way = offset(of: end.centre)
    let zoom = self.zoom + (end.zoom - self.zoom) * share
    let whole = 1 - exp2(self.zoom - end.zoom)
    let part = abs(whole) < 1e-9 ? share : (1 - exp2(self.zoom - zoom)) / whole
    return Camera(centre: position(right: way.x * part, below: way.y * part), zoom: zoom)
  }
}

@MainActor @Observable public final class CameraState: Service {
  public private(set) var camera = Camera.alpsOverview
  public private(set) var isAtRest = true
  /// The size of the whole map view in pt; 0 until it is known.
  public private(set) var widthPt = 0.0
  public private(set) var heightPt = 0.0

  /// Whether the camera has its place of the launch or the return: before, nothing is drawn or
  /// computed (VIEW-5, STATE-4).
  @ObservationIgnored public private(set) var isPlaced = false
  /// Where the running motion ends; the camera itself while none runs.
  @ObservationIgnored public private(set) var destination = Camera.alpsOverview

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let moves = Observers<Camera>()
  @ObservationIgnored private let rests = Observers<Camera>()
  @ObservationIgnored private var motion: Cancel?
  @ObservationIgnored private var rest: Cancel?

  /// The lengths of the motions and the wait for the rest in ms (overview decision 6; LOOK-4 and VIEW-8
  /// allow 300).
  nonisolated static let moveMs: Int64 = 300
  nonisolated static let zoomMs: Int64 = 200
  nonisolated static let flingMs: Int64 = 500
  nonisolated static let restMs: Int64 = 200

  public init(platform: Platform) {
    self.platform = platform
  }

  /// Whether a motion runs, and not a finger that moves the map.
  public var isInMotion: Bool { motion != nil }

  /// Moves the camera, held to the map's limits; `animated`: a motion of LOOK-4. A new call or a
  /// touch ends a running motion.
  public func set(_ c: Camera, animated: Bool) {
    guard animated else {
      stop()
      return place(c.onMap)
    }
    animate(to: c, ms: c.zoom == camera.zoom ? Self.moveMs : Self.zoomMs)
  }

  /// A motion that is fast at first and slow at its end; with reduced motion the camera is there at once.
  func animate(to c: Camera, ms: Int64) {
    stop()
    let (start, end) = (camera, c.onMap)
    guard isPlaced, start != end, !platform.system.reduceMotion else { return place(end) }
    destination = end
    motion = platform.clock.animate(ms, "camera") { [weak self] progress in
      guard let self else { return }
      if progress >= 1 { motion = nil }
      let left = 1 - min(1, max(0, progress))
      place(start.towards(end, 1 - left * left * left), destination: end)
    }
  }

  /// Ends a running motion where it is.
  func stop() {
    motion?.cancel()
    motion = nil
    destination = camera
  }

  /// A finger holds the map where it is. A zoom step goes to its end first: a map between two levels is
  /// what no double tap asks for (VIEW-6).
  func hold() {
    let end = destination
    guard isInMotion, end.zoom != camera.zoom else { return stop() }
    set(end, animated: false)
  }

  private func place(_ c: Camera, destination end: Camera? = nil) {
    destination = end ?? c
    guard isPlaced else {
      // The first place is no move: what waits for the rest starts at once.
      isPlaced = true
      camera = c
      moves.tell(c)
      return rests.tell(c)
    }
    guard c != camera else { return }
    camera = c
    if isAtRest { isAtRest = false }
    rest?.cancel()
    rest = platform.clock.after(Self.restMs, "camera at rest") { [weak self] in self?.comeToRest() }
    moves.tell(c)
  }

  private func comeToRest() {
    rest = nil
    isAtRest = true
    rests.tell(camera)
  }

  /// The window has another size: the centre stays (VIEW-4).
  public func viewChanged(widthPt: Double, heightPt: Double) {
    guard self.widthPt != widthPt || self.heightPt != heightPt else { return }
    self.widthPt = widthPt
    self.heightPt = heightPt
    if isPlaced, isAtRest { rests.tell(camera) }
  }

  /// One level in or out about the centre: the map's actions for assistive technology (LOOK-5).
  public func zoomIn() { zoom(by: 1) }
  public func zoomOut() { zoom(by: -1) }

  private func zoom(by levels: Double) {
    set(Camera(centre: destination.centre, zoom: destination.zoom + levels), animated: true)
  }

  /// Calls `f` at every frame in which the camera moves.
  public func onMove(_ f: @escaping @MainActor (Camera) -> Void) { moves.add(f) }

  /// Calls `f` each time the camera comes to rest, and when the size of the view has changed.
  public func onRest(_ f: @escaping @MainActor (Camera) -> Void) { rests.add(f) }

  /// What the map view shows now.
  public var area: OverlayArea {
    OverlayArea(centre: camera.centre, mapZoom: camera.zoom, widthPt: widthPt, heightPt: heightPt)
  }

  public func shutDown() {
    stop()
    rest?.cancel()
    rest = nil
    moves.removeAll()
    rests.removeAll()
  }
}
