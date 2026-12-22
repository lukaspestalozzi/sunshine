// TERR-1 to TERR-3, TERR-5's bound. Stubs: package 15 writes the bodies.

public enum TileHeights: Sendable {
  case tile(ElevationTile)
  case sea, notPublished, unavailable
}

public protocol TerrainReader: AnyObject, Sendable {
  func heights(_ key: TileKey) -> TileHeights
  func want(_ keys: [TileKey])
}

public struct TerrainSampler {
  public init(_ reader: any TerrainReader) {}
  public func height(_ p: LatLon, demZoom: Int) -> Double? { nil }
}

public func altitude(at p: LatLon, _ reader: any TerrainReader) -> Double? { nil }
public func altitudeTiles(at p: LatLon) -> [TileKey] { [] }
public func heightBound(at p: LatLon) -> Double { 0 }
