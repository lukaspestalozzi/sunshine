// The images of the map tiles in view, their retries and stand-ins (VIEW-6, NETW-3, NETW-8). Stub:
// package 17 writes the body.
import Foundation
import SunshineCore
import SunshinePlatform

/// What the map can draw for a tile.
public enum MapTileImage: Sendable, Hashable {
  /// On its way: a stand-in or Fog until then.
  case loading
  /// The PNG file as the server sent it; the view decodes it.
  case png(Data)
  /// Not published, or failed and not kept: Fog (VIEW-6). A failed one is tried again by itself.
  case blank
}

@MainActor public final class MapTiles: Service {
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

  /// What there is of a tile now; never starts a request.
  public func image(_ key: TileKey) -> MapTileImage { .loading }

  /// The tiles that the map shows: these are fetched, and requests for others are dropped.
  public func setVisible(_ keys: [TileKey]) {}

  /// An image has changed. One receiver: the map's scene.
  public var onChange: (@MainActor () -> Void)?
}
