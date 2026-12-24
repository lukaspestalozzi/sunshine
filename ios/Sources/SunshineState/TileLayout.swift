// Where the map tiles lie in the view (EARTH-4, VIEW-6).
import Foundation
import SunshineCore

/// A map tile in view, with its bounds in pt of the map view.
public struct PlacedTile: Sendable, Hashable {
  public var key: TileKey
  public var x, y, width, height: Double

  public init(key: TileKey, x: Double, y: Double, width: Double, height: Double) {
    self.key = key
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }
}

/// Every map tile that a view of this size shows, those nearest to its centre first. North and south of
/// the map there is none (EARTH-2); to the east and west the map goes round.
public func tileLayout(_ camera: Camera, widthPt: Double, heightPt: Double) -> [PlacedTile] {
  guard widthPt > 0, heightPt > 0 else { return [] }
  let zoom = mapTileZoom(forMapZoom: camera.zoom)
  let count = 1 << zoom
  let size = 512 * exp2(camera.zoom - Double(zoom))
  let centre = worldPt(camera.centre, mapZoom: camera.zoom)
  let (left, top) = (centre.x - widthPt / 2, centre.y - heightPt / 2)
  /// The tiles that share more than an edge with a stretch of the world.
  func places(from start: Double, _ length: Double) -> ClosedRange<Int> {
    let first = Int((start / size).rounded(.down))
    return first...max(first, Int(((start + length) / size).rounded(.up)) - 1)
  }
  var tiles: [(tile: PlacedTile, distance: Double)] = []
  for row in places(from: top, heightPt) where (0..<count).contains(row) {
    for column in places(from: left, widthPt) {
      let (x, y) = (Double(column) * size - left, Double(row) * size - top)
      let key = TileKey(z: zoom, x: ((column % count) + count) % count, y: row)
      let distance = hypot(x + size / 2 - widthPt / 2, y + size / 2 - heightPt / 2)
      tiles.append((PlacedTile(key: key, x: x, y: y, width: size, height: size), distance))
    }
  }
  return tiles.sorted { ($0.distance, $0.tile.y, $0.tile.x) < ($1.distance, $1.tile.y, $1.tile.x) }.map(\.tile)
}
