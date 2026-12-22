// The overlay of the selected time and the steps of its day (OVL-2, OVL-6 to OVL-9). Stub: package
// 28 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

/// What a map view shows: the area of an overlay, and the one that a page works on (VIEW-3).
public struct OverlayArea: Sendable, Hashable, Codable {
  public var centre: LatLon
  public var mapZoom: Double
  public var widthPt, heightPt: Double

  public init(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double) {
    self.centre = centre
    self.mapZoom = mapZoom
    self.widthPt = widthPt
    self.heightPt = heightPt
  }
}

/// A computed step, ready to draw: its cells' grid is fixed to the world, so the map can move and
/// scale it until its replacement is ready (OVL-6).
public struct OverlayImage: Sendable {
  public var cells: OverlayCells
  /// The step.
  public var at: Instant
  /// Another number for other cells: the view draws the image again only when it changes.
  public var version: Int

  public init(cells: OverlayCells, at: Instant, version: Int) {
    self.cells = cells
    self.at = at
    self.version = version
  }
}

public enum OverlayNotice: Sendable, Hashable {
  /// Below map zoom 11 (OVL-2).
  case zoomIn
  /// Part of the view lacks the overlay of the selected time (OVL-6).
  case computing
}

@MainActor public final class OverlayEngine: Service {
  /// What the map draws; nil: nothing.
  public private(set) var shown: OverlayImage?
  public private(set) var notice: OverlayNotice?
  /// The steps of the shown day that are ready (INFO-6).
  public private(set) var readySteps = 0
  /// What the debug box says of the day (CFG-4).
  public private(set) var dayStats = OverlayDayStats()

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let connectivity: Connectivity
  private let stats: Stats
  private let changes = Observers<Void>()

  public init(platform: Platform, compute: Compute, elevation: ElevationStore, connectivity: Connectivity, stats: Stats)
  {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.connectivity = connectivity
    self.stats = stats
  }

  /// Shows the day of an area at rest: the selected step first, then the rest in the background. The
  /// same arguments again change nothing; another `selected` alone does not restart the day.
  public func show(area: OverlayArea, day: Day, resolution: Resolution, selected: Instant) {}

  /// `Off`: draws and computes nothing; the computed days are kept.
  public func hide() {}

  /// Computes the shown day's unknown cells again.
  public func networkReturned() {}

  /// The state of the cell under the crosshair at a step (INFO-6).
  public func stepState(at t: Instant) -> StepState { .notComputed }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}

/// The `Day state` of the debug box (CFG-4).
public struct OverlayDayStats: Sendable, Hashable {
  public var steps = 0
  public var resolution: Resolution?
  public var area: OverlayArea?
  /// 0 to 1.
  public var reusedCells = 0.0
  public var keptDays = 0

  public init() {}
}
