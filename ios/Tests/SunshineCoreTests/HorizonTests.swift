import Foundation
import Testing

@testable import SunshineCore

/// TERR-4 and TERR-5 on tiles. The cases check the horizon on stated terrain, which has no tiles;
/// here the walk over tiles is held against the definition itself, sampled densely.
struct HorizonTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private static let drop = 0.87 / (2 * 6_371_000.0)
  private static let bands = [(5.0, 1500.0, 14), (1500, 6000, 12), (6000, 25000, 11), (25000, 150_000, 10)]

  private static func trace(
    _ p: LatLon, _ terrain: any TerrainReader, towards: ClosedRange<Double>? = nil
  ) -> Horizon? {
    traceHorizon(at: p, terrain, towards: towards, cancel: .never)
  }

  /// The great circle, written with the sine rules of spherical trigonometry.
  private static func along(_ p: LatLon, azimuth: Double, metres: Double) -> LatLon {
    let rad = Double.pi / 180
    let (lat, a, d) = (p.lat * rad, azimuth * rad, metres / 6_371_000)
    let there = asin(sin(lat) * cos(d) + cos(lat) * sin(d) * cos(a))
    let turn = atan2(sin(a) * sin(d) * cos(lat), cos(d) - sin(lat) * sin(there))
    var lon = p.lon + turn / rad
    if lon > 180 { lon -= 360 }
    return LatLon(lat: there / rad, lon: lon)
  }

  /// The definition of TERR-4 at one azimuth, sampled every 0.05 % of the distance: a kink of the
  /// terrain by 45° between two samples moves the angle by at most 0.004°.
  private static func definition(_ p: LatLon, _ terrain: TestTerrain, azimuth: Double) -> Double? {
    let tiles = TerrainTiles(terrain)
    guard let eye = tiles.height(p, zoom: 14) else { return nil }
    var highest = -Double.infinity
    for (from, to, zoom) in bands {
      var d = from
      while true {
        guard let h = tiles.height(along(p, azimuth: azimuth, metres: d), zoom: zoom) else { return nil }
        highest = max(highest, (h - eye) / d - drop * d)
        if d == to { break }
        d = min(to, d * 1.0005)
      }
    }
    return atan(highest) * 180 / .pi
  }

  /// At the foot of a wall, in a valley, on a pass, at the foot of cliffs, and far north.
  @Test(arguments: [
    (46.6863, 7.8632), (46.5935, 7.9091), (46.5853, 7.9610), (46.7694, 8.6918), (59.8787, 8.5942),
  ])
  func theHorizonIsThatOfTheDefinitionOnThePinnedTiles(_ lat: Double, _ lon: Double) throws {
    let p = LatLon(lat: lat, lon: lon)
    let terrain = TestTerrain.pinned()
    let horizon = try #require(Self.trace(p, terrain))
    #expect(horizon.upper == nil)
    // Every tile once.
    #expect(Set(terrain.read).count == terrain.read.count)
    for n in stride(from: 13, to: 1440, by: 240) {
      let expected = try #require(Self.definition(p, terrain, azimuth: Double(n) / 4))
      #expect(abs(Double(horizon.lower[n]) - expected) < 0.005, "azimuth \(Double(n) / 4)°")
    }
  }

  /// The same, where a part of zoom 14 is not published, and of that a part of zoom 13 neither.
  @Test func theHorizonIsThatOfTheDefinitionOverStandIns() throws {
    // The point's own zoom-14 tile is 8549/5783, its zoom-13 tile 4274/2891.
    let terrain = TestTerrain.pinned { key in
      key.z == 14 && key.x >= 8549 || key.z == 13 && key.y == 2891 ? .notPublished : nil
    }
    let horizon = try #require(Self.trace(Self.interlaken, terrain))
    #expect(horizon.upper == nil)
    #expect(Set(terrain.read).contains { $0.z == 13 })
    for n in stride(from: 5, to: 1440, by: 180) {
      let expected = try #require(Self.definition(Self.interlaken, terrain, azimuth: Double(n) / 4))
      #expect(abs(Double(horizon.lower[n]) - expected) < 0.005, "azimuth \(Double(n) / 4)°")
    }
  }

  /// BUDGET-5: at most 53 elevation tiles at the places of the reference setup.
  @Test(arguments: [(46.6863, 7.8632), (46.5935, 7.9091)])
  func aHorizonInTheAlpsReadsFewTiles(_ lat: Double, _ lon: Double) {
    let terrain = TestTerrain.pinned()
    _ = Self.trace(LatLon(lat: lat, lon: lon), terrain)
    #expect((1...53).contains(terrain.read.count))
  }

  // MARK: Tiles that are drawn

  /// The distance towards 90° at which the ray crosses the centres of a column.
  private static func distance(from p: LatLon, toColumn column: Int, zoom: Int) -> Double {
    let turn = (TestTerrain.position(x: Double(column), y: 0, zoom: zoom).lon - p.lon) * .pi / 180
    return 6_371_000 * atan(tan(turn) * cos(p.lat * .pi / 180))
  }

  private static func column(at metres: Double, east p: LatLon, zoom: Int) -> Int {
    let lon = along(p, azimuth: 90, metres: metres).lon
    return Int(((lon + 180) / 360 * Double(512 << zoom) - 0.5).rounded())
  }

  /// A plain at 500 m with a wall one pixel wide in the tiles of one zoom.
  private static func wall(_ height: Float, column wall: Int, zoom: Int) -> TestTerrain {
    let plain = TestTerrain.flat(500)
    return TestTerrain { key in
      key.z == zoom && key.x == wall / 512 ? TestTerrain.columns(key) { $0 == wall ? height : 500 } : plain(key)
    }
  }

  /// A narrow ridge counts with its full height, and each zoom only within its distances.
  @Test(arguments: [(700.0, 14), (4000, 12), (15000, 11), (100_000, 10)])
  func aRidgeCountsInTheZoomOfItsDistance(_ metres: Double, _ zoom: Int) throws {
    let p = LatLon(lat: 46.6863, lon: 7.8632)
    for wrong in [14, 12, 11, 10] {
      let column = Self.column(at: metres, east: p, zoom: wrong)
      let horizon = try #require(Self.trace(p, Self.wall(4000, column: column, zoom: wrong), towards: 90...90))
      let d = Self.distance(from: p, toColumn: column, zoom: wrong)
      let angle = atan(3500 / d - Self.drop * d) * 180 / .pi
      let found = Double(horizon.lower[360])
      #expect(wrong == zoom ? abs(found - angle) < 1e-4 : abs(found) < 1e-3, "zoom \(wrong): \(found)°, \(angle)°")
    }
  }

  @Test func aPlainLiesJustBelowTheHorizonAndTakesTilesOfEachZoomWithinItsDistance() throws {
    let terrain = TestTerrain(TestTerrain.flat(500))
    let horizon = try #require(Self.trace(Self.interlaken, terrain))
    #expect(horizon.upper == nil && horizon.groundHeight == 500)
    let angle = Float(atan(-5 * Self.drop) * 180 / .pi)
    #expect(horizon.lower.allSatisfy { abs($0 - angle) < 1e-7 })
    // The boxes of T-INT in SETS.md.
    let boxes = [
      14: (8548...8550, 5782...5784), 12: (2136...2138, 1444...1446), 11: (1066...1070, 721...724),
      10: (528...540, 355...367),
    ]
    #expect(
      terrain.read.allSatisfy { key in
        boxes[key.z].map { box in box.0.contains(key.x) && box.1.contains(key.y) } ?? false
      })
    #expect(terrain.wanted.flatMap { $0 } == terrain.read)
  }

  /// The tiles repeat every whole tile of zoom 10, so a shift by such tiles changes nothing.
  @Test func the180thMeridianIsNoBorder() throws {
    let bumpy: @Sendable (TileKey) -> TileHeights = { key in
      TestTerrain.columns(key) { column in
        let metres = (Double(column) + 0.5) / Double(512 << key.z) * 1024 * 512
        return Float(500 + 400 * sin(metres / 64 * 2 * .pi))
      }
    }
    let inland = LatLon(lat: 60, lon: 0.05)
    let shifted = LatLon(lat: 60, lon: 0.05 - 180)
    let a = try #require(Self.trace(inland, TestTerrain(bumpy)))
    let terrain = TestTerrain(bumpy)
    let b = try #require(Self.trace(shifted, terrain))
    #expect(Set(terrain.read.filter { $0.z == 10 }.map(\.x)).isSuperset(of: [0, 1023]))
    #expect(zip(a.lower, b.lower).allSatisfy { abs($0 - $1) < 1e-3 })
  }

  @Test func atTheMapsEdgeTheTerrainBeyondIsUnknown() throws {
    let p = LatLon(lat: 84.9, lon: 10)
    let terrain = TestTerrain(TestTerrain.flat(500))
    let horizon = try #require(Self.trace(p, terrain))
    let bounds = horizonBounds(horizon, azimuth: 0)
    let d = (Earth.latitudeLimit - p.lat) * .pi / 180 * 6_371_000
    #expect(abs(bounds.upper - atan(8349 / d - Self.drop * d) * 180 / .pi) < 0.02)
    #expect(abs(bounds.lower) < 1e-3)
    #expect(horizonBounds(horizon, azimuth: 180).upper <= horizonBounds(horizon, azimuth: 180).lower)
    #expect(terrain.read.allSatisfy { $0.y >= 0 })
  }

  // MARK: Missing data (TERR-5)

  /// Plain at 500 m, a ridge at 4 km, and no zoom-11 tile from a column on.
  private static func gap(ridge: Float, from missing: Int) -> TestTerrain {
    let ridgeColumn = column(at: 4000, east: interlaken, zoom: 12)
    let drawn = wall(ridge, column: ridgeColumn, zoom: 12)
    return TestTerrain { $0.z == 11 && $0.x == missing ? .unavailable : drawn.heights($0) }
  }

  @Test func aGapGivesAnUpperBoundFromItsNearEnd() throws {
    // The ray towards 90° enters tile 11/1070 at its first column.
    let horizon = try #require(Self.trace(Self.interlaken, Self.gap(ridge: 700, from: 1070)))
    // The square before the tile's first column needs that column too.
    let gap = Self.distance(from: Self.interlaken, toColumn: 1070 * 512 - 1, zoom: 11)
    let bounds = horizonBounds(horizon, azimuth: 90)
    #expect(abs(bounds.upper - atan(4310 / gap - Self.drop * gap) * 180 / .pi) < 1e-4)
    let ridge = Self.distance(
      from: Self.interlaken, toColumn: Self.column(at: 4000, east: Self.interlaken, zoom: 12), zoom: 12)
    #expect(abs(bounds.lower - atan(200 / ridge - Self.drop * ridge) * 180 / .pi) < 1e-4)
    // Away from the gap the direction is complete.
    let west = horizonBounds(horizon, azimuth: 270)
    #expect(west.lower == west.upper)
  }

  @Test func terrainBeyondAGapRaisesTheLowerBound() throws {
    let far = Self.column(at: 60_000, east: Self.interlaken, zoom: 10)
    let drawn = Self.wall(4500, column: far, zoom: 10)
    let terrain = TestTerrain { $0.z == 11 && $0.x == 1070 ? .unavailable : drawn.heights($0) }
    let horizon = try #require(Self.trace(Self.interlaken, terrain, towards: 90...90))
    let d = Self.distance(from: Self.interlaken, toColumn: far, zoom: 10)
    #expect(abs(horizonBounds(horizon, azimuth: 90).lower - atan(4000 / d - Self.drop * d) * 180 / .pi) < 1e-4)
    #expect(horizonBounds(horizon, azimuth: 90).upper > 10)
  }

  @Test func aRidgeAboveWhatTheGapCouldHoldMakesTheDirectionComplete() throws {
    let horizon = try #require(Self.trace(Self.interlaken, Self.gap(ridge: 3000, from: 1070), towards: 90...90))
    let bounds = horizonBounds(horizon, azimuth: 90)
    #expect(bounds.lower == bounds.upper && bounds.lower > 30)
  }

  @Test func aTileBehindWhatEndsTheRayIsNotAskedFor() throws {
    // From 6.9 km on, no terrain up to 4810 m rises above a ridge of 3000 m at 4 km.
    let terrain = Self.gap(ridge: 3000, from: 1070)
    _ = try #require(Self.trace(Self.interlaken, terrain, towards: 90...90))
    #expect(Set(terrain.read.filter { $0.z < 12 }) == [TileKey(z: 11, x: 1069, y: 722)])
    // Behind a ridge of 4800 m the ray ends before it needs zoom 11 at all.
    let higher = Self.gap(ridge: 4800, from: 1070)
    _ = try #require(Self.trace(Self.interlaken, higher, towards: 90...90))
    #expect(Set(higher.read.map(\.z)) == [14, 12])
  }

  /// The rays towards the ridge end 600 m before the next tile, while others wait for tiles.
  @Test func aTileJustBehindTheEndOfARayIsNotAskedFor() throws {
    let border = Self.distance(from: Self.interlaken, toColumn: 1070 * 512 - 1, zoom: 11)
    let ridge = Self.distance(
      from: Self.interlaken, toColumn: Self.column(at: 4000, east: Self.interlaken, zoom: 12), zoom: 12)
    for (metres, asked) in [(border - 600, false), (border + 600, true)] {
      let highest = 4310 / metres - Self.drop * metres
      let terrain = Self.gap(ridge: Float(500 + ridge * (highest + Self.drop * ridge)), from: 1070)
      _ = try #require(Self.trace(Self.interlaken, terrain, towards: 90...270))
      #expect(terrain.read.contains(TileKey(z: 11, x: 1070, y: 722)) == asked)
    }
  }

  /// From above the height bound, a gap could hold terrain that rises towards the distance.
  @Test func fromAboveTheBoundAGapIsBoundedAtItsHighestPlace() throws {
    // A needle of one pixel over ground at −1000 m; nothing is known from 1.5 km on.
    let (column, row) = (8549 * 512 + 12, 5783 * 512 + 50)
    let terrain = TestTerrain { key in
      key.z == 14 ? TestTerrain.pixels(key) { $0 == column && $1 == row ? 5000 : -1000 } : .unavailable
    }
    let needle = TestTerrain.position(x: Double(column), y: Double(row), zoom: 14)
    let horizon = try #require(Self.trace(needle, terrain, towards: 45...45))
    let bounds = horizonBounds(horizon, azimuth: 45)
    #expect(abs(bounds.lower - atan(-6000 / 1500 - Self.drop * 1500) * 180 / .pi) < 1e-3)
    // −190 / d − drop · d is largest at d = √(190 / drop), about 52.7 km.
    #expect(abs(bounds.upper - atan(-2 * (190 * Self.drop).squareRoot()) * 180 / .pi) < 1e-4)
  }

  @Test func withoutTheGroundHeightThereIsNoHorizon() {
    #expect(Self.trace(Self.interlaken, TestTerrain { _ in .unavailable }) == nil)
    let onlyFar = TestTerrain { $0.z == 14 ? .unavailable : TestTerrain.flat(500)($0) }
    #expect(Self.trace(Self.interlaken, onlyFar) == nil)
    #expect(Self.trace(LatLon(lat: 85.1, lon: 8), TestTerrain(TestTerrain.flat(500))) == nil)
  }

  @Test func withoutAnyOtherHeightNothingIsKnown() throws {
    // Only the point's own tile is there, and the ray towards 0° leaves it.
    let own = TestTerrain { $0 == TileKey(z: 14, x: 8549, y: 5783) ? TestTerrain.flat(500)($0) : .unavailable }
    let horizon = try #require(Self.trace(Self.interlaken, own))
    #expect(horizon.upper?.allSatisfy { $0 > 60 } == true)
    #expect(horizon.lower.allSatisfy { abs($0) < 0.001 })
  }

  // MARK: Parts and the end of the work

  @Test func aPartOfTheHorizonHasTheAnglesOfTheWhole() throws {
    let terrain = TestTerrain.pinned()
    let whole = try #require(Self.trace(Self.interlaken, terrain))
    for (range, traced) in [
      (170.1...170.2, Set(680...681)), (170...170.25, [680, 681]), (90...90, [360]), (359.9...360.1, [1439, 0, 1]),
      (-0.1...0, [1439, 0]), (180...359.75, Set(720...1439)),
    ] {
      let part = try #require(Self.trace(Self.interlaken, terrain, towards: range))
      #expect(part.groundHeight == whole.groundHeight)
      let upper = try #require(part.upper)
      for n in 0..<1440 {
        let expected: (Float, Float) = traced.contains(n) ? (whole.lower[n], whole.lower[n]) : (-90, 90)
        if (part.lower[n], upper[n]) != expected { Issue.record("\(range): \(n) is \(part.lower[n])…\(upper[n])") }
      }
    }
    #expect(Self.trace(Self.interlaken, terrain, towards: 0...360) == whole)
  }

  @Test func aCancelledTraceEndsWithoutAResult() {
    let terrain = TestTerrain(TestTerrain.flat(500))
    // Cancelled at the first moment, after the ground's tile, and once zoom 11 is read.
    for reads in [0, 1, 20] {
      terrain.forget()
      let cancel = CancelFlag { terrain.read.count >= reads }
      #expect(traceHorizon(at: Self.interlaken, terrain, towards: nil, cancel: cancel) == nil)
      #expect(terrain.read.count == reads)
    }
  }

  // MARK: Between the grid's azimuths

  @Test func betweenGridAzimuthsAnglesAreInterpolated() {
    var h = Horizon(lower: [Float](repeating: 0, count: 1440), groundHeight: 0)
    (h.lower[4], h.lower[5], h.lower[1439]) = (2, 4, 8)
    #expect(horizonBounds(h, azimuth: 1) == (2, 2))
    #expect(horizonBounds(h, azimuth: 1.125) == (3, 3))
    #expect(horizonBounds(h, azimuth: 359.9375) == (2, 2))
    #expect(horizonBounds(h, azimuth: -0.0625) == (2, 2))
    #expect(horizonBounds(h, azimuth: 361) == (2, 2))
    #expect(horizonBounds(h, azimuth: 360) == (0, 0))
  }

  @Test func betweenGridAzimuthsBothNeighboursMustBeComplete() {
    var h = Horizon(lower: [Float](repeating: 10, count: 1440), groundHeight: 0)
    var upper = h.lower
    (h.lower[4], upper[4]) = (2, 6)
    (h.lower[8], upper[8], upper[9]) = (2, 6, 20)
    h.upper = upper
    #expect(horizonBounds(h, azimuth: 1) == (2, 6))
    // The complete neighbour's angle is the larger upper bound.
    #expect(horizonBounds(h, azimuth: 1.125) == (6, 10))
    #expect(horizonBounds(h, azimuth: 2.125) == (6, 20))
    #expect(horizonBounds(h, azimuth: 1.625) == (10, 10))
  }

  // MARK: Time

  /// Prints readings and asserts none of them (design D10). In a debug build they say little.
  @Test func benchmarkOfOneHorizonOnThePinnedTiles() throws {
    #if DEBUG
      let build = "debug build"
    #else
      let build = "release build"
    #endif
    let places = [("Interlaken", 46.6863, 7.8632), ("Lauterbrunnen", 46.5935, 7.9091)]
    let clock = ContinuousClock()
    let median = { (p: LatLon, terrain: TestTerrain) in
      _ = Self.trace(p, terrain)
      return (0..<3).map { _ in clock.measure { _ = Self.trace(p, terrain) } }.sorted()[1]
    }
    for (name, lat, lon) in places {
      let p = LatLon(lat: lat, lon: lon)
      let terrain = TestTerrain.pinned()
      _ = Self.trace(p, terrain)
      let tiles = terrain.read.count
      let complete = median(p, terrain)
      // BUDGET-4 holds such a horizon to 1.1 times the complete one.
      let partial = median(p, TestTerrain.pinned { $0.z <= 11 ? .unavailable : nil })
      print(
        "horizon at \(name): \(complete), with zooms 10 and 11 unavailable \(partial)",
        "(median of 3, tiles in memory, \(tiles) tiles, one thread, \(build))")
    }
    let plain = TestTerrain(TestTerrain.flat(500))
    _ = Self.trace(Self.interlaken, plain)
    print("horizon on a plain: \(clock.measure { _ = Self.trace(Self.interlaken, plain) }) (\(build))")
    let altitudes = clock.measure { for _ in 0..<1000 { _ = altitude(at: Self.interlaken, plain) } }
    print("altitude: \(altitudes / 1000) (\(build))")
  }
}
