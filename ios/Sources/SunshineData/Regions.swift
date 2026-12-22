// The records of the offline regions in `tiles.sqlite` (REG-3 to REG-6). Stub: package 16 writes
// the body.
import SunshineCore
import SunshinePlatform

/// A region as it is stored.
public struct RegionRecord: Sendable, Hashable, Identifiable {
  public var id: Int64
  /// The view of the map when `Settings` was opened: its centre is the region's name.
  public var centre: LatLon
  public var mapZoom: Double
  public var widthPt, heightPt: Double
  /// All its tiles, and those that are stored or known to be missing.
  public var tiles, tilesDone: Int
  /// The bytes of its tiles.
  public var bytes: Int64
  /// The date on which its last tile came; nil while it is incomplete.
  public var completedOn: CivilDate?

  public init(
    id: Int64, centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, tiles: Int, tilesDone: Int = 0,
    bytes: Int64 = 0, completedOn: CivilDate? = nil
  ) {
    self.id = id
    self.centre = centre
    self.mapZoom = mapZoom
    self.widthPt = widthPt
    self.heightPt = heightPt
    self.tiles = tiles
    self.tilesDone = tilesDone
    self.bytes = bytes
    self.completedOn = completedOn
  }
}

@MainActor public final class Regions: Service {
  private let platform: Platform
  private let database: SQLiteDatabase?

  /// `database`: `Databases.tiles`.
  public init(platform: Platform, database: SQLiteDatabase?) {
    self.platform = platform
    self.database = database
  }

  /// Every region, the last added first.
  public func all(_ done: @escaping @MainActor ([RegionRecord]) -> Void) {
    platform.tasks.main("the regions") { done([]) }
  }

  /// Adds a region with its plan. `done`: its id; nil when it could not be stored.
  public func add(
    centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, plan: RegionPlan,
    _ done: @escaping @MainActor (Int64?) -> Void
  ) {
    platform.tasks.main("add a region") { done(nil) }
  }

  /// The next tiles of a region that are neither stored nor known to be missing, in the app's order.
  public func missing(
    of region: Int64, limit: Int, _ done: @escaping @MainActor ([(kind: TileKind, key: TileKey)]) -> Void
  ) {
    platform.tasks.main("missing tiles") { done([]) }
  }

  /// Notes the date on which a region became complete.
  public func complete(_ region: Int64, on date: CivilDate) {}

  /// Removes a region and its claims. `done`: whether it is gone.
  public func remove(_ region: Int64, _ done: @escaping @MainActor (Bool) -> Void) {
    platform.tasks.main("remove a region") { done(true) }
  }
}
