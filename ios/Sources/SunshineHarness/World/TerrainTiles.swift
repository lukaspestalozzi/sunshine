import Foundation
import SunshineCore
import Synchronization

/// The elevation tiles of a synthetic terrain (STEPS 4.3): each pixel holds the height at its centre,
/// and a tile that touches a part without heights is unavailable as a whole. A tile is made at its
/// first request. Trust-critical (QA-8).
final class SyntheticTiles: TerrainSource {
  let shape: StatedTerrainShape
  private struct Made {
    var tiles: [TileKey: Data] = [:]
    /// The tiles of one height, by it: most of a terrain is its plain.
    var flat: [Double: Data] = [:]
  }
  private let made = Mutex(Made())

  init(_ shape: StatedTerrainShape) { self.shape = shape }

  func tile(_ key: TileKey) throws -> (status: Int, body: Data) {
    let square = MapSquare(key)
    // Never 404, which would stand for a height (TERR-2).
    if shape.gaps.contains(where: { shape.touch(square, $0, depth: 12) }) { return (500, Data()) }
    if let body = made.withLock({ $0.tiles[key] }) { return (200, body) }
    let body = draw(square)
    made.withLock { $0.tiles[key] = body }
    return (200, body)
  }

  private func draw(_ square: MapSquare) -> Data {
    let side = ElevationTile.side
    let centres = (0..<side).map { (Double($0) + 0.5) / Double(side) }
    let lats = centres.map { square.point(0, $0).lat }
    let rows = lats.map { shape.heightOutsideSectors(lat: $0) }
    let sectors = shape.sectors.filter { shape.touch(square, $0.area, depth: 3) }
    let ground = StatedTerrainShape.Area(from: 0, to: StatedTerrainShape.groundRadius.nextUp)
    let mayHoldGround = shape.touch(square, ground, depth: 0)
    guard mayHoldGround || !sectors.isEmpty else {
      if Set(rows).count == 1 { return flat(rows[0]) }
      return TileImages.elevation { _, y in rows[y] }
    }

    let anchor = Meridian(of: shape.anchor)
    let parallels = lats.map { Parallel($0, from: shape.anchor.lat) }
    let columns = centres.map { Turned(square.point($0, 0).lon, from: shape.anchor.lon) }
    return TileImages.elevation { [shape] x, y in
      let d = anchor.distance(to: parallels[y], columns[x])
      if d <= StatedTerrainShape.groundRadius { return shape.ground }
      for sector in sectors where sector.area.from <= d && d < sector.area.to {
        let azimuths = sector.area.azimuths
        if azimuths.isCircle || azimuths.holds(anchor.azimuth(to: parallels[y], columns[x])) {
          return shape.height(of: sector, at: d)
        }
      }
      return rows[y]
    }
  }

  private func flat(_ height: Double) -> Data {
    if let body = made.withLock({ $0.flat[height] }) { return body }
    let body = TileImages.elevation { _, _ in height }
    made.withLock { $0.flat[height] = body }
    return body
  }
}

/// Real terrain (step 22): the pinned tiles of the scenario's sets, unchanged. Any other elevation
/// tile fails the scenario (STEPS 4.7).
struct PinnedTileSets: TerrainSource {
  let tiles: PinnedTiles
  let sets: [String]

  /// `testdata`: the folder `spec/testdata/`.
  init(_ sets: [String], testdata: URL) throws {
    do {
      tiles = try PinnedTiles(testdata: testdata)
    } catch { throw StepError("the pinned tiles cannot be read: \(error)") }
    self.sets = sets
    let unknown = sets.filter { !tiles.sets.contains($0) }
    guard unknown.isEmpty, !sets.isEmpty else {
      throw StepError("spec/testdata/ has no tile set \(unknown.joined(separator: ", "))")
    }
  }

  /// The program runs in the repository's root, the unit tests in `ios/`.
  static func testdata() throws -> URL {
    let folders = ["spec/testdata", "../spec/testdata"]
    guard let folder = folders.first(where: { FileManager.default.fileExists(atPath: "\($0)/manifest.csv") }) else {
      throw StepError("no folder spec/testdata")
    }
    return URL(fileURLWithPath: folder)
  }

  func tile(_ key: TileKey) throws -> (status: Int, body: Data) {
    guard let row = tiles.rows[key], !row.sets.isDisjoint(with: sets) else {
      throw StepError(
        "the app requested the elevation tile \(key), which is not in \(sets.joined(separator: " and ")) (STEPS 4.7)")
    }
    guard row.status == 200 else { return (row.status, Data()) }
    guard let file = try? tiles.file(key) else { throw StepError("spec/testdata/ has no file of the tile \(key)") }
    return (200, file)
  }
}
