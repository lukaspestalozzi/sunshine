import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// REG-3 to REG-7 as far as the regions' records go, on a real database shared with the tiles.
@MainActor
struct RegionsTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)

  private let fake = FakePlatform()
  private let tiles: TileStore
  private let regions: Regions

  init() throws {
    let database = try fake.storage.database("tiles.sqlite")
    tiles = TileStore(platform: fake.platform, database: database)
    regions = Regions(platform: fake.platform, database: database)
    fake.settle()
  }

  private static func key(_ x: Int, z: Int = 13) -> TileKey { TileKey(z: z, x: x, y: 2891) }

  @discardableResult
  private func add(_ map: [Int], _ elevation: [Int] = [], lat: Double = 46.6863) -> Int64? {
    var id: Int64?
    regions.add(
      centre: LatLon(lat: lat, lon: 7.8632), mapZoom: 12.5, widthPt: 402, heightPt: 874,
      plan: RegionPlan(mapTiles: map.map { Self.key($0) }, elevationTiles: elevation.map { Self.key($0) })
    ) { id = $0 }
    fake.settle()
    return id
  }

  private func all(in regions: Regions? = nil) -> [RegionRecord] {
    var records: [RegionRecord]?
    (regions ?? self.regions).all { records = $0 }
    fake.settle()
    return records!
  }

  private func missing(_ region: Int64, limit: Int = 100) -> [String] {
    var keys: [String] = []
    regions.missing(of: region, limit: limit) { keys = $0!.map { "\($0.kind.rawValue) \($0.key.x)" } }
    fake.settle()
    return keys
  }

  private func keep(_ kind: TileKind, _ x: Int, kib: Int = 1, status: Int = 200) {
    let body = Data(count: kib << 10)
    tiles.keep(kind, Self.key(x), Answer(status: status, headers: [:], body: body, receivedAt: fake.clock.now)) { _ in }
    fake.settle()
  }

  @discardableResult
  private func remove(_ region: Int64) -> Bool? {
    var isGone: Bool?
    regions.remove(region) { isGone = $0 }
    fake.settle()
    return isGone
  }

  private func numbers(_ sql: String) throws -> [Int64] {
    fake.settle()
    let database = try fake.storage.database("tiles.sqlite")
    defer { database.close() }
    return try database.query(sql) { $0[0].integer ?? -1 }
  }

  @Test func aRegionComesBackAfterARestartTheLastAddedFirst() throws {
    let first = try #require(add([1, 2], [1]))
    let second = try #require(add([3], lat: 46.5))
    regions.complete(first, on: CivilDate(year: 2025, month: 12, day: 9))
    fake.settle()
    let expected = [
      RegionRecord(
        id: second, centre: LatLon(lat: 46.5, lon: 7.8632), mapZoom: 12.5, widthPt: 402, heightPt: 874, tiles: 1),
      RegionRecord(
        id: first, centre: Self.interlaken, mapZoom: 12.5, widthPt: 402, heightPt: 874, tiles: 3,
        completedOn: CivilDate(year: 2025, month: 12, day: 9)),
    ]
    #expect(all() == expected)
    fake.storage.closeAll()
    let database = try fake.storage.database("tiles.sqlite")
    #expect(all(in: Regions(platform: fake.platform, database: database)) == expected)
    // The tables of the tiles keep their version.
    #expect(try numbers("PRAGMA user_version") == [1])
  }

  @Test func theProgressCountsStoredTilesAndThoseThatAreNotPublished() throws {
    keep(.map, 1, kib: 3)
    let region = try #require(add([1, 2, 3], [1, 2]))
    #expect(all().first?.tilesDone == 1 && all().first?.bytes == 3 << 10)
    #expect(missing(region) == ["map 2", "map 3", "elevation 1", "elevation 2"])
    #expect(missing(region, limit: 3) == ["map 2", "map 3", "elevation 1"] && missing(region, limit: 1) == ["map 2"])
    keep(.map, 2, status: 404)
    keep(.elevation, 1, kib: 5)
    // A tile of no region changes nothing.
    keep(.map, 9)
    #expect(all().first?.tilesDone == 3 && all().first?.bytes == 8 << 10)
    #expect(missing(region) == ["map 3", "elevation 2"])
  }

  @Test func theDateOfCompletionIsTheFirstOne() throws {
    let region = try #require(add([1]))
    regions.complete(region, on: CivilDate(year: 2025, month: 12, day: 9))
    regions.complete(region, on: CivilDate(year: 2026, month: 1, day: 1))
    #expect(all().first?.completedOn == CivilDate(year: 2025, month: 12, day: 9))
  }

  @Test func theTilesOfARemovedRegionAreBrowsedTilesUnlessAnotherNeedsThem() throws {
    let first = try #require(add([1, 2]))
    let second = try #require(add([2, 3]))
    for x in 1...3 { keep(.map, x) }
    #expect(try numbers("SELECT x FROM tiles WHERE claims = 0").isEmpty)
    #expect(remove(first) == true)
    #expect(all().map(\.id) == [second])
    #expect(try numbers("SELECT x FROM tiles WHERE claims = 0") == [1])
    // They count for the limit of the browsed tiles from now on (REG-7).
    tiles.setLimit(mib: 0)
    tiles.release(region: first)
    #expect(try numbers("SELECT x FROM tiles ORDER BY x") == [2, 3])
    #expect(fake.storage.checkpoints.contains(.removeRegion(first)))
  }

  @Test func aRemovalThatFailsLeavesTheRegionWhole() throws {
    let region = try #require(add([1]))
    fake.storage.onCheckpoint { if case .removeRegion = $0 { throw SQLiteError.diskFull } }
    #expect(remove(region) == false)
    #expect(all().map(\.id) == [region] && missing(region) == ["map 1"])
    #expect(try numbers("SELECT COUNT(*) FROM claims") == [1])
    fake.storage.onCheckpoint(nil)
    #expect(remove(region) == true)
  }

  /// A read that fails says nothing: neither that there is no region, nor that one misses no tile.
  @Test func aReadThatFailsIsNoAnswer() throws {
    let region = try #require(add([1, 2]))
    let database = try fake.storage.database("tiles.sqlite")
    try database.execute("ALTER TABLE tiles RENAME TO hidden")
    var (answers, isRead): ([Bool], Bool) = ([], false)
    regions.all { answers.append($0 != nil) }
    regions.missing(of: region, limit: 10) { answers.append($0 != nil) }
    fake.settle()
    #expect(answers == [false, false])
    try database.execute("ALTER TABLE hidden RENAME TO tiles")
    regions.all { isRead = $0?.map(\.id) == [region] }
    fake.settle()
    #expect(isRead && missing(region) == ["map 1", "map 2"])
  }

  /// C-R5 of the Android report: a new region never gets the id of a removed one.
  @Test func theIDOfARemovedRegionIsNeverGivenAgain() throws {
    let first = try #require(add([1]))
    #expect(remove(first) == true)
    let second = try #require(add([1]))
    #expect(second > first && all().map(\.id) == [second])
    #expect(remove(second) == true)
    fake.storage.closeAll()
    let next = Regions(platform: fake.platform, database: try fake.storage.database("tiles.sqlite"))
    var third: Int64?
    next.add(centre: Self.interlaken, mapZoom: 12, widthPt: 1, heightPt: 1, plan: RegionPlan()) { third = $0 }
    fake.settle()
    #expect(try #require(third) > second)
  }

  /// C-R13: what was read before the removal and is heard after it does not bring the region back.
  @Test func aRecordReadBeforeTheRemovalDoesNotBringTheRegionBack() throws {
    let region = try #require(add([1, 2]))
    let other = try #require(add([3]))
    var (records, keys): ([RegionRecord]?, [TileKey]?)
    regions.all { records = $0 }
    regions.missing(of: region, limit: 10) { keys = $0!.map(\.key) }
    // Both are read; their results have not arrived when the user deletes the region.
    let inline = try #require(fake.tasks)
    while inline.busyLabels.contains(where: { !$0.hasSuffix(": then") }) { _ = inline.runNext() }
    #expect(records == nil && keys == nil)
    var isGone: Bool?
    regions.remove(region) { isGone = $0 }
    fake.settle()
    #expect(records?.map(\.id) == [other] && keys == [] && isGone == true)
    // A late note on it changes nothing either.
    regions.complete(region, on: CivilDate(year: 2025, month: 12, day: 21))
    #expect(all().map(\.id) == [other] && all().first?.completedOn == nil)
  }

  /// C-R13: a tile that comes after the removal is no region's, so it is trimmed like the others.
  @Test func nothingClaimsATileForARemovedRegion() throws {
    let region = try #require(add([1, 2]))
    #expect(remove(region) == true)
    keep(.map, 1)
    tiles.claim(region: region, .map, [Self.key(1), Self.key(2)])
    #expect(try numbers("SELECT COUNT(*) FROM claims") == [0])
    #expect(try numbers("SELECT x FROM tiles WHERE claims = 0") == [1])
    // A region that is there may get claims.
    let next = try #require(add([]))
    tiles.claim(region: next, .map, [Self.key(1)])
    #expect(try numbers("SELECT claims FROM tiles") == [1])
  }

  @Test func aRegionThatCannotBeStoredLeavesNothing() throws {
    let plan = RegionPlan(mapTiles: [Self.key(1), Self.key(1)])
    var answers: [Int64?] = []
    regions.add(centre: Self.interlaken, mapZoom: 12, widthPt: 1, heightPt: 1, plan: plan) { answers.append($0) }
    fake.settle()
    #expect(answers == [nil] && all().isEmpty)
    #expect(try numbers("SELECT COUNT(*) FROM claims") == [0])
  }

  @Test func withoutADatabaseThereIsNoRegion() {
    let regions = Regions(platform: fake.platform, database: nil)
    var answers: [Int64?] = []
    regions.add(centre: Self.interlaken, mapZoom: 12, widthPt: 1, heightPt: 1, plan: RegionPlan()) {
      answers.append($0)
    }
    fake.settle()
    #expect(answers == [nil] && all(in: regions).isEmpty)
  }

  /// The largest region that an iPad can add, all its tiles in one transaction.
  @Test func theLargestRegionIsAddedAndCounted() throws {
    let plan = try #require(regionPlan(centre: Self.interlaken, mapZoom: 11, widthPt: 1032, heightPt: 1376))
    let count = plan.mapTiles.count + plan.elevationTiles.count
    var id: Int64?
    let stopwatch = fake.clock.stopwatch()
    regions.add(centre: Self.interlaken, mapZoom: 11, widthPt: 1032, heightPt: 1376, plan: plan) { id = $0 }
    fake.settle()
    let added = stopwatch()
    #expect(all().first?.tiles == count)
    // The app's order is the plan's: the map's tiles, then the elevation's.
    var order: [TileKey] = []
    regions.missing(of: try #require(id), limit: count) { order = $0!.map(\.key) }
    fake.settle()
    #expect(order == plan.mapTiles + plan.elevationTiles)

    let database = try fake.storage.database("tiles.sqlite")
    try database.run(
      """
      INSERT INTO tiles (kind, z, x, y, not_published, bytes, fresh_until, used, claims)
        SELECT kind, z, x, y, 0, 1000, 0, 0, 1 FROM claims
      """)
    let stored = stopwatch()
    #expect(all().first?.tilesDone == count && all().first?.bytes == Int64(count) * 1000)
    let counted = (stopwatch() - stored) / 2
    #expect(missing(try #require(id)).isEmpty)
    print("timing: \(count) tiles added in \(Int(added)) ms, counted in \(Int(counted)) ms")
  }
}
