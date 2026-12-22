import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// REG-1, REG-7, KEEP-2, KEEP-4 and NETW-5 as far as the storage goes, on a real database.
@MainActor
struct TileStoreTests {
  private let fake = FakePlatform()
  private let store: TileStore

  init() throws {
    store = TileStore(platform: fake.platform, database: try fake.storage.database("tiles.sqlite"))
  }

  private static func key(_ x: Int) -> TileKey { TileKey(z: 13, x: x, y: 2891) }

  private func answer(
    _ body: String = "tile", _ headers: [String: String] = [:], status: Int = 200, daysAgo: Int64 = 0
  ) -> Answer {
    Answer(
      status: status, headers: headers, body: Data(body.utf8), receivedAt: fake.clock.now - daysAgo * 86_400_000)
  }

  @discardableResult
  private func keep(_ kind: TileKind, _ x: Int, _ answer: Answer, in store: TileStore? = nil) -> Bool? {
    var isKept: Bool?
    (store ?? self.store).keep(kind, Self.key(x), answer) { isKept = $0 }
    fake.settle()
    return isKept
  }

  /// A tile of so many KiB.
  private func keep(_ kind: TileKind, _ x: Int, kib: Int, daysAgo: Int64 = 0) {
    keep(kind, x, answer(String(repeating: "x", count: kib << 10), daysAgo: daysAgo))
  }

  private func read(_ kind: TileKind, _ x: Int, in store: TileStore? = nil) -> KeptTile? {
    var kept: KeptTile?
    (store ?? self.store).read(kind, Self.key(x)) { kept = $0 }
    fake.settle()
    return kept
  }

  /// The columns of the tiles that are stored; it does not mark them as used.
  private func stored(_ kind: TileKind) throws -> [Int64] {
    fake.settle()
    let database = try fake.storage.database("tiles.sqlite")
    defer { database.close() }
    return try database.query("SELECT x FROM tiles WHERE kind = ? ORDER BY x", [.text(kind.rawValue)]) {
      $0[0].integer ?? -1
    }
  }

  private func sizes() -> [TileKind: Int64] {
    var sizes: [TileKind: Int64] = [:]
    store.sizes { sizes = $0 }
    fake.settle()
    return sizes
  }

  @Test func aTileComesBackWholeAlsoAfterARestart() throws {
    let headers = ["etag": "\"v1\"", "Last-Modified": "Sat, 13 Dec 2025 10:00:00 GMT", "Cache-Control": "max-age=60"]
    #expect(read(.map, 1) == nil)
    #expect(keep(.map, 1, answer("one", headers)) == true)
    #expect(keep(.elevation, 1, answer(status: 404)) == true)
    let expected = KeptTile(
      body: Data("one".utf8), notPublished: false, freshUntil: fake.clock.now + 60_000, etag: "\"v1\"",
      lastModified: "Sat, 13 Dec 2025 10:00:00 GMT")
    #expect(read(.map, 1) == expected)
    fake.storage.closeAll()
    let next = TileStore(platform: fake.platform, database: try fake.storage.database("tiles.sqlite"))
    #expect(read(.map, 1, in: next) == expected)
    #expect(
      read(.elevation, 1, in: next)
        == KeptTile(body: nil, notPublished: true, freshUntil: fake.clock.now + 7 * 86_400_000))
    #expect(fake.hook.tileReads.map(\.kind) == [.map, .map, .elevation])
  }

  @Test func onlyATileOrA404IsKept() {
    #expect(keep(.map, 1, answer(status: 304)) == false)
    #expect(read(.map, 1) == nil)
  }

  /// C-R6 of the Android report: a body never stands with the validators of another answer.
  @Test func aNewAnswerReplacesTheBodyItsValidatorsAndItsFreshnessTogether() {
    keep(.map, 1, answer("one", ["ETag": "v1", "Last-Modified": "then"]))
    // Asked for before the second answer is kept: it sees the first one, all of it.
    var between: KeptTile?
    store.read(.map, Self.key(1)) { between = $0 }
    keep(.map, 1, answer("two", ["Cache-Control": "max-age=5"]))
    #expect(between?.body == Data("one".utf8) && between?.etag == "v1")
    #expect(
      read(.map, 1) == KeptTile(body: Data("two".utf8), notPublished: false, freshUntil: fake.clock.now + 5000))
    keep(.map, 1, answer(status: 404))
    let missing = read(.map, 1)
    #expect(missing?.notPublished == true && missing?.body == nil)
    keep(.map, 1, answer("three"))
    #expect(read(.map, 1)?.body == Data("three".utf8))
    #expect(sizes() == [.map: 5, .elevation: 0])
  }

  @Test func aTileThatCannotBeWrittenLeavesTheOneBeforeWhole() {
    fake.storage.onCheckpoint { _ in throw SQLiteError.diskFull }
    #expect(keep(.map, 1, answer("one", ["ETag": "v1"])) == false)
    #expect(read(.map, 1) == nil)
    fake.storage.onCheckpoint(nil)
    keep(.map, 1, answer("one", ["ETag": "v1"]))
    fake.storage.onCheckpoint { _ in throw SQLiteError.diskFull }
    #expect(keep(.map, 1, answer("other", ["ETag": "v2"])) == false)
    let kept = read(.map, 1)
    #expect(kept?.body == Data("one".utf8) && kept?.etag == "v1")
    #expect(sizes()[.map] == 3)
    #expect(fake.storage.checkpoints == Array(repeating: .keepTile(.map, Self.key(1)), count: 3))
  }

  // MARK: A 304 (NETW-5)

  @Test func a304MakesTheTileFreshAgain() {
    keep(.map, 1, answer("one", ["ETag": "v1"], daysAgo: 8))
    keep(.map, 2, answer("two", ["Last-Modified": "then"], daysAgo: 8))
    let fresh = answer("", ["Cache-Control": "max-age=60"], status: 304)
    store.refresh(.map, Self.key(1), sentEtag: "v1", sentLastModified: nil, fresh)
    store.refresh(.map, Self.key(2), sentEtag: nil, sentLastModified: "then", fresh)
    for (x, body) in [(1, "one"), (2, "two")] {
      let kept = read(.map, x)
      #expect(kept?.freshUntil == fake.clock.now + 60_000)
      #expect(kept?.body == Data(body.utf8))
    }
  }

  /// C-R15: a newer answer was kept while the older one was being asked about.
  @Test func a304ForAnOlderAnswerSaysNothingAboutTheNewerOne() {
    keep(.map, 1, answer("two", ["ETag": "v2", "Last-Modified": "then"], daysAgo: 8))
    let before = read(.map, 1)
    let fresh = answer(status: 304)
    store.refresh(.map, Self.key(1), sentEtag: "v1", sentLastModified: nil, fresh)
    store.refresh(.map, Self.key(1), sentEtag: nil, sentLastModified: "then", fresh)
    store.refresh(.map, Self.key(1), sentEtag: nil, sentLastModified: nil, fresh)
    #expect(before != nil && read(.map, 1) == before)
  }

  // MARK: Browsed tiles (REG-7)

  @Test func overTheLimitTheTilesUsedLongestAgoGo() throws {
    store.setLimit(mib: 1)
    for x in 1...3 { keep(.map, x, kib: 300, daysAgo: Int64(4 - x)) }
    keep(.elevation, 9, kib: 1000, daysAgo: 9)
    #expect(read(.map, 1) != nil)
    keep(.map, 4, kib: 300)
    #expect(try stored(.map) == [1, 3, 4])
    // Each kind has the limit for itself.
    #expect(try stored(.elevation) == [9])
    #expect(sizes() == [.map: 900 << 10, .elevation: 1000 << 10])
  }

  @Test func aLowerLimitRemovesAtOnce() throws {
    for x in 1...4 { keep(.map, x, kib: 400, daysAgo: Int64(5 - x)) }
    store.setLimit(mib: 1)
    #expect(try stored(.map) == [3, 4])
    #expect(fake.storage.checkpoints.last == .removeTiles)
  }

  @Test func theUseOfATileOutlivesTheApp() throws {
    for x in 1...2 { keep(.map, x, kib: 600, daysAgo: Int64(3 - x)) }
    #expect(read(.map, 1) != nil)
    store.shutDown()
    fake.settle()
    #expect(fake.clock.waiting.isEmpty)
    let next = TileStore(platform: fake.platform, database: try fake.storage.database("tiles.sqlite"))
    next.setLimit(mib: 1)
    #expect(try stored(.map) == [1])
  }

  @Test func theTilesOfARegionStayUntilNoRegionClaimsThem() throws {
    store.setLimit(mib: 1)
    // Claimed before it is stored, and after.
    store.claim(region: 1, .map, [Self.key(1), Self.key(2)])
    keep(.map, 1, kib: 700, daysAgo: 9)
    keep(.map, 2, kib: 700, daysAgo: 8)
    keep(.map, 3, kib: 700, daysAgo: 7)
    store.claim(region: 2, .map, [Self.key(2), Self.key(3)])
    keep(.map, 4, kib: 700)
    #expect(try stored(.map) == [1, 2, 3, 4])
    #expect(sizes()[.map] == 2800 << 10)
    store.release(region: 1)
    // The first is a browsed tile now, and used longest ago.
    #expect(try stored(.map) == [2, 3, 4])
    store.release(region: 2)
    #expect(try stored(.map) == [4])
  }

  /// C-R13: a download ends after its region was removed.
  @Test func aTileThatArrivesAfterItsRegionIsGoneIsABrowsedTile() throws {
    store.claim(region: 1, .map, [Self.key(1)])
    store.release(region: 1)
    keep(.map, 1, answer())
    #expect(try stored(.map) == [1])
    var isCleared: Bool?
    store.clearBrowsed { isCleared = $0 }
    #expect(try stored(.map) == [])
    #expect(isCleared == true)
  }

  @Test func clearingRemovesEveryBrowsedTileOrNone() throws {
    store.claim(region: 1, .map, [Self.key(2)])
    for x in 1...3 { keep(.map, x, answer()) }
    keep(.elevation, 1, answer(status: 404))
    fake.storage.onCheckpoint { if $0 == .removeTiles { throw SQLiteError.diskFull } }
    var isCleared: Bool?
    store.clearBrowsed { isCleared = $0 }
    #expect(try stored(.map) == [1, 2, 3])
    #expect(isCleared == false)
    fake.storage.onCheckpoint(nil)
    store.clearBrowsed { isCleared = $0 }
    #expect(try stored(.map) == [2])
    #expect(try stored(.elevation) == [])
    #expect(isCleared == true)
    #expect(sizes() == [.map: 4, .elevation: 0])
  }

  @Test func theDeviceGetsTheSpaceOfALargeRemovalBack() throws {
    for x in 0..<40 { keep(.map, x, kib: 1024) }
    store.clearBrowsed { _ in }
    fake.settle()
    let database = try fake.storage.database("tiles.sqlite")
    let pages = try database.query("PRAGMA page_count") { $0[0].integer ?? 0 }[0]
    #expect(pages * 4096 < 20 << 20)
  }

  @Test func withoutADatabaseNothingIsKeptAndNothingFails() {
    let store = TileStore(platform: fake.platform, database: nil)
    #expect(keep(.map, 1, answer(), in: store) == false)
    #expect(read(.map, 1, in: store) == nil)
    var isCleared: Bool?
    store.clearBrowsed { isCleared = $0 }
    fake.settle()
    #expect(isCleared == true)
  }
}
