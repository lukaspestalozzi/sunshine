import Foundation
import Synchronization
import Testing

@testable import SunshineCore

/// Elevation tiles for a test: each is made or read when it is asked for the first time, and the
/// reader notes which were asked for.
final class TestTerrain: TerrainReader {
  private struct State {
    var made: [TileKey: TileHeights] = [:]
    var read: [TileKey] = []
    var wanted: [[TileKey]] = []
  }

  private let state = Mutex(State())
  private let make: @Sendable (TileKey) -> TileHeights

  init(_ make: @escaping @Sendable (TileKey) -> TileHeights) {
    self.make = make
  }

  func heights(_ key: TileKey) -> TileHeights {
    state.withLock {
      $0.read.append(key)
      if let made = $0.made[key] { return made }
      let made = make(key)
      $0.made[key] = made
      return made
    }
  }

  func want(_ keys: [TileKey]) { state.withLock { $0.wanted.append(keys) } }

  /// Every tile that was read, each time it was.
  var read: [TileKey] { state.withLock(\.read) }
  /// The hints, call by call.
  var wanted: [[TileKey]] { state.withLock(\.wanted) }

  func forget() {
    state.withLock {
      $0.read = []
      $0.wanted = []
    }
  }

  // MARK: Tiles

  private static let mapterhorn = URL(filePath: #filePath).appending(path: "../../../../spec/testdata/mapterhorn")
    .standardized

  /// The pinned tiles of `spec/testdata/`; what is not there is unavailable.
  static func pinned(_ change: @escaping @Sendable (TileKey) -> TileHeights? = { _ in nil }) -> TestTerrain {
    TestTerrain { key in
      if let changed = change(key) { return changed }
      let file = mapterhorn.appending(path: "\(key).webp")
      guard let data = try? Data(contentsOf: file), let tile = try? decodeElevationTile(data, key: key) else {
        return .unavailable
      }
      return .tile(tile)
    }
  }

  static let side = ElevationTile.side

  static func flat(_ height: Float) -> @Sendable (TileKey) -> TileHeights {
    let heights = [Float](repeating: height, count: side * side)
    return { .tile(ElevationTile(key: $0, heights: heights)) }
  }

  /// A tile whose heights depend on the global column alone.
  static func columns(_ key: TileKey, _ height: (Int) -> Float) -> TileHeights {
    let row = (0..<side).map { height(key.x * side + $0) }
    return .tile(ElevationTile(key: key, heights: (0..<side).flatMap { _ in row }))
  }

  /// A tile whose heights depend on the global column and row.
  static func pixels(_ key: TileKey, _ height: (Int, Int) -> Float) -> TileHeights {
    var heights = [Float](repeating: 0, count: side * side)
    for j in 0..<side {
      for i in 0..<side { heights[j * side + i] = height(key.x * side + i, key.y * side + j) }
    }
    return .tile(ElevationTile(key: key, heights: heights))
  }

  /// The position of a place among the global pixels of a zoom, the inverse of TERR-1's formulas.
  static func position(x: Double, y: Double, zoom: Int) -> LatLon {
    let n = Double(side << zoom)
    return LatLon(
      lat: atan(sinh(.pi * (1 - 2 * (y + 0.5) / n))) * 180 / .pi, lon: (x + 0.5) / n * 360 - 180)
  }
}

/// TERR-1 to TERR-3, EARTH-2 and TERR-5's height bound. The cases check the values on the pinned
/// tiles; these tests check what the cases cannot reach: TERR-2 above all.
struct TerrainTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  /// The corner that four tiles share, as the first column and row of the south-eastern one.
  private static let corner = (column: 2138 * 512, row: 1448 * 512)

  /// Heights that rise evenly are what the bilinear interpolation gives back at every position.
  private static let slope: @Sendable (Int, Int) -> Double = {
    1000 + Double($0 - corner.column) * 0.25 + Double($1 - corner.row) * 0.5
  }

  @Test(arguments: [(-0.75, -0.75), (-0.5, 3.25), (7.5, -0.125), (0, 0), (-1, -1), (200.3, -300.6)])
  func aHeightIsInterpolatedAcrossTheBordersOfTiles(_ dx: Double, _ dy: Double) throws {
    let terrain = TestTerrain { key in TestTerrain.pixels(key) { Float(Self.slope($0, $1)) } }
    let p = TestTerrain.position(x: Double(Self.corner.column) + dx, y: Double(Self.corner.row) + dy, zoom: 12)
    let height = try #require(TerrainSampler(terrain).height(p, demZoom: 12))
    #expect(abs(height - (1000 + dx * 0.25 + dy * 0.5)) < 1e-4)
    #expect(Set(terrain.read) == Set(altitudeTiles(at: p)))
  }

  @Test func theLastAndTheFirstColumnMeetAtThe180thMeridian() throws {
    let last = 4096 * 512 - 1
    let terrain = TestTerrain { key in TestTerrain.columns(key) { $0 == last ? 100 : $0 == 0 ? 200 : 9999 } }
    #expect(TerrainSampler(terrain).height(LatLon(lat: 46, lon: 180), demZoom: 12) == 150)
    #expect(TerrainSampler(terrain).height(LatLon(lat: 46, lon: -180), demZoom: 12) == 150)
    let quarter = 360 / Double(4096 * 512) / 4
    let height = try #require(altitude(at: LatLon(lat: 46, lon: quarter - 180), terrain))
    #expect(abs(height - 175) < 1e-4)
    #expect(Set(terrain.read.map(\.x)) == [0, 4095])
  }

  @Test func theAltitudeAsksForItsTilesOnceAndTogether() {
    let terrain = TestTerrain(TestTerrain.flat(700))
    let p = LatLon(lat: 46.55886, lon: 7.91016)
    #expect(altitude(at: p, terrain) == 700)
    #expect(terrain.read.count == 4)
    #expect(terrain.wanted == [terrain.read])
    #expect(Set(terrain.read) == Set(altitudeTiles(at: p)))
  }

  @Test func beyondTheMapElevationIsUnknownAndNoTileIsAskedFor() {
    let terrain = TestTerrain(TestTerrain.flat(700))
    let limit = Earth.latitudeLimit
    for lat in [limit.nextUp, -limit.nextUp, 90] {
      #expect(altitude(at: LatLon(lat: lat, lon: 8), terrain) == nil)
      #expect(altitudeTiles(at: LatLon(lat: lat, lon: 8)) == [])
    }
    #expect(terrain.read == [] && terrain.wanted == [])
    // At the limit itself, half a pixel outside the centres of the outermost row.
    #expect(altitude(at: LatLon(lat: limit, lon: 8), terrain) == 700)
    #expect(altitude(at: LatLon(lat: -limit, lon: 8), terrain) == 700)
    #expect(Set(terrain.read.map(\.y)) == [0, 4095])
  }

  // MARK: TERR-2

  /// Rough terrain: no two pixels alike.
  private static func rough(_ zoom: Int, _ i: Int, _ j: Int) -> Double {
    Double((i &* 7919 &+ j &* 104_729 &+ zoom &* 31) & 1023)
  }

  /// The height at a pixel of `zoom` resampled from `published`, by TERR-2 read literally: from zoom
  /// to zoom, each time bilinearly at the pixel centres.
  private static func resampled(_ zoom: Int, _ i: Int, _ j: Int, from published: Int) -> Double {
    if zoom == published { return rough(zoom, i, j) }
    return bilinear(Double(i) / 2 - 0.25, Double(j) / 2 - 0.25) { resampled(zoom - 1, $0, $1, from: published) }
  }

  private static func bilinear(_ x: Double, _ y: Double, _ height: (Int, Int) -> Double) -> Double {
    let (i, j) = (Int(floor(x)), Int(floor(y)))
    let (e, s) = (x - floor(x), y - floor(y))
    return (height(i, j) * (1 - e) + height(i + 1, j) * e) * (1 - s)
      + (height(i, j + 1) * (1 - e) + height(i + 1, j + 1) * e) * s
  }

  private static func rough(published: Int) -> TestTerrain {
    TestTerrain { key in
      key.z > published ? .notPublished : TestTerrain.pixels(key) { Float(rough(key.z, $0, $1)) }
    }
  }

  /// Inside a tile, at the border of its zoom-14 tile, and where zoom-12 tiles meet.
  private static let places = [(4 * 100.0 + 1.3, 4 * 77.0 + 2.6), (511.4, 100.2), (-0.7, -0.2)]

  @Test(arguments: [13, 12])
  func aTileThatIsNotPublishedIsReplacedByTheNextCoarserOne(_ published: Int) throws {
    for (dx, dy) in Self.places {
      let (x, y) = (Double(Self.corner.column * 4) + dx, Double(Self.corner.row * 4) + dy)
      let terrain = Self.rough(published: published)
      let height = try #require(
        TerrainSampler(terrain).height(TestTerrain.position(x: x, y: y, zoom: 14), demZoom: 14))
      let expected = Self.bilinear(x, y) { Self.resampled(14, $0, $1, from: published) }
      #expect(abs(height - expected) < 1e-3)
      #expect(Set(terrain.read).count == terrain.read.count)
    }
  }

  @Test(arguments: [13, 12])
  func theStandInOfAWholeTileHasTheHeightsOfItsPixels(_ published: Int) {
    let terrain = Self.rough(published: published)
    let tiles = TerrainTiles(terrain)
    // The upper left quarter of its parent, and the lower right one.
    for key in [TileKey(z: 14, x: 8552, y: 5792), TileKey(z: 14, x: 8553, y: 5793)] {
      var stood: ElevationTile?
      while stood == nil {
        switch tiles.whole(key) {
        case .absent: tiles.load()
        case .missing: return #expect(Bool(false), "the stand-in is missing")
        case .tile(let tile): stood = tile
        }
      }
      // Only the tiles above it were read.
      #expect(terrain.read.allSatisfy { $0.x == key.x >> (14 - $0.z) && $0.y == key.y >> (14 - $0.z) })
      var (wrong, unknown) = (0, 0)
      for row in stride(from: 0, to: 512, by: 7) + [511] {
        for column in stride(from: 0, to: 512, by: 7) + [511] {
          let height = stood?.height(column: column, row: row) ?? .nan
          if height.isNaN {
            unknown += 1
          } else if case .metres(let h) = tiles.pixel(
            zoom: 14, column: key.x * 512 + column, row: key.y * 512 + row), h == Double(height)
          {
            continue
          } else {
            wrong += 1
          }
        }
      }
      #expect(wrong == 0)
      // One outermost row and column need a neighbour of the parent.
      #expect((1...300).contains(unknown))
      terrain.forget()
    }
  }

  @Test func whatIsNotPublishedAtZoom12IsTheSea() {
    let answers: [@Sendable (TileKey) -> TileHeights] = [
      { $0.z > 12 ? .notPublished : .sea }, { _ in .notPublished }, { _ in .sea },
    ]
    for answer in answers {
      #expect(altitude(at: Self.interlaken, TestTerrain(answer)) == 0)
      #expect(TerrainSampler(TestTerrain(answer)).height(Self.interlaken, demZoom: 14) == 0)
      #expect(TerrainSampler(TestTerrain(answer)).height(Self.interlaken, demZoom: 10) == 0)
    }
  }

  @Test func anUnavailableTileHasNoFallBack() {
    let terrain = TestTerrain { $0.z == 14 ? .unavailable : TestTerrain.flat(700)($0) }
    #expect(TerrainSampler(terrain).height(Self.interlaken, demZoom: 14) == nil)
    #expect(terrain.read.map(\.z) == [14])
    // The stand-in of a tile that is not published can be unavailable too.
    let coarser = TestTerrain { $0.z == 14 ? .notPublished : $0.z == 13 ? .unavailable : TestTerrain.flat(700)($0) }
    #expect(TerrainSampler(coarser).height(Self.interlaken, demZoom: 14) == nil)
    #expect(!coarser.read.contains { $0.z == 12 })
  }

  @Test func aHeightThatNeedsOneUnavailableTileIsUnknown() {
    let terrain = TestTerrain { $0.x == 2138 ? .unavailable : TestTerrain.flat(700)($0) }
    let across = TestTerrain.position(x: Double(Self.corner.column) - 0.4, y: 741_000, zoom: 12)
    let before = TestTerrain.position(x: Double(Self.corner.column) - 1.1, y: 741_000, zoom: 12)
    #expect(altitude(at: across, terrain) == nil)
    #expect(altitude(at: before, terrain).map { abs($0 - 700) < 1e-9 } == true)
  }

  @Test func aTileOfAnotherSizeIsUnavailable() {
    let terrain = TestTerrain { .tile(ElevationTile(key: $0, size: 2, heights: [1, 2, 3, 4])) }
    #expect(altitude(at: Self.interlaken, terrain) == nil)
  }

  // MARK: TERR-5

  @Test func theHeightBoundOfEuropeEndsAtItsEdges() {
    for (lat, lon) in [(35.0, -25.0), (72, 35), (46.7, 7.9)] {
      #expect(heightBound(at: LatLon(lat: lat, lon: lon)) == 4810)
    }
    for (lat, lon) in [(34.999, 0.0), (72.001, 0), (50, -25.001), (50, 35.001), (-46, 8)] {
      #expect(heightBound(at: LatLon(lat: lat, lon: lon)) == 8849)
    }
  }
}
