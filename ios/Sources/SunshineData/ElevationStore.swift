// The elevation tiles for the computations: memory, then `TileStore`, then `Scheduler` (NETW-3,
// TERR-2). Stub: package 17 writes the body.
import SunshineCore
import SunshinePlatform

/// What a computation needs tiles for. A failed tile is requested again only when its need changes
/// (NETW-8), and a need that is gone drops its waiting requests.
public struct NeedID: Hashable, Sendable {
  public let name: String

  public init(_ name: String) {
    self.name = name
  }

  public static let altitude = NeedID("altitude")
  public static let horizon = NeedID("horizon")
  public static let overlay = NeedID("overlay")
  public static let agreement = NeedID("agreement")
}

/// Where the tiles that were read came from (CFG-4 `Tiles`).
public struct SourceCounts: Sendable, Hashable {
  public var network, storage, memory, unavailable: Int

  public init(network: Int = 0, storage: Int = 0, memory: Int = 0, unavailable: Int = 0) {
    self.network = network
    self.storage = storage
    self.memory = memory
    self.unavailable = unavailable
  }
}

public struct TileCounts: Sendable, Hashable {
  public var byNeed: [NeedID: SourceCounts]
  /// The decoded tiles in memory.
  public var memoryBytes: Int64

  public init(byNeed: [NeedID: SourceCounts] = [:], memoryBytes: Int64 = 0) {
    self.byNeed = byNeed
    self.memoryBytes = memoryBytes
  }
}

@MainActor public final class ElevationStore: Service {
  private let platform: Platform
  private let tiles: TileStore
  private let scheduler: Scheduler
  private let connectivity: Connectivity

  public init(platform: Platform, tiles: TileStore, scheduler: Scheduler, connectivity: Connectivity) {
    self.platform = platform
    self.tiles = tiles
    self.scheduler = scheduler
    self.connectivity = connectivity
  }

  /// The tiles as a computation for this need reads them, from a compute thread.
  public func reader(for need: NeedID) -> any TerrainReader { NoTerrain() }

  /// The need has another location or area: its open requests are dropped, its failures forgotten.
  public func needChanged(_ need: NeedID) {}

  public var counts: TileCounts { TileCounts() }
}

/// The terrain of which nothing is known.
private final class NoTerrain: TerrainReader {
  func heights(_ key: TileKey) -> TileHeights { .unavailable }
  func want(_ keys: [TileKey]) {}
}
