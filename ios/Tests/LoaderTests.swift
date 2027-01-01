import SQLite3
import XCTest

@testable import Sunshine

/// The regions and their loaders against the tests' own tile server, without the page. Android has the same tests in
/// `LoaderTest.kt`.
@MainActor
final class LoaderTests: XCTestCase {
    private let all = FileManager.default.temporaryDirectory.appending(path: "loader-tests")
    /// One of its own, because the regions of the last test may still write into theirs.
    private var folder: URL!
    private var isOnline = true
    private var isStorageLow = false
    /// The network is gone, but too short for the phone to say so.
    private var isLost = false
    private var tiles: [TileSource: KeptTiles] = [:]
    private var regions: Regions!

    override func setUp() async throws {
        // The app that carries the tests must ask for no tiles of its own.
        _ = try await emptyScreen()
        try? FileManager.default.removeItem(at: all)
        folder = all.appending(path: UUID().uuidString)
        try await TileServer.reset()
        (isOnline, isStorageLow, isLost) = (true, false, false)
        start()
    }

    /// What is still on its way must not come into the next test.
    override func tearDown() async throws {
        isOnline = false
        regions.look()
    }

    /// As the app does at its start.
    private func start(limitBytes: Int64 = 1 << 30) {
        let gates = Dictionary(uniqueKeysWithValues: Server.allCases.map { ($0, Gate(userAgent: "Tests", limits: $0.limits)) })
        for source in TileSource.allCases {
            let store = TileStore(folder.appending(path: "\(source.rawValue).db"), limitBytes: limitBytes)
            tiles[source] = KeptTiles(gates[source.server]!, source: source, store: store) { self.isOnline && !self.isLost }
        }
        regions = Regions(list, tiles.mapValues(\.loader)) { self.isOnline } isStorageLow: { self.isStorageLow }
    }

    private var list: URL { folder.appending(path: "regions/regions.json") }

    private func range(_ z: Int, _ xs: ClosedRange<Int>, _ ys: ClosedRange<Int> = 1...1, of source: TileSource = .map) -> NewRange {
        NewRange(source: source, z: z, west: xs.lowerBound, north: ys.lowerBound, east: xs.upperBound, south: ys.upperBound)
    }

    private func add(_ id: Int, _ ranges: NewRange...) {
        regions.add(NewRegion(id: id, text: "\(id)", ranges: ranges))
    }

    /// What the page hears.
    private struct Content: Decodable {
        struct Region: Decodable, Equatable {
            let id: Int
            let state: String
            let done: Int
            let all: Int
            let completedAt: Double?
            let bytes: Int64?
        }

        let regions: [Region]
        let bytes: [String: Int64]
    }

    private var content: Content { try! JSONDecoder().decode(Content.self, from: Data(regions.content.utf8)) }
    private var shown: [Content.Region] { content.regions }
    private var states: [String] { shown.map(\.state) }

    private func waitFor(_ states: String..., within seconds: Int = 30) async throws {
        try await eventually("\(states)", within: seconds) { self.states == states }
    }

    private func get(_ id: TileId, _ server: TileSource = .map) async -> TileAnswer {
        await withCheckedContinuation { answer in _ = tiles[server]!.get(id) { answer.resume(returning: $0) } }
    }

    private func origin(_ answer: TileAnswer) -> Origin? {
        guard case .tile(_, let origin) = answer else { return nil }
        return origin
    }

    /// Asks for all of them at once.
    private func origins(_ ids: [TileId]) async -> [Origin?] {
        let asked = ids.map { id in Task { origin(await get(id)) } }
        var origins: [Origin?] = []
        for one in asked { origins.append(await one.value) }
        return origins
    }

    private func id(_ z: Int, _ x: Int) -> TileId { TileId(z: z, x: x, y: 1) }

    private func paths(_ log: [TileServer.Entry]) -> [String] { log.map(\.path) }

    private func zoom(_ entry: TileServer.Entry) -> Int { Int(entry.path.split(separator: "/")[0])! }

    private func together(_ log: [TileServer.Entry]) -> Int {
        log.map { one in log.count { $0.start <= one.start && $0.end! > one.start } }.max()!
    }

    /// So many begin within a second, at the most.
    private func inASecond(_ log: [TileServer.Entry]) -> Int {
        log.map { one in log.count { (one.start..<one.start + 950).contains($0.start) } }.max()!
    }

    /// How many ms a request came too early for the pace of NETW-4, one in 200 ms. The clock is the server's.
    private func aheadOfPace(_ log: [TileServer.Entry]) -> Double {
        log.indices.flatMap { last in (0...last).map { Double(200 * (last - $0)) - Double(log[last].start - log[$0].start) } }.max()!
    }

    /// E07-REQ-11, E07-REQ-14, E07-REQ-16, E07-REQ-17, INV-4: coarse to fine, at most 2 at once and 5 in any second for each server.
    func testARegionIsLoadedCoarseToFineAndWithinTheLimits() async throws {
        try await TileServer.setRule(.init(delay: 300))
        add(
            1, range(6, 33...33, 22...22), range(7, 66...67, 44...45), range(8, 133...135, 89...91),
            range(10, 533...535, 360...364, of: .elevation))
        XCTAssertEqual(states, ["downloading"])
        var seen: Set<Int> = []
        try await eventually("the end") {
            seen.insert(shown[0].done)
            return states == ["complete"]
        }
        XCTAssertGreaterThan(seen.count, 4)
        let region = shown[0]
        XCTAssertEqual([region.done, region.all], [29, 29])
        let (map, heights) = (try await TileServer.log(), try await TileServer.elevationLog())
        XCTAssertEqual(map.map(zoom), [6] + Array(repeating: 7, count: 4) + Array(repeating: 8, count: 9))
        XCTAssertEqual(Set(paths(heights)).count, 15)
        for log in [map, heights] {
            XCTAssertEqual(together(log), 2)
            XCTAssertGreaterThanOrEqual(inASecond(log), 4)
            // A slow phone can hold any request back on its way. For more than 500 ms it would be a fault.
            XCTAssertLessThanOrEqual(aheadOfPace(log), 500)
        }
        XCTAssertLessThan(Date.now.timeIntervalSince1970 * 1000 - region.completedAt!, 60_000)
        XCTAssertEqual(region.bytes, content.bytes["map"]! + content.bytes["elevation"]!)
        XCTAssertGreaterThan(region.bytes!, 29 * 100)
    }

    /// E09-REQ-17, REG-4: a region holds no tile of swisstopo and doesn't wait for its server.
    func testARegionIsCompleteWithoutSwisstopo() async throws {
        let kinds = [TileSource.winter, .routes]
        func bytesOfSwisstopo() -> [Int64] { kinds.map { content.bytes[$0.rawValue]! } }
        for kind in kinds { _ = await get(id(12, 1), kind) }
        try await eventually("their bytes") { bytesOfSwisstopo().allSatisfy { $0 > 0 } }
        try await TileServer.setRule(.init(path: "jpeg$", status: 503, retryAfter: "60"))
        guard case .unavailable = await get(id(12, 2), .winter) else { return XCTFail() }
        add(1, range(12, 1...3), range(12, 1...2, of: .elevation))
        try await waitFor("complete")
        let region = shown[0]
        XCTAssertEqual([region.done, region.all], [5, 5])
        XCTAssertEqual(region.bytes, content.bytes["map"]! + content.bytes["elevation"]!)
        let asked = paths(try await TileServer.swisstopoLog())
        XCTAssertEqual(asked, ["/12/1/1.jpeg", "/routes/12/1/1.png", "/12/2/1.jpeg"])
        // Another start knows the bytes before anybody asks for a tile.
        let bytes = bytesOfSwisstopo()
        start()
        try await eventually("their bytes") { bytesOfSwisstopo() == bytes }
        // The same place on the winter map and of the ski routes is a browsed tile.
        for kind in kinds {
            let isCleared = await tiles[kind]!.clear()
            XCTAssertTrue(isCleared)
        }
        try await eventually("no bytes") { bytesOfSwisstopo() == [0, 0] }
        XCTAssertEqual(states, ["complete"])
    }

    /// E09-REQ-17, KEEP-1: what 0.16 has kept, before there was a winter map.
    func testTheRegionsOfAnEarlierVersionStay() async throws {
        let old = """
            [{"id":1,"text":"1","isDeleted":false,"completedAt":1798800000000,"bytes":10,"ranges":[
              {"source":"map","z":12,"west":1,"north":1,"east":2,"south":1},
              {"source":"elevation","z":12,"west":1,"north":1,"east":1,"south":1}]},
            {"id":2,"text":"2","isDeleted":false,"bytes":0,"ranges":[{"source":"map","z":12,"west":3,"north":1,"east":4,"south":1}]}]
            """
        add(1, range(12, 1...2), range(12, 1...1, of: .elevation))
        try await waitFor("complete")
        isOnline = false
        try await Task.sleep(for: .milliseconds(500))
        try Data(old.utf8).write(to: list)
        for new in ["winter", "routes"] {
            for end in ["", "-wal", "-shm"] { try? FileManager.default.removeItem(at: folder.appending(path: "\(new).db\(end)")) }
        }
        try await TileServer.reset()
        isOnline = true
        start()
        XCTAssertEqual(states, ["complete", "downloading"], "At once")
        try await waitFor("complete", "complete")
        XCTAssertEqual(shown[0].completedAt, 1_798_800_000_000)
        XCTAssertEqual(shown[0].bytes, 10)
        let asked = paths(try await TileServer.everything())
        XCTAssertEqual(asked.sorted(), ["/12/3/1.png", "/12/4/1.png"])
    }

    /// E07-REQ-09, NETW-3
    func testEachTileIsAskedForOnce() async throws {
        for x in 1...2 { _ = await get(id(12, x)) }
        try await TileServer.setRule(.init(delay: 700))
        add(1, range(12, 1...6))
        add(2, range(12, 4...8))
        try await eventually("the first request of the download") { try await TileServer.log().count >= 3 }
        // The map asks for tiles that the download is loading, and for others that it comes to later.
        let origins = await origins((3...8).map { id(12, $0) })
        XCTAssertEqual(origins, Array(repeating: .network, count: 6))
        try await waitFor("complete", "complete")
        let asked = paths(try await TileServer.everything())
        XCTAssertEqual(asked.sorted(), (1...8).map { "/12/\($0)/1.png" })
    }

    /// E07-REQ-11, NETW-6: a tile that isn't published is done, and one that fails is asked for again until it comes.
    func testARegionIsCompleteOnlyWithItsLastTile() async throws {
        try await TileServer.setRule(.init(path: "^/12/3/", status: 500))
        add(1, range(12, 1...5))
        try await waitFor("no server")
        try await eventually("all others") { shown[0].done == 4 }
        try await TileServer.setRule(.init(status: 404))
        try await waitFor("complete", within: 60)
        guard case .notPublished = await get(id(12, 3)) else { return XCTFail() }
        let times = try await TileServer.log().filter { $0.path == "/12/3/1.png" }.map(\.start)
        XCTAssertTrue(zip(times, times.dropFirst()).allSatisfy { $1 - $0 >= 4900 }, "\(times)")
    }

    /// E07-REQ-17, NETW-8: the server as a whole is asked again after 5 s and then after 10 s, one request at a time.
    func testAFailingServerIsLeftAloneForLongerAndLonger() async throws {
        try await TileServer.setRule(.init(path: "png$", status: 503, delay: 500))
        add(1, range(12, 1...30), range(12, 1...90, of: .elevation))
        try await eventually("three failures", within: 40) { try await TileServer.log().count >= 4 }
        let log = try await TileServer.log()
        // Another one was on its way when the first one failed.
        let waits = [log[2].start - log[0].end!, log[3].start - log[2].end!]
        XCTAssertTrue((4900...8000).contains(waits[0]) && (9900...14_000).contains(waits[1]), "\(waits)")
        XCTAssertEqual(states, ["downloading"], "The other server goes on")
        try await TileServer.setRule(.init())
        try await waitFor("complete", within: 90)
    }

    /// E07-REQ-17, NETW-8: an answer that was on its way doesn't end the waiting.
    func testAServerThatFailsNowAndThenIsLeftAloneToo() async throws {
        try await TileServer.setRule(.init(path: "^/12/1/", delay: 3000))
        // The server never has the second one.
        add(1, range(12, 1...1), range(4, 5...5), range(13, 1...3))
        try await eventually("the third request") { try await TileServer.log().count >= 3 }
        let log = try await TileServer.log()
        XCTAssertEqual(log.prefix(2).map(\.status), [200, 500])
        XCTAssertGreaterThan(log[0].end!, log[1].end!)
        XCTAssertTrue((4900...8000).contains(log[2].start - log[1].end!), "\(log[2].start - log[1].end!)")
        regions.delete(1)
    }

    /// NETW-9: the pause that a server asks for holds the download, too.
    func testAPauseHoldsTheDownload() async throws {
        try await TileServer.setRule(.init(status: 429, retryAfter: "8"))
        add(1, range(12, 1...3))
        try await eventually("the refusal") { try await TileServer.log().first?.end != nil }
        try await TileServer.setRule(.init())
        try await waitFor("complete", within: 40)
        let log = try await TileServer.log()
        let pause = log.first { $0.status == 200 }!.start - log[0].end!
        XCTAssertTrue((7500...14_000).contains(pause), "\(pause)")
    }

    /// E07-REQ-18, NETW-4: what the map needs doesn't wait for the download, not even behind it.
    func testTheMapComesFirst() async throws {
        // Longer than a slow phone needs to begin twenty requests.
        try await TileServer.setRule(.init(delay: 6000))
        add(1, range(12, 1...100))
        try await eventually("the download") { try await TileServer.log().count == 2 }
        let origins = await origins((0..<20).map { id(13, $0) })
        XCTAssertEqual(origins, Array(repeating: .network, count: 20))
        let map = try await TileServer.log().filter { zoom($0) == 13 }
        XCTAssertLessThan(map.map(\.start).max()!, map.map { $0.end! }.min()!)
        regions.delete(1)
    }

    /// E07-REQ-15, E07-REQ-16: the download of a deleted region stops, and the next one begins.
    func testADeletedRegionIsGoneAtOnceAndTheNextOneBegins() async throws {
        try await TileServer.setRule(.init(delay: 400))
        add(1, range(12, 1...50))
        add(2, range(12, 1...2), range(13, 1...3))
        add(3, range(14, 1...2))
        XCTAssertEqual(states, ["downloading", "waiting", "waiting"])
        try await eventually("some tiles") { shown[0].done >= 4 }
        regions.delete(1)
        XCTAssertEqual(states, ["downloading", "waiting"])
        let before = try await TileServer.log().count
        try await waitFor("complete", "complete")
        let later = try await TileServer.log().dropFirst(before + 1).map(zoom)
        XCTAssertEqual(later, later.sorted())
        XCTAssertTrue(later.allSatisfy { $0 >= 13 }, "\(later)")
        // What the deleted region had loaded counts as browsed, but for the tiles of the second one.
        let isCleared = await tiles[.map]!.clear()
        XCTAssertTrue(isCleared)
        try await TileServer.reset()
        let origins = await origins((1...3).map { id(12, $0) })
        XCTAssertEqual(origins, [.storage, .storage, .network])
    }

    /// E07-REQ-19, E07-REQ-20, E07-REQ-24
    func testTheDownloadWaitsForTheNetworkForStorageAndForTheAppAndGoesOn() async throws {
        add(1, range(12, 1...40))
        add(2, range(13, 1...1))
        try await eventually("some tiles") { shown[0].done >= 5 }
        isOnline = false
        regions.look()
        try await rests(at: "no network")
        (isOnline, isStorageLow) = (true, true)
        regions.look()
        try await rests(at: "no storage")
        isStorageLow = false
        regions.look()
        XCTAssertEqual(states, ["downloading", "waiting"])
        try await eventually("more tiles") { shown[0].done >= 20 }
        regions.isPaused = true
        try await rests(at: "paused")
        regions.isPaused = false
        try await waitFor("complete", "complete")
        // Only what was on its way was asked for again.
        let asked = paths(try await TileServer.everything())
        XCTAssertEqual(Set(asked).count, 41)
        XCTAssertLessThanOrEqual(asked.count, 41 + 3 * 2)
    }

    private func rests(at state: String) async throws {
        XCTAssertEqual(states, [state, "waiting"])
        try await Task.sleep(for: .seconds(1.5))
        let before = try await TileServer.log().count
        try await Task.sleep(for: .seconds(2))
        let after = try await TileServer.log().count
        XCTAssertEqual(after, before)
        XCTAssertEqual(states, [state, "waiting"])
    }

    /// E07-REQ-19: nobody says that the network is there again when nobody has said that it was gone.
    func testALossOfTheNetworkThatNobodyNoticesStopsNothing() async throws {
        try await TileServer.setRule(.init(delay: 300))
        add(1, range(12, 1...12))
        try await eventually("some tiles") { shown[0].done >= 3 }
        isLost = true
        try await Task.sleep(for: .milliseconds(1500))
        isLost = false
        try await waitFor("complete")
        let asked = try await TileServer.log().count
        XCTAssertEqual(asked, 12)
    }

    /// E07-REQ-19, E07-REQ-20: what the phone's storage refuses for a while, and nobody says when it does no longer.
    func testTheDownloadGoesOnWhenTilesCanBeWrittenAgain() async throws {
        _ = await origins((1...2).map { id(12, $0) })
        var other: OpaquePointer?
        XCTAssertEqual(sqlite3_open(folder.appending(path: "map.db").path(percentEncoded: false), &other), SQLITE_OK)
        XCTAssertEqual(sqlite3_exec(other, "BEGIN IMMEDIATE", nil, nil, nil), SQLITE_OK)
        add(1, range(12, 1...6))
        try await waitFor("no storage")
        sqlite3_close(other)
        try await waitFor("complete")
        let asked = try await TileServer.log().count
        XCTAssertEqual(asked, 6)
    }

    /// E07-REQ-27: what is there of a region stays from the moment on that it is added, however long it waits.
    func testWhatIsThereOfAWaitingRegionStays() async throws {
        _ = await origins((1...3).map { id(12, $0) })
        isOnline = false
        add(1, range(13, 1...9))
        add(2, range(12, 1...2))
        try await waitFor("no network", "waiting")
        try await eventually("what is there") { shown[1].done == 2 }
        let isCleared = await tiles[.map]!.clear()
        XCTAssertTrue(isCleared)
        var there = await origins((1...3).map { id(12, $0) })
        XCTAssertEqual(there, [.storage, .storage, .network])
        regions.delete(2)
        try await Task.sleep(for: .seconds(1))
        let isClearedAgain = await tiles[.map]!.clear()
        XCTAssertTrue(isClearedAgain)
        there = await origins([id(12, 1)])
        XCTAssertEqual(there, [.network])
    }

    /// E07-REQ-19, E07-REQ-28: another start goes on with what is there, and a complete region stays one.
    func testAnotherStartGoesOn() async throws {
        add(1, range(13, 1...2))
        add(2, range(12, 1...20))
        try await eventually("some tiles") { shown[1].done >= 5 }
        // The first app is still there, but it does nothing any more.
        isOnline = false
        regions.look()
        try await waitFor("complete", "no network")
        try await Task.sleep(for: .seconds(1))
        let done = shown[1].done
        start()
        XCTAssertEqual(states, ["complete", "no network"], "At once")
        try await eventually("what is stored") { shown[1].done > 0 }
        XCTAssertEqual(shown[1].done, done)
        try await TileServer.reset()
        isOnline = true
        regions.look()
        try await waitFor("complete", "complete")
        let asked = try await TileServer.everything().count
        XCTAssertEqual(asked, 20 - done)
    }

    /// REG-7: a full phone may not have taken the last list. What a region on it needs stays, and the rest is like all others.
    func testTheTilesOfARegionThatTheListHasLostGoAtTheNextStart() async throws {
        add(1, range(12, 3...5))
        let before = try Data(contentsOf: list)
        add(2, range(12, 1...4), range(13, 1...2, of: .elevation))
        try await waitFor("complete", "complete")
        isOnline = false
        try await Task.sleep(for: .milliseconds(500))
        try before.write(to: list)
        start(limitBytes: 0)
        try await eventually("the end of the lost region") {
            let map = await there(id(12, 1), id(12, 2))
            let heights = await there(id(13, 1), id(13, 2), of: .elevation)
            return map + heights == [false, false, false, false]
        }
        let needed = await there(id(12, 3), id(12, 4), id(12, 5))
        XCTAssertEqual(needed, [true, true, true])
        try await TileServer.reset()
        isOnline = true
        regions.look()
        try await waitFor("complete")
        let asked = try await TileServer.everything().count
        XCTAssertEqual(asked, 0)
    }

    private func there(_ ids: TileId..., of server: TileSource = .map) async -> [Bool] {
        let store = TileStore(folder.appending(path: "\(server.rawValue).db"), limitBytes: 1 << 30)
        var there: [Bool] = []
        for id in ids { there.append(await store.has(id)) }
        return there
    }

    /// E07-REQ-28: when the phone loses the stored tiles, a complete region is one no longer.
    func testARegionWhoseTilesAreLostIsLoadedAgain() async throws {
        add(1, range(12, 1...4))
        try await waitFor("complete")
        isOnline = false
        try await Task.sleep(for: .milliseconds(500))
        for end in ["", "-wal", "-shm"] { try? FileManager.default.removeItem(at: folder.appending(path: "map.db\(end)")) }
        start()
        try await waitFor("no network")
        XCTAssertEqual(shown[0].done, 0)
        isOnline = true
        regions.look()
        try await waitFor("complete")
        let asked = try await TileServer.everything().count
        XCTAssertEqual(asked, 8)
    }

    /// E07-REQ-33, NETW-5: an old tile of a region is shown at once and renewed beside, however often it is asked for meanwhile.
    func testAnOldTileOfARegionIsShownAtOnceAndRenewed() async throws {
        try await TileServer.setRule(.init(headers: ["ETag": "\"a\"", "Cache-Control": "max-age=0"]))
        add(1, range(12, 1...3))
        try await waitFor("complete")
        try await TileServer.setRule(.init(delay: 2000, headers: ["ETag": "\"a\"", "Cache-Control": "max-age=600"]))
        let start = ContinuousClock.now
        let atOnce = origin(await get(id(12, 2)))
        XCTAssertEqual(atOnce, .storage)
        XCTAssertLessThan(ContinuousClock.now - start, .seconds(1))
        try await eventually("the request") { try await TileServer.log().count == 4 }
        let meanwhile = origin(await get(id(12, 2)))
        XCTAssertEqual(meanwhile, .storage)
        try await eventually("the renewal") { try await TileServer.log()[3].end != nil }
        let last = try await TileServer.log()[3]
        XCTAssertEqual([last.path, last.ifNoneMatch, last.status.map(String.init)], ["/12/2/1.png", "\"a\"", "304"])
        try await Task.sleep(for: .milliseconds(300))
        // It is fresh again.
        let fresh = origin(await get(id(12, 2)))
        XCTAssertEqual(fresh, .storage)
        try await Task.sleep(for: .seconds(1))
        let asked = try await TileServer.log().count
        XCTAssertEqual(asked, 4)
    }

    /// VIEW-6
    func testAStoredTileIsGivenWhateverItsAgeAndWithoutARequest() async throws {
        try await TileServer.setRule(.init(headers: ["Cache-Control": "max-age=0"]))
        _ = await get(id(16, 1))
        let (here, elsewhere) = (await stored(id(16, 1)), await stored(id(16, 2)))
        XCTAssertEqual(origin(here), .storage)
        guard case .unavailable = elsewhere else { return XCTFail("\(elsewhere)") }
        let asked = try await TileServer.everything().count
        XCTAssertEqual(asked, 1)
    }

    private func stored(_ id: TileId) async -> TileAnswer {
        await withCheckedContinuation { answer in tiles[.map]!.stored(id) { answer.resume(returning: $0) } }
    }
}
