import CWebPEncoder
import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// NETW-3, NETW-5, NETW-6, NETW-8 and TERR-2: what a computation reads, and what that costs the
/// server.
@MainActor
struct ElevationStoreTests {
  /// The data layer over a fake platform; with real threads where a computation blocks.
  @MainActor
  private final class App {
    let fake: FakePlatform
    let tiles: TileStore
    let scheduler: Scheduler
    let connectivity: Connectivity
    let store: ElevationStore
    private var readers: [NeedID: any TerrainReader] = [:]

    init(threads: ThreadTasks? = nil, memoryLimit: Int64 = 256 << 20, mostMemory: Int64 = 672 << 20) throws {
      fake = FakePlatform(threads: threads)
      tiles = TileStore(platform: fake.platform, database: try fake.storage.database("tiles.sqlite"))
      scheduler = Scheduler(platform: fake.platform)
      connectivity = Connectivity(platform: fake.platform)
      store = ElevationStore(
        platform: fake.platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity,
        memoryLimit: memoryLimit, mostMemory: mostMemory)
    }

    func reader(_ need: NeedID) -> any TerrainReader {
      let reader = readers[need] ?? store.reader(for: need)
      readers[need] = reader
      return reader
    }

    func needChanged(_ need: NeedID) {
      store.needChanged(need)
      readers[need] = nil
    }

    /// What a computation reads of a tile: the height of its first pixel, `sea`, `not published` or
    /// `unavailable`; nil while its request is open.
    func read(_ key: TileKey, for need: NeedID = .altitude) -> String? {
      let reader = reader(need)
      reader.want([key])
      fake.settle()
      guard !fake.http.open.contains(where: { $0.request.url == ElevationStoreTests.url(key) }) else { return nil }
      return ElevationStoreTests.text(reader.heights(key))
    }

    /// The tile is stored already, as an earlier run of the app left it.
    func keep(_ key: TileKey, height: Int, _ headers: [String: String] = [:], daysAgo: Int64) {
      let received = fake.clock.now - daysAgo * 86_400_000
      let body = ElevationStoreTests.tile(height)
      tiles.keep(.elevation, key, Answer(status: 200, headers: headers, body: body, receivedAt: received)) { _ in }
      fake.settle()
    }

    func stored(_ key: TileKey) -> KeptTile? {
      var kept: KeptTile?
      tiles.read(.elevation, key) { kept = $0 }
      fake.settle()
      return kept
    }

    var requests: Int { fake.http.calls.count }
  }

  nonisolated private static let near = TileKey(z: 12, x: 2137, y: 1445)
  nonisolated private static let fine = TileKey(z: 14, x: 8549, y: 5783)

  nonisolated private static func url(_ key: TileKey) -> String { "https://tiles.mapterhorn.com/\(key).webp" }

  nonisolated private static func text(_ heights: TileHeights) -> String {
    switch heights {
    case .tile(let tile): "\(Int(tile.height(column: 0, row: 0)))"
    case .sea: "sea"
    case .notPublished: "not published"
    case .unavailable: "unavailable"
    }
  }

  /// An elevation tile of one height.
  nonisolated private static func tile(_ height: Int, side: Int = 512) -> Data {
    let value = height + 32768
    let pixel = [UInt8(value >> 8), UInt8(value & 0xFF), 0]
    let rgb = [UInt8]((0..<side * side).flatMap { _ in pixel })
    var output: UnsafeMutablePointer<UInt8>?
    let size = WebPEncodeLosslessRGB(rgb, Int32(side), Int32(side), Int32(side * 3), &output)
    defer { WebPFree(output) }
    return Data(bytes: output!, count: size)
  }

  // MARK: Where a tile comes from

  @Test func aTileComesFromTheNetworkThenFromMemoryThenFromTheStorage() throws {
    let app = try App()
    let body = Self.tile(500)
    app.fake.http.answer { _ in .answer(body: body) }
    #expect(app.read(Self.near) == "500")
    #expect(app.read(Self.near, for: .horizon) == "500")
    #expect(app.store.counts.byNeed == [.altitude: SourceCounts(network: 1), .horizon: SourceCounts(memory: 1)])
    #expect(app.store.counts.memoryBytes == 1 << 20)
    app.store.memoryWarning()
    #expect(app.store.counts.memoryBytes == 0)
    #expect(app.read(Self.near, for: .overlay) == "500")
    #expect(app.store.counts.byNeed[.overlay] == SourceCounts(storage: 1))
    #expect(app.fake.http.calls.map { $0.request.url } == [Self.url(Self.near)])
  }

  @Test func aTileThatSeveralComputationsNeedIsRequestedOnce() async throws {
    let app = try App(threads: ThreadTasks(cores: 4))
    var read: [String] = []
    for need in [NeedID.altitude, .horizon, .overlay] {
      let reader = app.reader(need)
      _ = app.fake.platform.tasks.compute(
        need.name, .selected, { _ in Self.text(reader.heights(Self.near)) }, then: { read.append($0) })
    }
    await app.fake.settled()
    // The threads wait, and the app is not busy with it.
    #expect(app.fake.threads?.busyCount == 0)
    #expect(app.requests == 1 && read.isEmpty)
    app.fake.http.open[0].answer(body: Self.tile(500))
    await app.fake.settled()
    #expect(read == ["500", "500", "500"])
    #expect(app.requests == 1)
  }

  @Test func a404IsTheSeaOrNotPublishedAndIsKept() throws {
    let app = try App()
    app.fake.http.answer { _ in .answer(status: 404) }
    let coarse = TileKey(z: 10, x: 534, y: 361)
    for _ in 1...2 {
      #expect(app.read(Self.near) == "sea")
      #expect(app.read(coarse) == "sea")
      #expect(app.read(Self.fine) == "not published")
      app.store.memoryWarning()
    }
    #expect(app.requests == 3)
    #expect(app.stored(Self.fine)?.notPublished == true)
  }

  // MARK: Failures (NETW-6, NETW-8)

  @Test func afterAFailureATileIsAskedForAgainOnlyWhenANeedThatMetItChanges() throws {
    let app = try App()
    app.fake.http.answer { _ in .answer(status: 500) }
    for _ in 1...3 {
      #expect(app.read(Self.near) == "unavailable")
      #expect(app.read(Self.near, for: .horizon) == "unavailable")
    }
    app.fake.advance(300_000)
    #expect(app.requests == 1)
    #expect(app.stored(Self.near) == nil)
    #expect(app.store.counts.byNeed[.altitude] == SourceCounts(unavailable: 1))
    app.needChanged(.overlay)
    #expect(app.read(Self.near) == "unavailable" && app.requests == 1)
    // The camera rests elsewhere: both needs change, one after the other, and the tile fails again.
    app.needChanged(.altitude)
    #expect(app.read(Self.near) == "unavailable" && app.requests == 2)
    app.needChanged(.horizon)
    #expect(app.read(Self.near, for: .horizon) == "unavailable")
    #expect(app.requests == 2)
  }

  @Test func whenTheNetworkReturnsAFailedTileIsAskedForAgain() throws {
    let app = try App()
    app.fake.http.answer { _ in .failure(.network) }
    #expect(app.read(Self.near) == "unavailable")
    app.fake.connectivity.set(online: false)
    #expect(app.read(Self.fine) == "unavailable")
    #expect(app.requests == 1)
    app.fake.connectivity.set(online: true)
    let body = Self.tile(500)
    app.fake.http.answer { _ in .answer(body: body) }
    #expect(app.read(Self.near) == "500")
    #expect(app.read(Self.fine) == "500")
  }

  @Test(arguments: [Data("no tile".utf8), tile(500, side: 256), tile(20_000), Data()])
  func anUnreadableAnswerIsAFailureAndIsNotKept(_ body: Data) throws {
    let app = try App()
    app.fake.http.answer { _ in .answer(body: body) }
    #expect(app.read(Self.near) == "unavailable")
    #expect(app.read(Self.near) == "unavailable")
    #expect(app.requests == 1)
    #expect(app.stored(Self.near) == nil)
  }

  @Test func aStoredFileThatIsNoTileIsAskedForAnew() throws {
    let app = try App()
    let answer = Answer(status: 200, headers: ["ETag": "v1"], body: Data("no".utf8), receivedAt: app.fake.clock.now)
    app.tiles.keep(.elevation, Self.near, answer) { _ in }
    let body = Self.tile(500)
    app.fake.http.answer { _ in .answer(body: body) }
    #expect(app.read(Self.near) == "500")
    #expect(app.fake.http.calls[0].request.headers["If-None-Match"] == nil)
  }

  // MARK: Freshness (NETW-5)

  @Test func anExpiredTileIsUsedAfterItsRevalidation() throws {
    let app = try App()
    app.keep(Self.near, height: 500, ["ETag": "v1", "Last-Modified": "then"], daysAgo: 8)
    #expect(app.read(Self.near) == nil)
    let request = app.fake.http.open[0].request
    #expect(request.headers["If-None-Match"] == "v1" && request.headers["If-Modified-Since"] == nil)
    app.fake.http.open[0].answer(304)
    app.fake.settle()
    #expect(app.read(Self.near) == "500")
    app.store.memoryWarning()
    app.needChanged(.altitude)
    #expect(app.read(Self.near) == "500")
    #expect(app.requests == 1)
  }

  @Test func a200ReplacesTheTileAndItsValidator() throws {
    let app = try App()
    app.keep(Self.near, height: 500, ["ETag": "v1"], daysAgo: 8)
    let body = Self.tile(700)
    app.fake.http.answer { _ in .answer(headers: ["ETag": "v2"], body: body) }
    #expect(app.read(Self.near) == "700")
    #expect(app.stored(Self.near)?.etag == "v2" && app.stored(Self.near)?.body == body)
  }

  @Test func onAFailureTheStoredTileIsUsedWhateverItsAge() throws {
    let app = try App()
    app.keep(Self.near, height: 500, daysAgo: 30)
    app.fake.http.answer { _ in .answer(status: 500) }
    #expect(app.read(Self.near) == "500")
    // Also from the storage again, without another request.
    app.store.memoryWarning()
    #expect(app.read(Self.near, for: .horizon) == "500")
    #expect(app.requests == 1)
    app.needChanged(.horizon)
    #expect(app.read(Self.near, for: .horizon) == "500")
    #expect(app.requests == 2)
  }

  /// C-R10 of the Android report: memory does not outlive the freshness of its tiles.
  @Test func aTileInMemoryPastItsFreshnessIsRevalidated() throws {
    let app = try App()
    let body = Self.tile(500)
    let headers = ["ETag": "v1", "Cache-Control": "max-age=60"]
    app.fake.http.answer { request in
      .answer(status: request.headers["If-None-Match"] == nil ? 200 : 304, headers: headers, body: body)
    }
    #expect(app.read(Self.near) == "500")
    app.fake.advance(59_000)
    app.needChanged(.altitude)
    #expect(app.read(Self.near) == "500" && app.requests == 1)
    app.fake.advance(2_000)
    // The computation that goes on uses what it has read; another place or another need does not.
    #expect(app.read(Self.near) == "500" && app.requests == 1)
    app.needChanged(.altitude)
    #expect(app.read(Self.near) == "500" && app.requests == 2)
    app.fake.advance(61_000)
    #expect(app.read(Self.near, for: .overlay) == "500" && app.requests == 3)
    app.fake.advance(700_000)
    #expect(app.read(Self.near, for: .overlay) == "500" && app.requests == 4)
  }

  @Test func offlineAnExpiredTileIsUsedAndRevalidatedAfterTheNetworksReturn() throws {
    let app = try App()
    app.keep(Self.near, height: 500, ["ETag": "v1"], daysAgo: 30)
    app.fake.connectivity.set(online: false)
    #expect(app.read(Self.near) == "500")
    #expect(app.requests == 0)
    app.fake.connectivity.set(online: true)
    #expect(app.read(Self.near) == nil)
    #expect(app.fake.http.open[0].request.headers["If-None-Match"] == "v1")
  }

  /// C-R15: while a tile is revalidated, a region's download keeps a newer answer.
  @Test func a304DoesNotRefreshTheNewerTileThatWasKeptMeanwhile() throws {
    let app = try App()
    app.keep(Self.near, height: 500, ["ETag": "v1"], daysAgo: 8)
    #expect(app.read(Self.near) == nil)
    app.keep(Self.near, height: 700, ["ETag": "v2", "Cache-Control": "max-age=1"], daysAgo: 1)
    let newer = app.stored(Self.near)
    app.fake.http.open[0].answer(304)
    app.fake.settle()
    #expect(newer?.etag == "v2" && app.stored(Self.near) == newer)
  }

  /// STATE-2 and decision I7: behind a network without internet a request would only wait for its timeout.
  @Test func withoutInternetBehindTheNetworkNothingIsAskedFor() throws {
    let app = try App()
    let expired = TileKey(z: 12, x: 2138, y: 1445)
    app.keep(expired, height: 300, ["Cache-Control": "max-age=60"], daysAgo: 1)
    let keys = Self.row(7)
    app.reader(.overlay).want(keys)
    app.fake.settle()
    #expect(app.fake.http.open.count == 5)
    for server in ["one", "two"] { app.connectivity.heard(.silence, from: server) }
    app.fake.settle()
    #expect(!app.connectivity.isOnline && app.fake.platform.connectivity.isOnline)
    // What waited for a place is not sent any more, and what is stored is used at once.
    let reader = app.reader(.altitude)
    reader.want([expired, Self.near])
    app.fake.settle()
    for call in app.fake.http.open { call.fail(.network) }
    app.fake.settle()
    try #require(app.requests == 5)
    #expect(app.read(keys[6], for: .overlay) == "unavailable")
    #expect(app.read(expired) == "300")
    #expect(app.read(Self.near) == "unavailable")
    // Back on the internet they are asked for.
    app.connectivity.heard(.answer, from: "one")
    #expect(app.read(Self.near) == nil && app.read(keys[6], for: .overlay) == nil)
    #expect(app.requests == 7)
  }

  // MARK: Needs (NETW-3, NETW-4)

  private static func row(_ count: Int) -> [TileKey] { (0..<count).map { TileKey(z: 14, x: 8549 + $0, y: 5783) } }

  @Test func theWaitingRequestsOfANeedThatIsGoneAreDroppedUnsent() throws {
    let app = try App()
    let keys = Self.row(9)
    let old = app.reader(.overlay)
    old.want(keys)
    app.reader(.horizon).want([keys[7]])
    app.fake.settle()
    #expect(app.fake.http.open.count == 5)
    app.needChanged(.overlay)
    // What the old computation still asks for is nothing to anybody.
    old.want([Self.near])
    #expect(Self.text(old.heights(Self.near)) == "unavailable")
    let body = Self.tile(500)
    app.fake.http.answer { _ in .answer(body: body) }
    for call in app.fake.http.open { call.answer(body: body) }
    app.fake.settle()
    #expect(app.fake.http.calls.map { $0.request.url } == (keys[0..<5] + [keys[7]]).map(Self.url))
    // Those that were sent are kept, and serve the next area.
    #expect(app.read(keys[0], for: .overlay) == "500")
    #expect(app.requests == 6)
  }

  @Test func aDroppedTileIsAskedForWhenItIsNeededAgain() throws {
    let app = try App()
    let keys = Self.row(6)
    app.reader(.overlay).want(keys)
    app.fake.settle()
    app.needChanged(.overlay)
    app.reader(.overlay).want(keys)
    app.fake.settle()
    let body = Self.tile(500)
    for call in app.fake.http.open { call.answer(body: body) }
    app.fake.settle()
    #expect(app.fake.http.calls.map { $0.request.url } == keys.map(Self.url))
  }

  @Test func aThreadThatWaitsForAGoneNeedGoesOn() async throws {
    let app = try App(threads: ThreadTasks(cores: 2))
    var read: [String] = []
    func start(_ need: NeedID, _ key: TileKey) {
      let reader = app.reader(need)
      _ = app.fake.platform.tasks.compute(
        need.name, .selected, { _ in Self.text(reader.heights(key)) }, then: { read.append("\(need.name) \($0)") })
    }
    start(.overlay, Self.near)
    start(.horizon, Self.near)
    await app.fake.settled()
    app.needChanged(.overlay)
    await app.fake.settled()
    #expect(read == ["overlay unavailable"])
    app.store.shutDown()
    await app.fake.settled()
    #expect(read == ["overlay unavailable", "horizon unavailable"])
    #expect(app.fake.http.open.isEmpty)
  }

  /// C-R17: with one compute thread, a background job that waits for a slow tile holds up nothing.
  @Test func aSlowTileOfTheBackgroundDoesNotHoldUpWhatTheUserWaitsFor() async throws {
    let app = try App(threads: ThreadTasks(cores: 2))
    var read: [String] = []
    func start(_ need: NeedID, _ lane: Lane, _ key: TileKey) {
      let reader = app.reader(need)
      _ = app.fake.platform.tasks.compute(
        need.name, lane, { _ in Self.text(reader.heights(key)) }, then: { read.append("\(need.name) \($0)") })
    }
    start(.agreement, .background, Self.fine)
    await app.fake.settled()
    start(.altitude, .selected, Self.near)
    await app.fake.settled()
    app.fake.http.open.last?.answer(body: Self.tile(500))
    await app.fake.settled()
    #expect(read == ["altitude 500"])
    app.fake.http.open[0].answer(body: Self.tile(700))
    await app.fake.settled()
    #expect(read == ["altitude 500", "agreement 700"])
  }

  /// The altitude and the horizon of Interlaken from the pinned tiles, as the app will compute them.
  @Test func aHorizonIsTracedOverTheStoreWithOneRequestForEachTile() async throws {
    let app = try App(threads: ThreadTasks(cores: 4))
    let folder = URL(filePath: #filePath).appending(path: "../../../../spec/testdata/mapterhorn").standardized
    app.fake.http.answer { request in
      let name = request.url.dropFirst("https://tiles.mapterhorn.com/".count)
      return (try? Data(contentsOf: folder.appending(path: String(name)))).map { .answer(body: $0) }
        ?? .answer(status: 500)
    }
    let place = LatLon(lat: 46.6863, lon: 7.8632)
    var height: Double?
    var horizon: Horizon?
    for _ in 1...2 {
      let (near, far) = (app.reader(.altitude), app.reader(.horizon))
      _ = app.fake.platform.tasks.compute(
        "altitude", .selected, { _ in altitude(at: place, near) }, then: { height = $0 })
      _ = app.fake.platform.tasks.compute(
        "horizon", .selected, { traceHorizon(at: place, far, towards: nil, cancel: $0) }, then: { horizon = $0 })
      await app.fake.settled()
      #expect(abs((height ?? 0) - 568) < 1.5)
      #expect(horizon != nil && horizon?.upper == nil)
      let urls = app.fake.http.calls.map { $0.request.url }
      #expect(urls.count > 20 && Set(urls).count == urls.count)
    }
  }

  @Test func memoryHoldsTheTilesUsedLast() throws {
    let app = try App(memoryLimit: 2 << 20)
    let body = Self.tile(500)
    app.fake.http.answer { _ in .answer(body: body) }
    let keys = Self.row(3)
    for key in [keys[0], keys[1], keys[0], keys[2]] { #expect(app.read(key) == "500") }
    #expect(app.store.counts.memoryBytes == 2 << 20)
    let reads = app.fake.hook.tileReads.count
    #expect(app.read(keys[0]) == "500" && app.fake.hook.tileReads.count == reads)
    #expect(app.read(keys[1]) == "500" && app.fake.hook.tileReads.count == reads + 1)
    #expect(app.requests == 3)
  }

  /// BUDGET-6: a view that needs more tiles than usual keeps them, within a bound, while it is shown.
  @Test func memoryMakesRoomForAViewUpToItsBound() throws {
    let app = try App(memoryLimit: 1 << 20, mostMemory: 3 << 20)
    let body = Self.tile(500)
    app.fake.http.answer { _ in .answer(body: body) }
    let keys = Self.row(4)
    func readAll() -> (held: Int64, reads: Int) {
      let before = app.fake.hook.tileReads.count
      for key in keys { #expect(app.read(key, for: .overlay) == "500") }
      return (app.store.counts.memoryBytes >> 20, app.fake.hook.tileReads.count - before)
    }
    app.store.makeRoom(for: .overlay, tiles: 2)
    #expect(readAll().held == 2)
    app.store.makeRoom(for: .overlay, tiles: 40)
    #expect(readAll().held == 3)
    app.store.makeRoom(for: .overlay, tiles: 0)
    #expect(app.store.counts.memoryBytes == 1 << 20)
    // After a warning no view gets more than usual.
    app.store.makeRoom(for: .overlay, tiles: 3)
    #expect(readAll().held == 3)
    app.store.memoryWarning()
    app.store.makeRoom(for: .overlay, tiles: 3)
    #expect(readAll().held == 1)
  }
}
