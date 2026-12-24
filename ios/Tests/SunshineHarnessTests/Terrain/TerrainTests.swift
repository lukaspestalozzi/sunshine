import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineHarness

private let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
private let header = ["part", "from", "to", "azimuths", "height"]

/// The terrain of a table around Interlaken.
private func shape(_ rows: [String]...) throws -> StatedTerrainShape {
  try TerrainTable.shape([header] + rows, around: interlaken)
}

/// So many metres from Interlaken in a direction, by the app's own great circles.
private func away(_ metres: Double, _ azimuth: Double) -> LatLon {
  destination(from: interlaken, bearingDegrees: azimuth, metres: metres)
}

/// The tile that holds a position.
private func tileKey(_ p: LatLon, _ zoom: Int) -> TileKey {
  let pixel = demPixel(p, demZoom: zoom)
  return TileKey(z: zoom, x: Int((pixel.x + 0.5) / 512), y: Int((pixel.y + 0.5) / 512))
}

@Suite("Synthetic terrain", .timeLimit(.minutes(2)))
struct TerrainShapeTests {
  @Test("the first part that holds a position decides: no heights, the ground, a sector, a band, the plain")
  func order() throws {
    let shape = try shape(
      ["plain", "", "", "", "100 m"], ["band", "-10 km", "10 km", "", "200 m"],
      ["band", "-20 km", "20 km", "", "250 m"], ["sector", "0 m", "2 km", "0°–180°", "300 m"],
      ["sector", "0 m", "3 km", "90°–270°", "400 m"], ["ground", "", "", "", "0.6 km"],
      ["no heights", "1 km", "1.5 km", "90°–100°", ""])
    #expect(shape.height(at: interlaken) == 600)
    #expect(shape.height(at: away(4.9, 45)) == 600)
    #expect(shape.height(at: away(5.1, 45)) == 300)
    #expect(shape.height(at: away(1200, 95)) == nil)
    #expect(shape.height(at: away(1200, 101)) == 300)
    #expect(shape.height(at: away(1200, 200)) == 400)
    #expect(shape.height(at: away(2500, 120)) == 400)
    #expect(shape.height(at: away(2500, 300)) == 200)
    #expect(shape.height(at: away(15_000, 0)) == 250)
    #expect(shape.height(at: away(25_000, 0)) == 100)
  }

  @Test("a sector has its nearer distance and both azimuths, and may go over north")
  func edges() throws {
    let shape = try shape(["ground", "", "", "", "0 m"], ["sector", "1 km", "2 km", "350°–10°", "9 m"])
    #expect(shape.height(at: away(1000.001, 0)) == 9 && shape.height(at: away(999.999, 0)) == 0)
    #expect(shape.height(at: away(1999.999, 0)) == 9 && shape.height(at: away(2000.001, 0)) == 0)
    #expect(shape.height(at: away(1500, 350.0001)) == 9 && shape.height(at: away(1500, 349.999)) == 0)
    #expect(shape.height(at: away(1500, 9.9999)) == 9 && shape.height(at: away(1500, 10.001)) == 0)
    let azimuths = StatedTerrainShape.Azimuths(from: 350, to: 10)
    #expect(azimuths.holds(350) && azimuths.holds(10) && azimuths.holds(0) && !azimuths.holds(10.01))
  }

  @Test("`0°–359.75°` is the whole circle, also between the last azimuth and north")
  func circle() throws {
    let shape = try shape(["sector", "1 km", "2 km", "0°–359.75°", "9 m"])
    for azimuth in stride(from: 359.7, through: 360.1, by: 0.05) {
      #expect(shape.height(at: away(1500, azimuth)) == 9, "\(azimuth)")
    }
  }

  @Test("the ground is 500 m and the plain the ground's where no row says otherwise")
  func defaults() throws {
    #expect(try shape(["band", "1 km", "2 km", "", "9 m"]).height(at: interlaken) == 500)
    #expect(try shape(["ground", "", "", "", "77 m"]).height(at: away(9000, 9)) == 77)
  }

  @Test("the heights are written absolute, above the ground, or as an elevation angle from it")
  func heights() throws {
    let shape = try shape(
      ["ground", "", "", "", "700 m"], ["sector", "1 km", "100 km", "0°–90°", "1000 m above the ground"],
      ["sector", "1 km", "100 km", "91°–180°", "at 8°"], ["sector", "1 km", "100 km", "181°–270°", "at -1.5°"])
    #expect(shape.height(at: away(50_000, 45)) == 1700)
    // EARTH-3: d · tan 8° + d² · 0.87 / (2 · 6371 km).
    let seen = try #require(shape.height(at: away(50_000, 135)))
    #expect(abs(seen - (700 + 7027.04 + 170.70)) < 0.1)
    let below = try #require(shape.height(at: away(10_000, 200)))
    #expect(abs(below - (700 - 261.86 + 6.83)) < 0.1)
  }

  @Test(
    "a table that a scenario could not mean is refused",
    arguments: [
      ["hill", "", "", "", "9 m"], ["ground", "1 m", "", "", "9 m"], ["ground", "", "", "", ""],
      ["sector", "1 km", "2 km", "", "9 m"], ["sector", "2 km", "1 km", "0°–90°", "9 m"],
      ["sector", "1 km", "2 km", "0-90", "9 m"], ["band", "1 km", "2 km", "0°–90°", "9 m"],
      ["band", "2 km", "2 km", "", "9 m"], ["no heights", "1 km", "2 km", "0°–90°", "9 m"],
      ["sector", "1 km", "2 km", "0°–90°", "high"],
    ])
  func refused(_ row: [String]) {
    #expect(throws: StepError.self) { try shape(row) }
  }

  @Test("a table with an unknown column, or without rows, is refused")
  func refusedTables() {
    let row = ["ground", "", "", "", "9 m"]
    #expect(throws: StepError.self) {
      try TerrainTable.shape([["part", "from", "to", "direction", "height"], row], around: interlaken)
    }
    #expect(throws: StepError.self) { try TerrainTable.shape([header], around: interlaken) }
    #expect(throws: StepError.self) { try shape(row, row) }
  }
}

@Suite("Synthetic elevation tiles", .timeLimit(.minutes(4)))
struct TerrainTilesTests {
  /// The table of every part, each of which has pixels in the tiles below.
  private func hills() throws -> StatedTerrainShape {
    try shape(
      ["ground", "", "", "", "567.8 m"], ["plain", "", "", "", "321.1 m"],
      ["sector", "300 m", "900 m", "340°–80°", "at 30°"], ["sector", "0.2 km", "1.2 km", "100°–260°", "1444.4 m"],
      ["band", "-100 m", "250 m", "", "12.3 m"])
  }

  @Test("each pixel holds the height at its centre, to the nearest 1/256 m", arguments: [10, 12, 14])
  func pixels(zoom: Int) throws {
    let shape = try hills()
    let key = tileKey(interlaken, zoom)
    let (status, body) = try SyntheticTiles(shape).tile(key)
    #expect(status == 200)
    let tile = try decodeElevationTile(body, key: key)
    // Where the anchor's own surroundings lie, and a mesh over the whole tile.
    let anchor = demPixel(interlaken, demZoom: zoom)
    let (column, row) = (Int(anchor.x) - key.x * 512, Int(anchor.y) - key.y * 512)
    var places = stride(from: 0, to: 512, by: 7).flatMap { y in stride(from: 0, to: 512, by: 7).map { ($0, y) } }
    places += (-20...20).flatMap { dy in (-20...20).map { (column + $0, row + dy) } }
    var heights: Set<Float> = []
    for (x, y) in places where (0..<512).contains(x) && (0..<512).contains(y) {
      let centre = latLon(
        worldPtX: Double(key.x * 512 + x) + 0.5, y: Double(key.y * 512 + y) + 0.5, mapZoom: Double(zoom))
      let expected = try #require(shape.height(at: centre))
      let found = tile.height(column: x, row: y)
      heights.insert(found)
      #expect(abs(Double(found) - expected) <= 0.5 / 256 + 1e-6, "pixel \(x), \(y)")
    }
    #expect(heights.count > 3)
  }

  @Test("the app's horizon sees a sector `at` an angle at that angle, and altitude the ground")
  func horizon() throws {
    final class Reader: TerrainReader {
      let tiles: SyntheticTiles
      init(_ tiles: SyntheticTiles) { self.tiles = tiles }
      func want(_ keys: [TileKey]) {}
      func heights(_ key: TileKey) -> TileHeights {
        guard let (status, body) = try? tiles.tile(key), status == 200,
          let tile = try? decodeElevationTile(body, key: key)
        else { return .unavailable }
        return .tile(tile)
      }
    }
    let shape = try shape(["ground", "", "", "", "500 m"], ["sector", "1 km", "1.3 km", "0°–359.75°", "at 30°"])
    let reader = Reader(SyntheticTiles(shape))
    for azimuths in [359.0...361.0, 179.0...181.0] {
      let horizon = try #require(
        traceHorizon(at: interlaken, reader, towards: azimuths, cancel: .never))
      let i = (Int(azimuths.lowerBound * 4) + 4) % 1440
      let lower = Double(horizon.lower[i])
      let upper = horizon.upper.map { Double($0[i]) } ?? lower
      #expect(upper == lower && abs(lower - 30) < 0.1, "\(lower) to \(upper) degrees at \(azimuths)")
      #expect(abs(horizon.groundHeight - 500) < 0.01)
    }
  }

  @Test("a tile is unavailable exactly when its square and a part without heights meet")
  func gaps() throws {
    let ring = SyntheticTiles(try shape(["no heights", "20 km", "25 km", "0°–359.75°", ""]))
    // Every tile near the ring, against positions on a fine mesh of each.
    for zoom in [9, 10, 11] {
      let middle = tileKey(interlaken, zoom)
      for dx in -3...3 {
        for dy in -3...3 {
          let key = TileKey(z: zoom, x: middle.x + dx, y: middle.y + dy)
          let square = MapSquare(key)
          let mesh: [LatLon] = (0...64).flatMap { v in
            (0...64).map { u in square.point(Double(u) / 64, Double(v) / 64) }
          }
          let distances: [Double] = mesh.map { distanceMetres(interlaken, $0) }
          let holds = distances.contains { d in 20_000 <= d && d < 25_000 }
          let (nearest, farthest) = (distances.min() ?? 0, distances.max() ?? 0)
          let status = try ring.tile(key).status
          // The mesh can miss what the tile only just touches, never the other way round.
          if holds { #expect(status == 500, "\(key)") }
          if nearest > 25_300 || farthest < 19_700 { #expect(status == 200, "\(key)") }
        }
      }
    }
  }

  @Test("a part without heights inside one tile, or behind an azimuth, is found")
  func smallGaps() throws {
    // 40 m wide, in the middle of a tile of zoom 8, which is 107 km wide.
    let small = SyntheticTiles(try shape(["no heights", "3 km", "3.04 km", "200°–200.5°", ""]))
    #expect(try small.tile(tileKey(interlaken, 8)).status == 500)
    #expect(try small.tile(tileKey(away(3020, 200.2), 14)).status == 500)
    #expect(try small.tile(tileKey(interlaken, 14)).status == 200)
    let wedge = SyntheticTiles(try shape(["no heights", "2 km", "40 km", "80°–100°", ""]))
    #expect(try wedge.tile(tileKey(away(20_000, 90), 12)).status == 500)
    #expect(try wedge.tile(tileKey(away(20_000, 270), 12)).status == 200)
    #expect(try wedge.tile(tileKey(away(20_000, 60), 12)).status == 200)
    // The body of an unavailable tile is empty: nothing of it could be read as a height.
    #expect(try wedge.tile(tileKey(away(20_000, 90), 12)).body.isEmpty)
  }

  @Test("a tile that lies wholly in one part has one height, whichever part that is")
  func flatTiles() throws {
    let tiles = SyntheticTiles(
      try shape(
        ["band", "5 km", "50 km", "", "800 m"], ["sector", "60 km", "150 km", "90°–270°", "1234.5 m"]))
    let expected = [(away(20_000, 0), Float(800)), (away(100_000, 180), 1234.5), (away(100_000, 0), 500)]
    for (place, height) in expected {
      let key = tileKey(place, 13)
      let heights = try decodeElevationTile(try tiles.tile(key).body, key: key).heights
      #expect(Set(heights) == [height])
    }
  }
}

@Suite("The pinned tile sets")
struct TerrainPinnedTests {
  private let testdata = URL(fileURLWithPath: "\(Repository.root)/spec/testdata")

  @Test("a tile of a set is its file, unchanged; any other fails the scenario and says why")
  func files() throws {
    let terrain = try PinnedTileSets(["T-INT"], testdata: testdata)
    let key = TileKey(z: 12, x: 2137, y: 1445)
    let file = FileManager.default.contents(atPath: "\(testdata.path)/mapterhorn/\(key).webp")
    #expect(try terrain.tile(key).body == file && terrain.tile(key).status == 200)
    // A tile of another set.
    let other = TileKey(z: 14, x: 8551, y: 5789)
    let error = #expect(throws: StepError.self) { try terrain.tile(other) }
    #expect(error?.description.contains("14/8551/5789, which is not in T-INT") == true)
    #expect(try PinnedTileSets(["T-INT", "T-LAU"], testdata: testdata).tile(other).status == 200)
  }

  @Test("an unknown set fails the step")
  func unknown() {
    #expect(throws: StepError.self) { try PinnedTileSets(["T-INT", "T-XYZ"], testdata: testdata) }
  }
}

@Suite("Stated horizons")
struct TerrainHorizonTests {
  private let columns = ["azimuths", "angle", "upper"]

  @Test("later rows override earlier ones, and complete azimuths have equal bounds")
  func rows() throws {
    let horizon = try TerrainTable.horizon([
      columns, ["0°–359.75°", "-1°", "80°"], ["80°–100°", "20.5°", ""], ["100°", "3°", "4°"],
      ["359.5°–0.25°", "7°", ""],
    ])
    let upper = try #require(horizon.upper)
    #expect(horizon.lower.count == 1440 && upper.count == 1440)
    #expect(horizon.lower[319] == -1 && upper[319] == 80)
    #expect(horizon.lower[320] == 20.5 && upper[320] == 20.5 && horizon.lower[399] == 20.5)
    #expect(horizon.lower[400] == 3 && upper[400] == 4 && horizon.lower[401] == -1)
    #expect([1438, 1439, 0, 1].allSatisfy { horizon.lower[$0] == 7 } && horizon.lower[2] == -1)
  }

  @Test("a horizon without an upper bound is complete")
  func complete() throws {
    #expect(try TerrainTable.horizon([["azimuths", "angle"], ["0°–359.75°", "10°"]]) == TerrainTable.horizon(at: 10))
    #expect(TerrainTable.horizon(at: -30).upper == nil)
  }

  @Test(
    "rows that leave an azimuth out, or that no horizon can have, are refused",
    arguments: [
      ["0°–359.5°", "1°", ""], ["0.1°–359.75°", "1°", ""], ["0°–359.75°", "10°", "9°"], ["0°–359.75°", "91°", ""],
      ["0°–359.75°", "", "9°"], ["all", "1°", ""],
    ])
  func refused(_ row: [String]) {
    #expect(throws: StepError.self) { try TerrainTable.horizon([columns, row]) }
  }
}

/// The definitions of STEPS 6.3 with the texts that the iOS scenarios write.
@MainActor
@Suite("The terrain steps", .timeLimit(.minutes(2)))
struct TerrainStepsTests {
  @Test("every terrain, horizon and sun that a scenario states is taken")
  func written() async throws {
    let rig = try Rig()
    var seen: Set<String> = []
    let calls = try Repository.features().flatMap(\.scenarios).flatMap(\.steps)
      .filter { seen.insert("\($0.text) \($0.table)").inserted }
      .compactMap { try? rig.runner.book.call($0) }.filter { (20...24).contains($0.number) || $0.number == 202 }
    #expect(Set(calls.map(\.number)) == [20, 21, 22, 23, 24, 202] && calls.count > 40)
    for call in calls {
      // Another suite's clock runs while a step decodes its terrain on the main thread.
      await Task.yield()
      let world = try rig.world()
      let body = try #require(call.body)
      do {
        try await body(world, rig.device, call.arguments)
      } catch {
        Issue.record("step \(call.number) \(call.arguments.reading.parameters) \(call.arguments.table): \(error)")
      }
      if [23, 24].contains(call.number) { #expect(world.state.overrides.horizons.count == 1) }
      if call.number == 202 { #expect(world.state.overrides.sun != nil) }
    }
  }
}
