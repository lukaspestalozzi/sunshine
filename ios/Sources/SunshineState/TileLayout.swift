// Where the map tiles lie in the view (EARTH-4, VIEW-6). Stub: package 22 writes the body.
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

/// Every map tile that a view of this size shows, those nearest to its centre first.
public func tileLayout(_ camera: Camera, widthPt: Double, heightPt: Double) -> [PlacedTile] { [] }
