// Heights at positions (TERR-1 to TERR-3, TERR-5's bound).
import Foundation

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
  /// It asks only for the tiles of the pixel centres that carry weight.
  public func height(_ p: LatLon, demZoom: Int) -> Double? {
    guard isOnMap(p) else { return nil }
    if let stated = reader as? any StatedTerrain { return stated.groundHeight(p, demZoom: demZoom) }
    return TerrainTiles(reader).height(p, zoom: demZoom)
  }
}

/// The altitude that the app shows (TERR-3); nil: unknown.
public func altitude(at p: LatLon, _ reader: any TerrainReader) -> Double? {
  TerrainSampler(reader).height(p, demZoom: altitudeZoom)
}

/// The tiles that `altitude` reads.
public func altitudeTiles(at p: LatLon) -> [TileKey] {
  guard isOnMap(p) else { return [] }
  let grid = PixelGrid(zoom: altitudeZoom, tileSize: ElevationTile.side)
  let (x, y) = grid.pixel(p)
  var keys: [TileKey] = []
  for corner in PixelCorners(x: x, y: y) where corner.weight > 0 {
    let key = grid.tile(column: corner.column, row: corner.row)
    if !keys.contains(key) { keys.append(key) }
  }
  return keys
}

/// No terrain near a position is higher than this, in metres (TERR-5).
public func heightBound(at p: LatLon) -> Double {
  (35...72).contains(p.lat) && (-25...35).contains(p.lon) ? 4810 : 8849
}

/// The DEM zoom of the altitude (TERR-3).
private let altitudeZoom = 12
/// The coarsest zoom that stands in for a finer one; there a tile that is not published is sea (TERR-2).
private let coarsestStandIn = 12

/// Whether elevation is known at all at a latitude (EARTH-2).
func isOnMap(_ p: LatLon) -> Bool { abs(p.lat) <= Earth.latitudeLimit }

/// The quotient rounded down, for pixels west and north of the world's corner.
@inline(__always) func floorDivided(_ a: Int, by b: Int) -> Int { a >= 0 ? a / b : -((b - 1 - a) / b) }

/// The global pixels of a DEM zoom: centres at whole coordinates, x to the east, y to the south
/// (TERR-1). Columns go around the world; the rows end at its edges.
struct PixelGrid {
  let zoom: Int
  let tileSize: Int
  /// N of TERR-1: the pixels around the world.
  let side: Int

  init(zoom: Int, tileSize: Int) {
    self.zoom = zoom
    self.tileSize = tileSize
    side = tileSize << zoom
  }

  func pixel(_ p: LatLon) -> (x: Double, y: Double) {
    // atanh(sin φ) = ln(tan φ + 1 / cos φ).
    (
      (p.lon + 180) / 360 * Double(side) - 0.5,
      y(atanhOfSine: atanh(sin(p.lat * .pi / 180)))
    )
  }

  func y(atanhOfSine v: Double) -> Double { (1 - v / .pi) / 2 * Double(side) - 0.5 }

  /// The pixel centre that a column and a row stand for: around the 180° meridian, and beyond the
  /// outermost row the outermost row itself, half a pixel inside the map's edge.
  func inWorld(column: Int, row: Int) -> (column: Int, row: Int) {
    (column - floorDivided(column, by: side) * side, min(max(row, 0), side - 1))
  }

  func tile(column: Int, row: Int) -> TileKey {
    let (i, j) = inWorld(column: column, row: row)
    return TileKey(z: zoom, x: i / tileSize, y: j / tileSize)
  }
}

/// The four pixel centres around a point with their bilinear weights.
struct PixelCorners: Sequence, IteratorProtocol {
  private let column: Int
  private let row: Int
  private let east: Double
  private let south: Double
  private var given = 0

  init(x: Double, y: Double) {
    let (left, top) = (x.rounded(.down), y.rounded(.down))
    (column, row) = (Int(left), Int(top))
    (east, south) = (x - left, y - top)
  }

  mutating func next() -> (column: Int, row: Int, weight: Double)? {
    guard given < 4 else { return nil }
    let (dx, dy) = (given & 1, given >> 1)
    given += 1
    return (column + dx, row + dy, (dx == 1 ? east : 1 - east) * (dy == 1 ? south : 1 - south))
  }
}

/// The elevation tiles of one computation. It asks the reader for each tile once and never waits by
/// itself: a height that needs a tile which has not been read yet is `absent`, the tile is noted as
/// wanted, and `load` reads all that are, so that their requests run at the same time.
final class TerrainTiles {
  enum Height {
    case metres(Double)
    /// It needs an unavailable tile.
    case missing
    /// It needs tiles that `load` will read.
    case absent
  }

  /// The heights of a whole tile, for code that walks through many of its pixels.
  enum Whole {
    /// With NaN where a stand-in needs more than one tile: ask `pixel` there.
    case tile(ElevationTile)
    case missing
    case absent
  }

  let tileSize: Int
  private let reader: any TerrainReader
  private var known: [TileKey: TileHeights] = [:]
  private var wanted: [TileKey] = []
  private var standIns: [TileKey: ElevationTile] = [:]
  private var last: (key: TileKey, heights: Whole)?

  init(_ reader: any TerrainReader) {
    self.reader = reader
    tileSize = (reader as? any SizedTiles)?.tileSize ?? ElevationTile.side
  }

  func grid(zoom: Int) -> PixelGrid { PixelGrid(zoom: zoom, tileSize: tileSize) }

  /// Reads every tile that was wanted since the last time. It may block until they are there.
  func load(cancel: CancelFlag = .never) {
    reader.want(wanted)
    for key in wanted where !cancel.isCancelled { known[key] = reader.heights(key) }
    wanted.removeAll(keepingCapacity: true)
  }

  /// The height at a position of the map; nil: unknown. It loads what it needs.
  func height(_ p: LatLon, zoom: Int, cancel: CancelFlag = .never) -> Double? {
    let (x, y) = grid(zoom: zoom).pixel(p)
    while !cancel.isCancelled {
      switch height(x: x, y: y, zoom: zoom) {
      case .metres(let h): return h
      case .missing: return nil
      case .absent: load(cancel: cancel)
      }
    }
    return nil
  }

  /// The bilinear interpolation of the pixel centres that carry weight (TERR-1).
  func height(x: Double, y: Double, zoom: Int) -> Height {
    var sum = 0.0
    var absent = false
    for corner in PixelCorners(x: x, y: y) where corner.weight > 0 {
      switch pixel(zoom: zoom, column: corner.column, row: corner.row) {
      case .metres(let h): sum += corner.weight * h
      case .missing: return .missing
      case .absent: absent = true
      }
    }
    return absent ? .absent : .metres(sum)
  }

  /// The height at a pixel's centre: the tile's, or, where the tile is not published, that of the
  /// next coarser zoom at the same place (TERR-2), across the coarser tiles' borders.
  func pixel(zoom: Int, column: Int, row: Int) -> Height {
    let (i, j) = grid(zoom: zoom).inWorld(column: column, row: row)
    let key = TileKey(z: zoom, x: i / tileSize, y: j / tileSize)
    switch heights(key) {
    case nil: return .absent
    case .tile(let tile): return .metres(Double(tile.height(column: i % tileSize, row: j % tileSize)))
    case .sea: return .metres(0)
    case .unavailable: return .missing
    case .notPublished:
      // The centre of pixel i lies at (i + 0.5) / 2 − 0.5 of the coarser zoom.
      let coarser = height(x: Double(i) / 2 - 0.25, y: Double(j) / 2 - 0.25, zoom: zoom - 1)
      // As exact as the stand-in tiles below, so that both ways give the same height.
      if case .metres(let h) = coarser { return .metres(Double(Float(h))) }
      return coarser
    }
  }

  /// A tile with its heights, or the one that stands in for it.
  func whole(_ key: TileKey) -> Whole {
    if let last, last.key == key { return last.heights }
    let heights = findWhole(key)
    if case .absent = heights { return heights }
    last = (key, heights)
    return heights
  }

  private func findWhole(_ key: TileKey) -> Whole {
    switch heights(key) {
    case nil: return .absent
    case .tile(let tile): return .tile(tile)
    case .unavailable: return .missing
    case .sea: return .tile(standIn(key) { [Float](repeating: 0, count: tileSize * tileSize) })
    case .notPublished:
      // Every pixel of it lies nearest to a pixel of this one tile, so without it nothing is known.
      switch whole(TileKey(z: key.z - 1, x: key.x / 2, y: key.y / 2)) {
      case .absent: return .absent
      case .missing: return .missing
      case .tile(let coarser): return .tile(standIn(key) { resampled(coarser, right: key.x % 2, lower: key.y % 2) })
      }
    }
  }

  /// What the reader said of a tile; nil, and the tile is wanted, when it was not asked yet.
  private func heights(_ key: TileKey) -> TileHeights? {
    guard let heights = known[key] else {
      if !wanted.contains(key) { wanted.append(key) }
      return nil
    }
    switch heights {
    // TERR-1: a tile of another size is unavailable.
    case .tile(let tile) where tile.size != tileSize: return .unavailable
    case .notPublished where key.z <= coarsestStandIn: return .sea
    default: return heights
    }
  }

  private func standIn(_ key: TileKey, _ heights: () -> [Float]) -> ElevationTile {
    if let made = standIns[key] { return made }
    let made = ElevationTile(key: key, size: tileSize, heights: heights())
    standIns[key] = made
    return made
  }

  /// A quarter of a tile at the pixel centres of the next finer zoom. The outermost pixels need the
  /// coarser tile's neighbours: NaN.
  private func resampled(_ coarser: ElevationTile, right: Int, lower: Int) -> [Float] {
    let size = tileSize
    // Of pixel n of the finer tile: the coarser pixels before and after it, and the weight of the
    // second one; nil outside this coarser tile.
    let places = { (half: Int) in
      (0..<size).map { n -> (Int, Double)? in
        let at = Double(half * size + n) / 2 - 0.25
        let before = Int(at.rounded(.down))
        return before >= 0 && before + 1 < size ? (before, at - Double(before)) : nil
      }
    }
    let (columns, rows) = (places(right), places(lower))
    return coarser.heights.withUnsafeBufferPointer { h in
      [Float](unsafeUninitializedCapacity: size * size) { out, count in
        for j in 0..<size {
          for i in 0..<size {
            guard let (row, south) = rows[j], let (column, east) = columns[i] else {
              out[j * size + i] = .nan
              continue
            }
            let p = row * size + column
            let upper = Double(h[p]) * (1 - east) + Double(h[p + 1]) * east
            let lower = Double(h[p + size]) * (1 - east) + Double(h[p + size + 1]) * east
            out[j * size + i] = Float(upper * (1 - south) + lower * south)
          }
        }
        count = size * size
      }
    }
  }
}
