import Foundation
import Synchronization
import Testing

@testable import SunshineCore

/// OVL-3, OVL-4 and SKY-4. Every cell is held against the state of its sample point by the horizon of
/// that point (LIGHT-1), on the pinned tiles and on drawn ones, where data is missing too.
struct OverlayTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private static let lauterbrunnen = LatLon(lat: 46.5935, lon: 7.9091)

  private static func grid(
    _ centre: LatLon, zoom: Double = 12, _ width: Double = 100, _ height: Double = 100, cell: Double = 4
  ) -> OverlayGrid {
    OverlayGrid(centre: centre, mapZoom: zoom, widthPt: width, heightPt: height, cellPt: cell)
  }

  private static func compute(
    _ grid: OverlayGrid, _ sun: SunPosition, _ terrain: any TerrainReader, reuse: OverlayCells? = nil
  ) throws -> OverlayCells {
    let cells = try #require(computeOverlay(grid, sun: sun, terrain, reuse: reuse, cancel: .never))
    #expect(cells.grid == grid && cells.states.count == grid.columns * grid.rows)
    return cells
  }

  /// The states of the cells' sample points by their horizons.
  private static func points(_ grid: OverlayGrid, _ sun: SunPosition, _ terrain: any TerrainReader) -> [UInt8] {
    (0..<grid.columns * grid.rows).map { n in
      let p = grid.samplePoint(column: n % grid.columns, row: n / grid.columns)
      let horizon = traceHorizon(at: p, terrain, towards: sun.azimuth...sun.azimuth, cancel: .never)
      return sunState(sun: sun, horizon: horizon).rawValue
    }
  }

  private static func count(_ states: [UInt8], _ state: SunState) -> Int { states.count { $0 == state.rawValue } }

  // MARK: The lattice (OVL-3)

  @Test(arguments: [(12.0, 2.0), (11.37, 4), (17, 1), (13.5, 3)])
  func theCellsCoverTheView(_ zoom: Double, _ cell: Double) {
    let grid = Self.grid(Self.interlaken, zoom: zoom, 401, 853, cell: cell)
    let middle = worldPt(Self.interlaken, mapZoom: zoom)
    let (first, last) = (grid.cornerPt(column: 0, row: 0), grid.cornerPt(column: grid.columns, row: grid.rows))
    #expect(first.x <= middle.x - 200.5 && first.x > middle.x - 200.5 - cell)
    #expect(first.y <= middle.y - 426.5 && first.y > middle.y - 426.5 - cell)
    #expect(last.x >= middle.x + 200.5 && last.x < middle.x + 200.5 + cell)
    #expect(last.y >= middle.y + 426.5 && last.y < middle.y + 426.5 + cell)
    let sample = worldPt(grid.samplePoint(column: 3, row: 5), mapZoom: zoom)
    #expect(abs(sample.x - first.x - 3.5 * cell) < 1e-6 && abs(sample.y - first.y - 5.5 * cell) < 1e-6)
  }

  @Test func twoViewsShareTheirCells() {
    let a = Self.grid(Self.interlaken, zoom: 12.3)
    let b = Self.grid(LatLon(lat: 46.6863, lon: 7.87), zoom: 12.3)
    let columns = b.firstColumn - a.firstColumn
    #expect(columns > 0 && columns < a.columns)
    #expect(a.samplePoint(column: columns + 2, row: 7) == b.samplePoint(column: 2, row: 7))
  }

  // MARK: The cells against the points (OVL-4)

  /// Steep and low suns from all sides; at 1° the lines are 150 km long.
  @Test(arguments: [(224.3, 8.5), (180, 19.9), (135.1, 12), (90, 35), (301.7, 5), (62.4, 2.5), (238, 0.9)])
  func theCellsAgreeWithThePointsOnThePinnedTiles(_ azimuth: Double, _ elevation: Double) throws {
    let sun = SunPosition(azimuth: azimuth, geometricElevation: elevation)
    let terrain = TestTerrain.pinned()
    for (centre, zoom) in [(Self.lauterbrunnen, 12.0), (Self.interlaken, 11.2)] {
      let grid = Self.grid(centre, zoom: zoom)
      let cells = try Self.compute(grid, sun, terrain)
      let points = Self.points(grid, sun, terrain)
      let agreeing = zip(cells.states, points).count { $0 == $1 }
      #expect(Double(agreeing) >= 0.995 * Double(points.count), "\(agreeing) of \(points.count)")
      #expect(Self.count(points, .unknown) == 0)
    }
  }

  /// Zoom 14 is not published in the east, and of that zoom 13 neither in one row (TERR-2).
  @Test func theCellsAgreeWithThePointsOverStandIns() throws {
    let terrain = TestTerrain.pinned { key in
      key.z == 14 && key.x >= 8549 || key.z == 13 && key.y == 2891 ? .notPublished : nil
    }
    let grid = Self.grid(Self.interlaken)
    for sun in [
      SunPosition(azimuth: 220, geometricElevation: 9), SunPosition(azimuth: 100, geometricElevation: 6),
    ] {
      let cells = try Self.compute(grid, sun, terrain)
      let points = Self.points(grid, sun, terrain)
      #expect(zip(cells.states, points).count { $0 != $1 } <= 3)
      #expect(Self.count(points, .unknown) == 0)
    }
    #expect(Set(terrain.read).contains { $0.z == 13 })
  }

  /// Sun, shade and unknown lie where TERR-5's bounds put them; the ground may be missing as well.
  @Test(arguments: [14, 12, 11])
  func theCellsAgreeWithThePointsWhereTilesAreUnavailable(_ zoom: Int) throws {
    // The tile south-west of Interlaken in each zoom.
    let missing = [14: (8548, 5783), 12: (2137, 1446), 11: (1068, 723)]
    let terrain = TestTerrain.pinned { key in
      key.z == zoom && missing[zoom].map { key.x == $0.0 && key.y == $0.1 } == true ? .unavailable : nil
    }
    let grid = Self.grid(Self.interlaken, 200, 200, cell: 8)
    let sun = SunPosition(azimuth: 205, geometricElevation: 12)
    let cells = try Self.compute(grid, sun, terrain)
    let points = Self.points(grid, sun, terrain)
    let wrong = points.indices.filter { cells.states[$0] != points[$0] }
    #expect(wrong.count <= 3, "\(wrong.map { "\($0): \(cells.states[$0]), not \(points[$0])" })")
    #expect(Self.count(points, .unknown) > 20 && Self.count(points, .unknown) < points.count)
  }

  /// A ridge of one pixel casts its full shadow, wherever it lies in its tile.
  @Test(arguments: [100, 511, 512, 1023])
  func aNarrowRidgeCastsItsShadow(_ column: Int) throws {
    let wall = 8549 * 512 + column
    let terrain = TestTerrain { key in
      TestTerrain.columns(key) { key.z == 14 && $0 == wall ? 700 : 500 }
    }
    let ridge = TestTerrain.position(x: Double(wall), y: 5783 * 512 + 100, zoom: 14)
    let grid = Self.grid(ridge, zoom: 14, cell: 2)
    let sun = SunPosition(azimuth: 90, geometricElevation: 30)
    let cells = try Self.compute(grid, sun, terrain)
    let metres = groundMetresPerPt(latitude: ridge.lat, mapZoom: 14)
    let length = 200 / tan(upperEdge(geometric: 30) * .pi / 180)
    let middle = worldPt(ridge, mapZoom: 14).x
    for n in cells.states.indices {
      let west = (middle - grid.cornerPt(column: n % grid.columns, row: 0).x - 1) * metres
      // Beside the ridge the ground itself rises.
      if abs(west) < 7 || abs(west - length) < 1 { continue }
      let expected: SunState = west > 0 && west < length ? .shade : .sun
      #expect(cells.states[n] == expected.rawValue, "\(west) m west of the ridge")
    }
  }

  // MARK: The map's borders

  /// The tiles repeat every whole tile of zoom 10, so a shift by such tiles changes nothing.
  @Test func the180thMeridianIsNoBorder() throws {
    let bumpy: @Sendable (TileKey) -> TileHeights = { key in
      TestTerrain.columns(key) { column in
        // In tiles of zoom 14: two hills of 400 m in each.
        let place = (Double(column) + 0.5) / Double(512 << key.z) * 16384
        return Float(700 + 200 * sin(place * 4 * .pi))
      }
    }
    let sun = SunPosition(azimuth: 250, geometricElevation: 15)
    let a = Self.grid(LatLon(lat: 60, lon: 0))
    let b = Self.grid(LatLon(lat: 60, lon: -180))
    let terrain = TestTerrain(bumpy)
    let shifted = try Self.compute(b, sun, terrain)
    #expect(shifted.states == (try Self.compute(a, sun, TestTerrain(bumpy))).states)
    #expect(Self.count(shifted.states, .sun) > 50 && Self.count(shifted.states, .shade) > 50)
    #expect(Set(terrain.read.filter { $0.z == 14 }.map(\.x)).isSuperset(of: [0, 16383]))
    #expect((0..<b.columns).allSatisfy { abs(b.samplePoint(column: $0, row: 0).lon) <= 180 })
  }

  @Test func beyondTheMapsEdgeCellsAreUnknown() throws {
    let grid = Self.grid(LatLon(lat: Earth.latitudeLimit, lon: 10))
    let terrain = TestTerrain(TestTerrain.flat(500))
    let south = try Self.compute(grid, SunPosition(azimuth: 180, geometricElevation: 20), terrain)
    for n in south.states.indices {
      let isOnMap = abs(grid.samplePoint(column: 0, row: n / grid.columns).lat) <= Earth.latitudeLimit
      #expect(south.states[n] == (isOnMap ? SunState.sun : .unknown).rawValue)
    }
    // Towards the edge a line leaves the map before it is above all terrain.
    let north = try Self.compute(grid, SunPosition(azimuth: 0, geometricElevation: 20), terrain)
    #expect(Self.count(north.states, .unknown) == north.states.count)
    #expect(terrain.read.allSatisfy { $0.y >= 0 })
  }

  // MARK: Tiles

  @Test func atNightEveryCellIsShadeAndNoTileIsAskedFor() throws {
    let terrain = TestTerrain { _ in .unavailable }
    let sun = SunPosition(azimuth: 180, geometricElevation: -0.266)
    let cells = try Self.compute(Self.grid(Self.interlaken), sun, terrain)
    #expect(Self.count(cells.states, .shade) == cells.states.count)
    #expect(terrain.read.isEmpty && terrain.wanted.isEmpty)
    #expect(overlayTiles(cells.grid, sun: sun).isEmpty)
  }

  /// BUDGET-5: at most 70 tiles for a new screen of the reference setup.
  @Test(arguments: [(46.6863, 7.8632), (46.5935, 7.9091)])
  func anOverlayAsksForEachTileOnceAndForFewTiles(_ lat: Double, _ lon: Double) throws {
    let centre = LatLon(lat: lat, lon: lon)
    let grid = Self.grid(centre, 400, 850, cell: 8)
    let date = day(of: CivilDate(year: 2025, month: 12, day: 21), in: FixedZone())
    for hour in [9, 11, 14] {
      let terrain = TestTerrain.pinned()
      let sun = sunPosition(at: date.start + Int64(hour) * 3_600_000, centre)
      let cells = try Self.compute(grid, sun, terrain)
      #expect(Self.count(cells.states, .unknown) == 0)
      let read = Set(terrain.read)
      #expect(read.count == terrain.read.count)
      #expect(terrain.wanted.flatMap { $0 } == terrain.read)
      #expect((1...70).contains(read.count), "\(read.count) tiles at \(hour):00 UTC")
      #expect(read.isSubset(of: overlayTiles(grid, sun: sun)))
    }
  }

  @Test(arguments: [(0.0, 3.0), (47, 0.5), (200, 10), (290, 60)])
  func theTilesOfAnOverlayAreThoseThatItsLinesCanReach(_ azimuth: Double, _ elevation: Double) throws {
    let terrain = TestTerrain(TestTerrain.flat(0))
    let grid = Self.grid(Self.interlaken, 200, 300, cell: 10)
    let sun = SunPosition(azimuth: azimuth, geometricElevation: elevation)
    _ = try Self.compute(grid, sun, terrain)
    let tiles = overlayTiles(grid, sun: sun)
    #expect(Set(tiles).count == tiles.count)
    #expect(Set(terrain.read).isSubset(of: tiles))
    // Over ground at 0 m the lines go almost as far as the tiles.
    #expect(tiles.count <= 2 * Set(terrain.read).count + 4)
  }

  // MARK: Parts, reuse and the end of the work

  @Test func thePartsOfAGridGiveItsCells() throws {
    let terrain = TestTerrain.pinned()
    let grid = Self.grid(Self.lauterbrunnen)
    let sun = SunPosition(azimuth: 224.3, geometricElevation: 8.5)
    let whole = try Self.compute(grid, sun, terrain)
    for count in [1, 3, 1000] {
      let parts = grid.parts(count)
      #expect(parts.count == min(count, grid.rows))
      let cells = try parts.map { try Self.compute($0, sun, terrain) }
      #expect(OverlayCells(grid, parts: cells).states == whole.states)
    }
  }

  @Test(arguments: [(0.012, 0.0), (-0.01, 0.007), (0, -0.01), (0.5, 0.5)])
  func aPanTakesTheCellsThatItHas(_ east: Double, _ north: Double) throws {
    let terrain = TestTerrain.pinned()
    let sun = SunPosition(azimuth: 224.3, geometricElevation: 8.5)
    let earlier = try Self.compute(Self.grid(Self.lauterbrunnen), sun, terrain)
    let grid = Self.grid(LatLon(lat: 46.5935 + north, lon: 7.9091 + east))
    // Where the earlier overlay says something else, that is what the cell gets; its unknown cells are
    // computed.
    var states = earlier.states.map { $0 == 0 ? SunState.shade.rawValue : SunState.sun.rawValue }
    for n in stride(from: 0, to: states.count, by: 3) { states[n] = SunState.unknown.rawValue }
    let flat = TestTerrain(TestTerrain.flat(500))
    let cells = try Self.compute(grid, sun, flat, reuse: OverlayCells(grid: earlier.grid, states: states))
    var shared = 0
    for n in cells.states.indices {
      let column = n % grid.columns + grid.firstColumn - earlier.grid.firstColumn
      let row = n / grid.columns + grid.firstRow - earlier.grid.firstRow
      let isShared = (0..<earlier.grid.columns).contains(column) && (0..<earlier.grid.rows).contains(row)
      let old = isShared ? states[row * earlier.grid.columns + column] : SunState.unknown.rawValue
      if isShared { shared += 1 }
      #expect(cells.states[n] == (old == SunState.unknown.rawValue ? SunState.sun.rawValue : old))
    }
    #expect((shared > 0) == (east < 0.1))
  }

  @Test func cellsOfAnotherZoomOrSizeAreNotReused() throws {
    let terrain = TestTerrain(TestTerrain.flat(500))
    let sun = SunPosition(azimuth: 180, geometricElevation: 20)
    let grid = Self.grid(Self.interlaken)
    for other in [Self.grid(Self.interlaken, zoom: 12.5), Self.grid(Self.interlaken, cell: 2)] {
      let shade = [UInt8](repeating: SunState.shade.rawValue, count: other.columns * other.rows)
      let cells = try Self.compute(grid, sun, terrain, reuse: OverlayCells(grid: other, states: shade))
      #expect(Self.count(cells.states, .sun) == cells.states.count)
    }
  }

  @Test func anOverlayThatIsWhollyKnownReadsNoTile() throws {
    let sun = SunPosition(azimuth: 180, geometricElevation: 20)
    let grid = Self.grid(Self.interlaken)
    let cells = try Self.compute(grid, sun, TestTerrain(TestTerrain.flat(500)))
    let terrain = TestTerrain { _ in .unavailable }
    #expect(try Self.compute(grid, sun, terrain, reuse: cells).states == cells.states)
    #expect(terrain.read.isEmpty && terrain.wanted.isEmpty)
  }

  @Test func aCancelledOverlayEndsWithoutAResult() {
    let sun = SunPosition(azimuth: 180, geometricElevation: 20)
    let grid = Self.grid(Self.interlaken)
    // At the first moment, between two tiles, and among the cells: 625 of them are looked at ten times.
    for reads in [0, 1, 3] {
      let terrain = TestTerrain(TestTerrain.flat(500))
      let cancel = CancelFlag { terrain.read.count >= reads }
      #expect(computeOverlay(grid, sun: sun, terrain, reuse: nil, cancel: cancel) == nil)
      #expect(terrain.read.count == reads)
    }
    let asked = Mutex(0)
    let later = CancelFlag {
      asked.withLock {
        $0 += 1
        return $0 > 5
      }
    }
    #expect(computeOverlay(grid, sun: sun, TestTerrain(TestTerrain.flat(500)), reuse: nil, cancel: later) == nil)
    #expect(asked.withLock { $0 } == 6)
  }

  // MARK: Time

  static var build: String {
    #if DEBUG
      "debug build"
    #else
      "release build"
    #endif
  }

  /// Prints readings and asserts none of them (design D10): one overlay and, in a release build, the
  /// day's, at the reference view of BUDGET-1 with the tiles in memory, on one thread.
  @Test func benchmarkOfTheOverlayAtTheReferenceView() throws {
    let clock = ContinuousClock()
    let measure = { (grid: OverlayGrid, t: Instant, terrain: TestTerrain) throws -> Duration in
      let sun = sunPosition(at: t, Self.lauterbrunnen)
      _ = try Self.compute(grid, sun, terrain)
      return try (0..<3).map { _ in try clock.measure { _ = try Self.compute(grid, sun, terrain) } }.sorted()[1]
    }
    let terrain = TestTerrain.pinned()
    let winter = day(of: CivilDate(year: 2025, month: 12, day: 21), in: FixedZone(offset: 3600))
    #if DEBUG
      let grid = Self.grid(Self.lauterbrunnen, 400, 850, cell: 8)
      print("overlay of 8 pt cells: \(try measure(grid, winter.start + 15 * 3_600_000, terrain)) (\(Self.build))")
    #else
      let summer = day(of: CivilDate(year: 2025, month: 6, day: 21), in: FixedZone(offset: 7200))
      for (name, cell) in [("Fast", 4.0), ("Normal", 2), ("Detailed", 1)] {
        for zoom in [12.0, 11] {
          let grid = Self.grid(Self.lauterbrunnen, zoom: zoom, 400, 850, cell: cell)
          let times = try [9.5, 12, 15].map { hour in
            try "\(measure(grid, winter.start + Int64(hour * 3_600_000), terrain))"
          }
          print("overlay \(name), zoom \(zoom), 21 December 9:30, 12:00, 15:00: \(times.joined(separator: ", "))")
        }
      }
      let grid = Self.grid(Self.lauterbrunnen, 400, 850, cell: 2)
      print("overlay at night: \(try measure(grid, winter.start + 2 * 3_600_000, terrain))")
      for (name, day) in [("21 December", winter), ("21 June", summer)] {
        let suns = steps(of: day, stepMinutes: 5).map { sunPosition(at: $0, Self.lauterbrunnen) }
        for sun in suns { _ = try Self.compute(grid, sun, terrain) }
        var slowest = Duration.zero
        let whole = try clock.measure {
          for sun in suns { slowest = max(slowest, try clock.measure { _ = try Self.compute(grid, sun, terrain) }) }
        }
        let days = suns.count { upperEdge(geometric: $0.geometricElevation) > 0 }
        print("overlay day \(name): \(whole), \(suns.count) steps, \(days) by day, the slowest \(slowest)")
      }
    #endif
  }
}
