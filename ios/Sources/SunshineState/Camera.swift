// The map's camera (EARTH-2, EARTH-4, VIEW-6 to VIEW-8). Stub: package 22 writes the body.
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
}

@MainActor @Observable public final class CameraState: Service {
  public private(set) var camera = Camera.alpsOverview
  public private(set) var isAtRest = true
  /// The size of the whole map view in pt; 0 until it is known.
  public private(set) var widthPt = 0.0
  public private(set) var heightPt = 0.0

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let moves = Observers<Camera>()
  @ObservationIgnored private let rests = Observers<Camera>()

  public init(platform: Platform) {
    self.platform = platform
  }

  /// Moves the camera, held to the map's limits; `animated`: a motion of LOOK-4. A new call or a
  /// touch ends a running motion.
  public func set(_ c: Camera, animated: Bool) {
    camera = c
    moves.tell(c)
    rests.tell(c)
  }

  /// The window has another size: the centre stays (VIEW-4).
  public func viewChanged(widthPt: Double, heightPt: Double) {
    guard self.widthPt != widthPt || self.heightPt != heightPt else { return }
    self.widthPt = widthPt
    self.heightPt = heightPt
    rests.tell(camera)
  }

  /// One level in or out about the centre: the map's actions for assistive technology (LOOK-5).
  public func zoomIn() {}
  public func zoomOut() {}

  /// Calls `f` at every frame in which the camera moves.
  public func onMove(_ f: @escaping @MainActor (Camera) -> Void) { moves.add(f) }

  /// Calls `f` each time the camera comes to rest, and when the size of the view has changed.
  public func onRest(_ f: @escaping @MainActor (Camera) -> Void) { rests.add(f) }

  /// What the map view shows now.
  public var area: OverlayArea {
    OverlayArea(centre: camera.centre, mapZoom: camera.zoom, widthPt: widthPt, heightPt: heightPt)
  }

  public func shutDown() {
    moves.removeAll()
    rests.removeAll()
  }
}
