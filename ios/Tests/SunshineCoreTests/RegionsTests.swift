import Foundation
import Testing

@testable import SunshineCore

/// REG-3 and REG-4: the tiles of a region and the numbers of its line.
struct RegionsTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)

  /// The region of the scenarios' window, 402 × 874 pt.
  private static func plan(_ centre: LatLon = interlaken, _ mapZoom: Double = 17) throws -> RegionPlan {
    try #require(regionPlan(centre: centre, mapZoom: mapZoom, widthPt: 402, heightPt: 874))
  }

  @Test func theTilesOfTheScenarios() throws {
    let plan = try Self.plan()
    let map = Set(plan.mapTiles.map(\.description))
    let elevation = Set(plan.elevationTiles.map(\.description))
    #expect(map.isSuperset(of: ["17/68398/46268", "6/33/22"]) && !map.contains("17/68398/46200"))
    #expect(elevation.isSuperset(of: ["14/8549/5783", "11/1068/722", "10/534/357"]))
    #expect(!elevation.contains("14/8549/5771"))
    #expect(map.count == plan.mapTiles.count && elevation.count == plan.elevationTiles.count)
    #expect(Set(plan.mapTiles.map(\.z)).sorted() == Array(6...17))
    #expect(Set(plan.elevationTiles.map(\.z)).sorted() == Array(10...14))
  }

  @Test func theNumbersOfTheScenarios() throws {
    let small = try Self.plan()
    #expect(small.mapTiles.count == 19)
    #expect(regionEstimate(small, latitude: 46.6863).minutes == 1)
    let large = try Self.plan(Self.interlaken, 12)
    let line = regionEstimate(large, latitude: 46.6863)
    #expect(abs(large.mapTiles.count - 1937) <= 38, "\(large.mapTiles.count)")
    #expect(abs(line.widthKm - 5.26) < 0.02 && abs(line.heightKm - 11.44) < 0.02, "\(line)")
    #expect(line.minutes == 7)
  }

  @Test(arguments: [(300, 1, 1), (301, 1, 2), (1, 600, 2), (20, 601, 3)])
  func theMinutesAreRoundedUp(_ map: Int, _ elevation: Int, _ minutes: Int) {
    let key = TileKey(z: 17, x: 0, y: 0)
    let plan = RegionPlan(
      mapTiles: Array(repeating: key, count: map), elevationTiles: Array(repeating: key, count: elevation))
    #expect(regionEstimate(plan, latitude: 46).minutes == minutes)
  }

  /// Every map tile that touches the view is there, and no other.
  @Test func theMapTilesAreThoseOfTheArea() throws {
    let plan = Set(try Self.plan(Self.interlaken, 14.3).mapTiles)
    let middle = worldPt(Self.interlaken, mapZoom: 14.3)
    var expected: Set<TileKey> = []
    for z in 6...17 {
      let tilePt = 512 * exp2(14.3) / Double(1 << z)
      for dx in stride(from: -201.0, through: 201, by: 3) {
        for dy in stride(from: -437.0, through: 437, by: 2) {
          expected.insert(TileKey(z: z, x: Int((middle.x + dx) / tilePt), y: Int((middle.y + dy) / tilePt)))
        }
      }
    }
    #expect(plan == expected)
  }

  /// The horizon from every edge of the region asks for no tile that the region lacks: on low
  /// terrain it looks as far as TERR-4 goes. Also where zoom 14, or 14 and 13, are not published.
  @Test(arguments: [12, 13, 14], [(46.6863, 7.8632), (78.2, 15.6)])
  func aCompleteRegionHoldsWhatTheHorizonReads(_ published: Int, _ at: (Double, Double)) throws {
    let (centre, mapZoom) = (LatLon(lat: at.0, lon: at.1), 13.0)
    let plan = Set(try Self.plan(centre, mapZoom).elevationTiles)
    let middle = worldPt(centre, mapZoom: mapZoom)
    // The corners, and a cell of the overlay beside the edge.
    for (dx, dy) in [(-201.0, -437.0), (201, 437), (0, 441), (-205, 0)] {
      let p = latLon(worldPtX: middle.x + dx, y: middle.y + dy, mapZoom: mapZoom)
      let terrain = TestTerrain { key in
        key.z > published
          ? .notPublished : .tile(ElevationTile(key: key, size: 512, heights: [Float](repeating: 0, count: 512 * 512)))
      }
      _ = try #require(traceHorizon(at: p, terrain, towards: nil, cancel: .never))
      _ = altitude(at: p, terrain)
      let beside = Set(terrain.read).subtracting(plan)
      #expect(beside.isEmpty, "\(beside.map(\.description).sorted().prefix(5))")
      #expect(terrain.read.contains { $0.z == 10 })
    }
  }

  @Test func anAreaAcrossThe180thMeridianHasNoPlan() throws {
    let plan = { (lon: Double) in
      regionPlan(centre: LatLon(lat: 46, lon: lon), mapZoom: 12, widthPt: 402, heightPt: 874)
    }
    #expect(plan(179.99) == nil && plan(-179.99) == nil && plan(180) == nil)
    // An area beside it has the elevation of both sides, each tile once.
    for lon in [179.9, -179.9] {
      let tiles = try #require(plan(lon)).elevationTiles
      let columns = tiles.filter { $0.z == 10 }.map(\.x)
      #expect(columns.contains(0) && columns.contains(1023) && !columns.contains(512))
      #expect(Set(tiles).count == tiles.count)
    }
  }

  @Test func theEdgeOfTheMapEndsTheTiles() throws {
    let plan = try Self.plan(LatLon(lat: 85.05, lon: 8), 12)
    #expect((plan.mapTiles + plan.elevationTiles).allSatisfy { $0.y >= 0 && $0.x >= 0 && $0.x < 1 << $0.z })
    #expect(plan.mapTiles.contains { $0.y == 0 })
  }

  @Test func theLargestAreaIsPlannedAtOnce() throws {
    // An iPad's whole window at the lowest zoom that REG-3 allows.
    let plan = try #require(regionPlan(centre: Self.interlaken, mapZoom: 11, widthPt: 1032, heightPt: 1376))
    #expect((29_000...32_000).contains(plan.mapTiles.count), "\(plan.mapTiles.count)")
  }
}
