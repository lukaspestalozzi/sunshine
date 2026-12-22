// The map tiles: one sublayer each, moved and not drawn again (VIEW-6, BUDGET-3).
import SunshineCore
import SunshinePresentation
import UIKit

final class TileLayer: CALayer {
  private struct Shown {
    let layer: CALayer
    var picture: UIImage?
    /// The tile whose picture it is.
    var key: TileKey
  }

  /// By the place that each fills.
  private var shown: [TileKey: Shown] = [:]

  /// `scale`: the display's pixels per pt.
  @MainActor func show(_ scene: MapSceneModel, scale: Double) {
    let tiles = scene.tiles
    let places = Set(tiles.map(\.place))
    for (place, one) in shown where !places.contains(place) {
      one.layer.removeFromSuperlayer()
      shown[place] = nil
    }
    for tile in tiles {
      var one = shown[tile.place] ?? Shown(layer: CALayer(), picture: nil, key: tile.key)
      if one.layer.superlayer == nil { addSublayer(one.layer) }
      one.layer.frame = onPixels(tile.frame, scale: scale)
      one.layer.contentsRect = CGRect(
        x: tile.part.x, y: tile.part.y, width: tile.part.width, height: tile.part.height)
      one.key = tile.key
      let picture = scene.picture(of: tile.key) as? UIImage
      if one.picture !== picture {
        one.picture = picture
        one.layer.contents = picture?.cgImage
      }
      shown[tile.place] = one
    }
  }

  /// The tiles as their layers show them, in pt of the map's layer.
  @MainActor func drawn(in map: CALayer) -> [DrawnTile] {
    var drawn: [DrawnTile] = []
    for one in shown.values where one.layer.contents != nil && !one.layer.isHidden && one.layer.opacity > 0 {
      let place = map.convert(one.layer.bounds, from: one.layer)
      let part = one.layer.contentsRect
      drawn.append(
        SceneTile.drawn(
          one.key,
          LayoutRect(
            x: Double(part.minX), y: Double(part.minY), width: Double(part.width), height: Double(part.height)),
          in: LayoutRect(
            x: Double(place.minX), y: Double(place.minY), width: Double(place.width), height: Double(place.height))))
    }
    return drawn
  }

  /// Neighbours share an edge that lies between two pixels: no line of the ground shows between them.
  private func onPixels(_ frame: LayoutRect, scale: Double) -> CGRect {
    func edge(_ place: Double) -> Double { (place * scale).rounded() / scale }
    let (left, top) = (edge(frame.x), edge(frame.y))
    return CGRect(
      x: left, y: top, width: edge(frame.x + frame.width) - left, height: edge(frame.y + frame.height) - top)
  }
}
