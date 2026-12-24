// What the layers of the map view show, for the hook of a test build (STEPS 4.6 item 9, design D10). The
// view reads its layers and this file reckons with them; the delivered app never does.
import Foundation
import SunshineCore
import SunshinePlatform

public typealias DrawnTile = SunshinePlatform.DrawnTile
public typealias DrawnOverlay = SunshinePlatform.DrawnOverlay

public struct DrawnMap: Sendable, Hashable {
  /// One for each layer that shows a tile or a part of one.
  public var tiles: [DrawnTile] = []
  /// One for each image of an overlay that can be seen.
  public var overlays: [DrawnOverlay] = []
  public var attitude = MapAttitude()
  /// The animations that run on the map's layers.
  public var motions: [String] = []

  public init() {}
}

/// How the map lies on the screen (VIEW-6), in degrees.
public struct MapAttitude: Sendable, Hashable {
  /// Where the camera's upper edge points: against the turn of the picture.
  public var bearing = 0.0
  public var tilt = 0.0

  public init() {}

  /// From where the map's axes to the right and down point on the screen: x to the right, y down, z to the
  /// user, and w, by which a perspective divides.
  public init(right: (x: Double, y: Double, z: Double, w: Double), down: (x: Double, y: Double, z: Double, w: Double)) {
    bearing = 0 - atan2(right.y, right.x) * 180 / .pi
    // The axis that stands on the map; that of a flat map points straight to the user.
    let x = right.y * down.z - right.z * down.y
    let y = right.z * down.x - right.x * down.z
    let z = right.x * down.y - right.y * down.x
    let length = (x * x + y * y + z * z).squareRoot()
    // One side of a map in perspective is smaller than the other, as that of a tilted one.
    let perspective = hypot(right.w, down.w) * length
    tilt = atan2(hypot(hypot(x, y), perspective), z) * 180 / .pi
  }
}

extension SceneTile {
  /// The tile as a layer shows it: `frame`, the layer's own in pt of the map view, holds the tile's part.
  public static func drawn(_ key: TileKey, _ part: LayoutRect, in frame: LayoutRect) -> DrawnTile {
    let whole = whole(of: part, in: frame)
    return DrawnTile(
      key: key, x: whole.x, y: whole.y, width: whole.width, height: whole.height, share: part.width)
  }
}
