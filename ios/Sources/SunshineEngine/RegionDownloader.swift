// The downloads of the offline regions, one at a time (REG-5, NETW-4, NETW-8, KEEP-3, APPLE-3).
// Stub: package 31 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

/// What a region's status line says (REG-6).
public enum RegionStatus: Sendable, Hashable {
  case complete(on: CivilDate, bytes: Int64)
  case downloading(percent: Int)
  case waiting
  case waitingForNetwork(percent: Int)
  case waitingForStorage(percent: Int)
  /// The platform stopped the download (APPLE-3).
  case paused
}

public struct RegionProgress: Sendable, Hashable, Identifiable {
  public var record: RegionRecord
  public var status: RegionStatus
  public var id: Int64 { record.id }

  public init(record: RegionRecord, status: RegionStatus) {
    self.record = record
    self.status = status
  }
}

@MainActor public final class RegionDownloader: Service {
  /// Every region, the last added first.
  public private(set) var regions: [RegionProgress] = []
  /// Whether a region downloads now: `Clear browsed tiles` is then disabled (REG-7).
  public private(set) var isDownloading = false

  private let platform: Platform
  private let records: Regions
  private let tiles: TileStore
  private let scheduler: Scheduler
  private let connectivity: Connectivity
  private let changes = Observers<Void>()

  public init(
    platform: Platform, records: Regions, tiles: TileStore, scheduler: Scheduler, connectivity: Connectivity
  ) {
    self.platform = platform
    self.records = records
    self.tiles = tiles
    self.scheduler = scheduler
    self.connectivity = connectivity
  }

  /// Reads the stored regions and goes on with their downloads; at every start.
  public func resume() {}

  /// Adds the area as a region, at the user's tap (REG-3), and starts the background task.
  public func add(area: OverlayArea, plan: RegionPlan) {}

  /// Deletes a region: it disappears at once and its download stops (REG-6).
  public func delete(_ region: Int64) {}

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}
