// What an offline region holds (REG-3, REG-4). Stub: package 16 writes the bodies.

/// The tiles of a region.
public struct RegionPlan: Sendable, Hashable {
  public var mapTiles: [TileKey]
  public var elevationTiles: [TileKey]

  public init(mapTiles: [TileKey] = [], elevationTiles: [TileKey] = []) {
    self.mapTiles = mapTiles
    self.elevationTiles = elevationTiles
  }
}

/// The plan for the area that a map view shows; nil across the 180° meridian.
public func regionPlan(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double) -> RegionPlan? { nil }

/// The numbers of the line that REG-3 shows before a download.
public func regionEstimate(_ plan: RegionPlan, latitude: Double) -> (widthKm: Double, heightKm: Double, minutes: Int) {
  (0, 0, 0)
}
