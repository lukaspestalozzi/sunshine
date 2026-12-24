// What an offline region holds (REG-3, REG-4).
import Foundation

/// The tiles of a region, each kind by zoom, column and row: the order in which the app fetches them.
public struct RegionPlan: Sendable, Hashable {
  /// Below this map zoom no area can be added (REG-3): ask for no plan there.
  public static let minimumMapZoom = 11.0

  public var mapTiles: [TileKey]
  public var elevationTiles: [TileKey]
  /// The area as shares of the width of the Mercator world.
  public var worldWidth, worldHeight: Double

  public init(
    mapTiles: [TileKey] = [], elevationTiles: [TileKey] = [], worldWidth: Double = 0, worldHeight: Double = 0
  ) {
    self.mapTiles = mapTiles
    self.elevationTiles = elevationTiles
    self.worldWidth = worldWidth
    self.worldHeight = worldHeight
  }
}

/// The plan for the area that a map view shows; nil across the 180° meridian.
public func regionPlan(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double) -> RegionPlan? {
  let view = WorldBox(centre: centre, mapZoom: mapZoom, widthPt: widthPt, heightPt: heightPt)
  guard view.west >= 0, view.east <= 1 else { return nil }
  // The overlay's cells cover the view, so those at its edges are decided up to a cell beside it.
  let cells = WorldBox(
    centre: centre, mapZoom: mapZoom, widthPt: widthPt + 2 * largestCellPt, heightPt: heightPt + 2 * largestCellPt)
  return RegionPlan(
    mapTiles: (6...17).flatMap { view.mapTiles(zoom: $0) },
    elevationTiles: elevationMargins.flatMap { cells.elevationTiles(zoom: $0.zoom, margin: $0.metres) },
    worldWidth: view.east - view.west, worldHeight: view.south - view.north)
}

/// The numbers of the line that REG-3 shows before a download.
public func regionEstimate(_ plan: RegionPlan, latitude: Double) -> (widthKm: Double, heightKm: Double, minutes: Int) {
  let kmPerWorld = groundMetresPerPt(latitude: latitude, mapZoom: 0) * 512 / 1000
  let tiles = max(plan.mapTiles.count, plan.elevationTiles.count)
  // 5 requests in a second.
  return (plan.worldWidth * kmPerWorld, plan.worldHeight * kmPerWorld, (tiles + 299) / 300)
}

/// OVL-9: no resolution has larger cells.
private let largestCellPt = 8.0

/// How far beside its area a region holds the elevation of each zoom: as far as TERR-4 reads it
/// around a position. Zoom 13 stands in for the tiles of zoom 14 that are not published (TERR-2);
/// zoom 12 does too, and gives the altitude.
private let elevationMargins: [(zoom: Int, metres: Double)] = {
  let bands = DistanceBand.all.map { (zoom: $0.zoom, metres: $0.to) }
  return (bands + bands.filter { $0.zoom == 14 }.map { (13, $0.metres) }).sorted { $0.zoom < $1.zoom }
}()

/// A box on the Mercator world of width 1, x to the east and y to the south.
private struct WorldBox {
  var west, east, north, south: Double

  init(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double) {
    let size = 512 * exp2(mapZoom)
    let middle = worldPt(centre, mapZoom: mapZoom)
    west = (middle.x - widthPt / 2) / size
    east = (middle.x + widthPt / 2) / size
    // Beyond the map's limit there are no tiles.
    north = max(0, (middle.y - heightPt / 2) / size)
    south = min(1, (middle.y + heightPt / 2) / size)
  }

  func mapTiles(zoom: Int) -> [TileKey] {
    let side = 1 << zoom
    // A tile that the box only touches with its edge is not in it.
    let range = { (from: Double, to: Double) in
      let first = min(max(Int((from * Double(side)).rounded(.down)), 0), side - 1)
      return first...min(max(Int((to * Double(side)).rounded(.up)) - 1, first), side - 1)
    }
    return Self.keys(zoom, columns: Array(range(west, east)), rows: range(north, south))
  }

  /// The tiles that hold a height within so many metres of the box. A height takes the pixel centres
  /// around its position, and where a tile is not published those of the coarser zoom around them:
  /// at most two pixels away.
  func elevationTiles(zoom: Int, margin: Double) -> [TileKey] {
    let grid = PixelGrid(zoom: zoom, tileSize: ElevationTile.side)
    let angle = margin / Earth.radius
    let corners = (
      latLon(worldPtX: 256, y: north * 512, mapZoom: 0).lat, latLon(worldPtX: 256, y: south * 512, mapZoom: 0).lat
    )
    let degrees = angle * 180 / .pi
    let y = { (lat: Double) in grid.pixel(LatLon(lat: min(max(lat, -89), 89), lon: 0)).y }
    let rows = (
      top: Int(y(corners.0 + degrees).rounded(.down)) - 1, bottom: Int(y(corners.1 - degrees).rounded(.down)) + 2
    )
    // A circle reaches farthest east where its great circle touches a meridian; around a pole
    // everywhere.
    let turn = sin(angle) / cos(max(abs(corners.0), abs(corners.1)) * .pi / 180)
    let beside = turn < 1 ? asin(turn) / (2 * .pi) : 1
    let first = Int(((west - beside) * Double(grid.side) - 0.5).rounded(.down)) - 1
    let last = Int(((east + beside) * Double(grid.side) - 0.5).rounded(.down)) + 2
    // Tiles across the 180° meridian belong to the other side.
    let columns = Set(
      (floorDivided(first, by: grid.tileSize)...floorDivided(last, by: grid.tileSize)).map {
        grid.tile(column: $0 * grid.tileSize, row: 0).x
      })
    let row = { grid.tile(column: 0, row: $0).y }
    return Self.keys(zoom, columns: columns.sorted(), rows: row(rows.top)...row(rows.bottom))
  }

  private static func keys(_ zoom: Int, columns: [Int], rows: ClosedRange<Int>) -> [TileKey] {
    columns.flatMap { x in rows.map { TileKey(z: zoom, x: x, y: $0) } }
  }
}
