import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// VIEW-6, NETW-3, NETW-5, NETW-6 and NETW-8: what the map shows of a tile, and when it asks for it.
@MainActor
struct MapTilesTests {
  private let fake = FakePlatform()
  private let tiles: TileStore
  private let connectivity: Connectivity
  private let map: MapTiles

  init() throws {
    tiles = TileStore(platform: fake.platform, database: try fake.storage.database("tiles.sqlite"))
    connectivity = Connectivity(platform: fake.platform)
    map = MapTiles(
      platform: fake.platform, tiles: tiles, scheduler: Scheduler(platform: fake.platform),
      connectivity: connectivity, memoryLimit: 1000)
  }

  nonisolated private static func key(_ x: Int) -> TileKey { TileKey(z: 13, x: x, y: 2891) }

  /// The frames of a PNG; `text` makes one file differ from another.
  nonisolated private static func png(_ text: String = "", side: UInt8? = nil, end: Bool = true) -> Data {
    func chunk(_ type: String, _ body: [UInt8]) -> [UInt8] {
      [0, 0, UInt8(body.count >> 8), UInt8(body.count & 0xFF)] + Array(type.utf8) + body + [0, 0, 0, 0]
    }
    let size: [UInt8] = side.map { [0, 0, 0, $0] } ?? [0, 0, 1, 0]
    let file: [UInt8] =
      [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] + chunk("IHDR", size + size + [8, 2, 0, 0, 0])
      + chunk("IDAT", Array(text.utf8)) + (end ? chunk("IEND", []) : [])
    return Data(file)
  }

  private func show(_ columns: [Int]) {
    map.setVisible(columns.map(Self.key))
    fake.settle()
  }

  private func image(_ x: Int) -> MapTileImage { map.image(Self.key(x)) }

  /// When each request was sent, in seconds since `start`.
  private func sentTimes(for ms: Int64, step: Int64 = 100) -> [Double] {
    var times: [Double] = []
    var count = fake.http.calls.count
    for passed in stride(from: step, through: ms, by: Int(step)) {
      fake.advance(step)
      times += Array(repeating: Double(passed) / 1000, count: fake.http.calls.count - count)
      count = fake.http.calls.count
    }
    return times
  }

  private func keep(_ x: Int, _ body: Data?, _ headers: [String: String] = [:], daysAgo: Int64) {
    tiles.keep(
      .map, Self.key(x),
      Answer(
        status: body == nil ? 404 : 200, headers: headers, body: body ?? Data(),
        receivedAt: fake.clock.now - daysAgo * 86_400_000)
    ) { _ in }
    fake.settle()
  }

  private func stored(_ x: Int) -> KeptTile? {
    var kept: KeptTile?
    tiles.read(.map, Self.key(x)) { kept = $0 }
    fake.settle()
    return kept
  }

  // MARK: What is asked for (NETW-3)

  @Test func onlyTheTilesInViewAreFetchedInTheirOrderAndKept() {
    var changes = 0
    map.onChange = { changes += 1 }
    #expect(image(1) == .loading)
    show([2, 1])
    #expect(
      fake.http.calls.map { $0.request.url }
        == [2, 1].map { "https://tile.opentopomap.org/13/\($0)/2891.png" })
    fake.http.open[0].answer(body: Self.png())
    fake.settle()
    #expect(image(2) == .png(Self.png()) && image(1) == .loading && changes == 1)
    #expect(stored(2)?.body == Self.png())
    show([2, 1])
    #expect(fake.http.calls.count == 2)
  }

  @Test func aFreshStoredTileNeedsNoRequest() {
    keep(1, Self.png(), daysAgo: 6)
    keep(2, nil, daysAgo: 6)
    show([1, 2])
    #expect(image(1) == .png(Self.png()) && image(2) == .blank)
    #expect(fake.http.calls.isEmpty)
  }

  @Test func whatLeavesTheViewBeforeItWasSentIsNotRequested() {
    show(Array(0..<30))
    #expect(fake.http.open.count == 20)
    show([100])
    for call in fake.http.open { call.answer(body: Self.png()) }
    fake.settle()
    #expect(fake.http.calls.count == 21)
    #expect(fake.http.calls.last?.request.url.contains("/100/") == true)
    // Those that were sent are kept; a dropped one is asked for when it is in view again.
    #expect(stored(0) != nil && stored(25) == nil)
    show([25])
    #expect(fake.http.calls.count == 22)
  }

  // MARK: Failures (NETW-6, NETW-8)

  @Test(arguments: [
    Data("This is no answer that the app can read.".utf8), Data(), png(end: false), png(side: 128),
    png("cut off").dropLast(14),
  ])
  func anUnreadableAnswerIsAFailureAndIsNotKept(_ body: Data) {
    fake.http.answer { _ in .answer(body: body) }
    show([1])
    #expect(image(1) == .blank)
    #expect(stored(1) == nil)
    fake.advance(1000)
    #expect(fake.http.calls.count == 2)
  }

  @Test func aFailedTileIsAskedForAgainAfterWaitsThatDouble() {
    fake.http.answer { _ in .answer(status: 500) }
    show([1])
    #expect(image(1) == .blank)
    #expect(sentTimes(for: 40_000) == [1, 3, 7, 15, 31])
    let body = Self.png()
    fake.http.answer { _ in .answer(body: body) }
    fake.advance(32_000)
    #expect(image(1) == .png(body))
  }

  @Test func aFailedTileOutOfViewIsNotAskedForAndKeepsItsWait() {
    fake.http.answer { _ in .answer(status: 500) }
    show([1])
    fake.advance(1000)
    #expect(fake.http.calls.count == 2)
    show([])
    fake.advance(1000)
    show([1])
    #expect(fake.http.calls.count == 2)
    fake.advance(1000)
    #expect(fake.http.calls.count == 3)
    show([])
    fake.advance(300_000)
    #expect(fake.http.calls.count == 3)
    show([1])
    #expect(fake.http.calls.count == 4)
  }

  /// C-R12 of the Android report: the failure of a request behind a stored tile is a failure.
  @Test func aFailureBehindAStoredTileIsRepeatedWithGrowingWaitsWhileTheTileIsShown() {
    keep(1, Self.png(), ["ETag": "v1"], daysAgo: 30)
    fake.http.answer { _ in .answer(status: 500) }
    show([1])
    #expect(image(1) == .png(Self.png()))
    #expect(sentTimes(for: 10_000) == [1, 3, 7])
    #expect(fake.http.calls.allSatisfy { $0.request.headers["If-None-Match"] == "v1" })
    fake.http.answer { _ in .answer(status: 304) }
    #expect(sentTimes(for: 600_000, step: 1000) == [5])
    #expect(image(1) == .png(Self.png()))
    #expect(stored(1)?.freshUntil ?? fake.clock.now > fake.clock.now)
  }

  // MARK: Freshness (NETW-5)

  @Test func anExpiredTileIsShownWhileItIsRevalidatedAndReplacedByANewOne() {
    keep(1, Self.png("one"), ["Last-Modified": "then"], daysAgo: 8)
    show([1])
    #expect(image(1) == .png(Self.png("one")))
    #expect(fake.http.open[0].request.headers["If-Modified-Since"] == "then")
    fake.http.open[0].answer(headers: ["ETag": "v2"], body: Self.png("two"))
    fake.settle()
    #expect(image(1) == .png(Self.png("two")))
    let kept = stored(1)
    #expect(kept?.body == Self.png("two") && kept?.etag == "v2" && kept?.lastModified == nil)
  }

  /// C-R11: an image in memory does not outlive its freshness.
  @Test func anImageInMemoryPastItsFreshnessIsRevalidated() {
    let body = Self.png()
    fake.http.answer { request in
      let status = request.headers["If-None-Match"] == nil ? 200 : 304
      return .answer(status: status, headers: ["ETag": "v1", "Cache-Control": "max-age=60"], body: body)
    }
    show([1])
    fake.advance(59_000)
    show([1, 2])
    #expect(fake.http.calls.count == 2)
    fake.advance(2_000)
    show([1])
    #expect(fake.http.calls.count == 3)
    #expect(fake.http.calls[2].request.headers["If-None-Match"] == "v1")
    #expect(image(1) == .png(body))
  }

  @Test func aTileThatExpiresAtOnceIsNotAskedForAtEveryMove() {
    let body = Self.png()
    fake.http.answer { _ in .answer(headers: ["Cache-Control": "max-age=0"], body: body) }
    for x in 2..<12 { show([1, x]) }
    #expect(fake.http.calls.filter { $0.request.url.contains("/1/") }.count == 1)
  }

  /// C-R15: a region's download kept a newer answer while the tile was revalidated.
  @Test func a304DoesNotRefreshTheNewerTileThatWasKeptMeanwhile() {
    keep(1, Self.png("one"), ["ETag": "v1"], daysAgo: 8)
    show([1])
    keep(1, Self.png("two"), ["ETag": "v2", "Cache-Control": "max-age=1"], daysAgo: 1)
    let newer = stored(1)
    fake.http.open[0].answer(304)
    fake.settle()
    #expect(newer?.etag == "v2" && stored(1) == newer)
  }

  // MARK: Without a network

  @Test func offlineStoredTilesAreShownAndTheRestComesWithTheNetwork() {
    keep(1, Self.png(), daysAgo: 30)
    fake.connectivity.set(online: false)
    show([1, 2])
    fake.advance(600_000)
    #expect(image(1) == .png(Self.png()) && image(2) == .blank)
    #expect(fake.http.calls.isEmpty)
    fake.connectivity.set(online: true)
    fake.settle()
    #expect(fake.http.open.count == 2)
  }

  @Test func afterTheNetworksReturnAFailedTileIsAskedForWithinSeconds() {
    fake.http.answer { _ in .answer(status: 500) }
    show([1])
    fake.advance(7_000)
    #expect(fake.http.calls.count == 4)
    fake.connectivity.set(online: false)
    fake.connectivity.set(online: true)
    fake.settle()
    // At least 1 s after the last request, not the 8 s of the fourth failure.
    #expect(fake.http.calls.count == 4)
    fake.advance(1000)
    #expect(fake.http.calls.count == 5)
  }

  // MARK: The rest

  @Test func aLoadingTileHasTheNearestLowerTileAsItsStandIn() {
    let body = Self.png()
    fake.http.answer { request in request.url.contains("/12/") ? .answer(body: body) : nil }
    map.setVisible([TileKey(z: 12, x: 5, y: 6)])
    fake.settle()
    #expect(map.standIn(for: TileKey(z: 13, x: 11, y: 12))?.key == TileKey(z: 12, x: 5, y: 6))
    #expect(map.standIn(for: TileKey(z: 16, x: 87, y: 96))?.png == body)
    #expect(map.standIn(for: TileKey(z: 17, x: 160, y: 192)) == nil)
    #expect(map.standIn(for: TileKey(z: 13, x: 12, y: 12)) == nil)
    // A failed tile is Fog, without a stand-in (overview decision 23).
    fake.http.answer { _ in .answer(status: 500) }
    map.setVisible([TileKey(z: 13, x: 11, y: 12)])
    fake.settle()
    #expect(map.standIn(for: TileKey(z: 13, x: 11, y: 12)) == nil)
  }

  @Test func memoryKeepsTheLastImagesOutOfView() {
    let body = Self.png(String(repeating: "x", count: 350))
    fake.http.answer { _ in .answer(body: body) }
    for x in 1...4 { show([x]) }
    #expect((1...4).map { image($0) == .png(body) } == [false, true, true, true])
    map.memoryWarning()
    #expect((1...4).map { image($0) == .png(body) } == [false, false, false, true])
    show([1])
    #expect(image(1) == .png(body) && fake.http.calls.count == 4)
  }

  @Test func inTheBackgroundAndAfterTheEndNothingIsAskedFor() {
    fake.http.answer { _ in .answer(status: 500) }
    show([1])
    map.enteredBackground()
    fake.advance(600_000)
    #expect(fake.http.calls.count == 1)
    map.enteredForeground()
    fake.settle()
    #expect(fake.http.calls.count == 2)
    map.shutDown()
    show([2])
    fake.advance(600_000)
    #expect(fake.http.calls.count == 2 && fake.clock.waiting.isEmpty)
  }
}
