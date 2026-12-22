// Heights at positions (TERR-1 to TERR-3, TERR-5's bound). Stub: package 15 writes the bodies.

/// What is known of the heights of an elevation tile.
public enum TileHeights: Sendable {
  case tile(ElevationTile)
  /// Not published at zoom 12 or coarser: the open sea, 0 m (TERR-2).
  case sea
  /// Not published at a finer zoom: a coarser tile stands in (TERR-2).
  case notPublished
  /// It could not be had: nothing is known here.
  case unavailable
}

/// Where a computation gets its tiles: from the engine in the app, from a case, from the harness.
public protocol TerrainReader: AnyObject, Sendable {
  /// May block the calling compute thread until the tile is there.
  func heights(_ key: TileKey) -> TileHeights
  /// A hint: these tiles will be read soon.
  func want(_ keys: [TileKey])
}

/// Heights between the pixel centres, across tile borders and the 180° meridian.
public struct TerrainSampler {
  private let reader: any TerrainReader

  public init(_ reader: any TerrainReader) {
    self.reader = reader
  }

  /// The height in metres, with TERR-2's fall-back; nil when a tile that it needs is unavailable.
  public func height(_ p: LatLon, demZoom: Int) -> Double? { nil }
}

/// The altitude that the app shows (TERR-3); nil: unknown.
public func altitude(at p: LatLon, _ reader: any TerrainReader) -> Double? { nil }

/// The tiles that `altitude` reads.
public func altitudeTiles(at p: LatLon) -> [TileKey] { [] }

/// No terrain near a position is higher than this, in metres (TERR-5).
public func heightBound(at p: LatLon) -> Double { 9000 }
