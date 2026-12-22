// The kept tiles and stored 404s in `tiles.sqlite` (REG-1, REG-7, KEEP-2, KEEP-4, NETW-5). Stub:
// package 17 writes the body.
import Foundation
import SunshineCore
import SunshinePlatform

/// A tile, or a 404, as it is stored.
public struct KeptTile: Sendable, Hashable {
  /// nil when the server does not publish the tile.
  public var body: Data?
  public var notPublished: Bool
  public var freshUntil: Instant
  public var etag, lastModified: String?

  public init(
    body: Data?, notPublished: Bool, freshUntil: Instant, etag: String? = nil, lastModified: String? = nil
  ) {
    self.body = body
    self.notPublished = notPublished
    self.freshUntil = freshUntil
    self.etag = etag
    self.lastModified = lastModified
  }
}

@MainActor public final class TileStore: Service {
  private let platform: Platform
  private let database: SQLiteDatabase?

  /// `database`: `Databases.tiles`.
  public init(platform: Platform, database: SQLiteDatabase?) {
    self.platform = platform
    self.database = database
  }

  /// Reads a kept tile and marks it as used now; nil when there is none.
  public func read(_ kind: TileKind, _ key: TileKey, _ done: @escaping @MainActor (KeptTile?) -> Void) {
    platform.tasks.main("read a tile") { done(nil) }
  }

  /// Keeps an answer with status 200 or 404. `done`: whether it is stored.
  public func keep(
    _ kind: TileKind, _ key: TileKey, _ answer: Answer, _ done: @escaping @MainActor (Bool) -> Void
  ) {
    platform.tasks.main("keep a tile") { done(false) }
  }

  /// Makes a stored tile fresh again after a 304 to a request with these validators.
  public func refresh(
    _ kind: TileKind, _ key: TileKey, sentEtag: String?, sentLastModified: String?, _ answer: Answer
  ) {}

  /// The bytes of the tiles of each kind, regions included (KEEP-4).
  public func sizes(_ done: @escaping @MainActor ([TileKind: Int64]) -> Void) {
    platform.tasks.main("tile sizes") { done([:]) }
  }

  /// Removes every tile that no region claims. `done`: whether all are gone.
  public func clearBrowsed(_ done: @escaping @MainActor (Bool) -> Void) {
    platform.tasks.main("clear the browsed tiles") { done(true) }
  }

  /// The limit of the browsed tiles of each kind; lowering it removes tiles at once (REG-7).
  public func setLimit(mib: Int) {}

  /// Notes that a region needs these tiles, whether they are stored yet or not.
  public func claim(region: Int64, _ kind: TileKind, _ keys: [TileKey]) {}

  /// Ends a region's claims: its tiles that no other region claims become browsed tiles.
  public func release(region: Int64) {}
}
