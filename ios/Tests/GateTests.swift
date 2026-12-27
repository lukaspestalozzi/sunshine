import XCTest

@testable import Sunshine

/// The gate against the tests' own tile server, without the page.
@MainActor
final class GateTests: XCTestCase {
    private let folder = FileManager.default.temporaryDirectory.appending(path: "gate-tests")
    private let tile = TileId(z: 11, x: 1070, y: 721)
    private var isOnline = true
    private var store: TileStore!
    private var gate: Gate!

    override func setUp() async throws {
        // The app that carries the tests must ask for no tiles of its own.
        _ = try await emptyScreen()
        try? FileManager.default.removeItem(at: folder)
        try await TileServer.reset()
        isOnline = true
        store = newStore(.map)
        gate = newGate(.map, store)
    }

    private func newStore(_ server: Server) -> TileStore {
        TileStore(folder.appending(path: "\(server.rawValue).db"), limitBytes: 1 << 30)
    }

    private func newGate(_ server: Server, _ store: TileStore) -> Gate {
        Gate(userAgent: "Tests", server: server, store: store) { self.isOnline }
    }

    private func ask(_ id: TileId? = nil, _ gate: Gate? = nil) async -> TileAnswer {
        let (id, gate) = (id ?? tile, gate ?? self.gate!)
        return await withCheckedContinuation { answer in
            _ = gate.get(id) { answer.resume(returning: $0) }
        }
    }

    /// The tile's data, or a failure of the test.
    private func data(_ answer: TileAnswer, _ what: String = "", line: UInt = #line) -> Data? {
        guard case .tile(let data, _) = answer else {
            XCTFail("\(answer) \(what)", line: line)
            return nil
        }
        return data
    }

    private func assertFrom(_ expected: Origin, _ answer: TileAnswer, line: UInt = #line) {
        guard case .tile(_, expected) = answer else { return XCTFail("\(answer)", line: line) }
    }

    private func assertTile(_ expected: Data?, _ answer: TileAnswer, _ what: String = "", line: UInt = #line) {
        XCTAssertEqual(data(answer, what, line: line), expected, line: line)
    }

    private func assertUnavailable(_ answer: TileAnswer, _ what: String = "", line: UInt = #line) {
        guard case .unavailable = answer else { return XCTFail("\(answer) \(what)", line: line) }
    }

    private func assertNotPublished(_ answer: TileAnswer, line: UInt = #line) {
        guard case .notPublished = answer else { return XCTFail("\(answer)", line: line) }
    }

    /// NETW-4: the map's 20 and the elevation's 5 at the same time.
    func testEachServerHasItsOwnLimitAndADroppedRequestIsNeverSent() async throws {
        try await TileServer.setRule(.init(delay: 300))
        var answers = 0
        var requests: [Gate.Request] = []
        for gate in [gate!, newGate(.elevation, newStore(.elevation))] {
            for x in 0..<80 { requests.append(gate.get(TileId(z: 10, x: x, y: 1)) { _ in answers += 1 }) }
        }
        // The first ones are on their way, the last 20 of each still wait.
        try await Task.sleep(for: .milliseconds(150))
        for request in requests[60..<80] + requests[140..<160] { request.drop() }
        try await eventually("120 answers") { answers == 120 }
        for (log, type, limit) in [(try await TileServer.log(), "png", 20), (try await TileServer.elevationLog(), "webp", 5)] {
            XCTAssertEqual(Set(log.map(\.path)), Set((0..<60).map { "/10/\($0)/1.\(type)" }))
            let together = log.map { one in log.filter { $0.start <= one.start && $0.end! > one.start }.count }
            XCTAssertLessThanOrEqual(together.max()!, limit)
            XCTAssertGreaterThanOrEqual(together.max()!, limit / 2)
        }
        XCTAssertEqual(answers, 120)
    }

    /// NETW-9
    func testNothingIsSentWhileTheServerAsksForAPause() async throws {
        let elevation = newGate(.elevation, newStore(.elevation))
        try await TileServer.setRule(.init(path: "webp$", status: 503, retryAfter: "5"))
        assertUnavailable(await ask(TileId(z: 10, x: 1, y: 1), elevation))
        try await TileServer.setRule(.init(status: 200))
        var second: TileAnswer?
        _ = elevation.get(TileId(z: 10, x: 2, y: 2)) { second = $0 }
        _ = data(await ask(TileId(z: 10, x: 2, y: 2)))
        XCTAssertNil(second)
        try await eventually("the second answer") { second != nil }
        _ = data(second!)
        let log = try await TileServer.elevationLog()
        XCTAssertEqual(log.count, 2)
        XCTAssertGreaterThanOrEqual(log[1].start - log[0].start, 5000)
    }

    /// The server closes a connection that rests for more than 5 s. The next request must not fail on it.
    func testATileArrivesAfterARest() async throws {
        _ = data(await ask(TileId(z: 11, x: 1, y: 1)))
        try await Task.sleep(for: .seconds(8))
        _ = data(await ask(TileId(z: 11, x: 2, y: 1)))
    }

    /// NETW-6
    func testARequestFailsAfterItsTimeOfSilence() async throws {
        for (server, seconds) in [(Server.map, 10.0), (.elevation, 20)] {
            let gate = newGate(server, newStore(server))
            // The server answers, and so there is a connection to it.
            try await TileServer.reset()
            _ = data(await ask(TileId(z: 10, x: 1, y: 1), gate))
            try await TileServer.setRule(.init(delay: -1))
            let waited = await timeToFail(gate)
            XCTAssertTrue(waited >= .seconds(seconds - 0.1) && waited < .seconds(seconds + 4), "\(waited)")
        }
    }

    /// NETW-6: the elevation server has 20 s for its answer, but only 10 s for a connection. This gate has never heard
    /// of its server, and so there is no connection as far as it knows.
    func testARequestWithoutAConnectionFailsAfter10Seconds() async throws {
        try await TileServer.setRule(.init(delay: -1))
        let waited = await timeToFail(newGate(.elevation, newStore(.elevation)))
        XCTAssertTrue(waited >= .seconds(9.9) && waited < .seconds(14), "\(waited)")
    }

    private func timeToFail(_ gate: Gate) async -> Duration {
        let start = ContinuousClock.now
        assertUnavailable(await ask(TileId(z: 10, x: 2, y: 1), gate))
        return ContinuousClock.now - start
    }

    /// REG-1, NETW-5
    func testAFreshTileIsUsedWithoutARequest() async throws {
        let first = data(await ask())
        assertTile(first, await ask())
        // As after a restart of the app.
        assertTile(first, await ask(nil, newGate(.map, newStore(.map))))
        let log = try await TileServer.log()
        XCTAssertEqual(log.count, 1)
    }

    /// NETW-5: `max-age` less `Age`, else until `Expires`, else 7 days.
    func testTheServerSaysHowLongATileIsFresh() async throws {
        let day = 86_400.0
        let expires = "Sat, 01 Jan 2050 00:00:00 GMT"
        let cases: [([String: String], Date)] = [
            (["Cache-Control": "public, max-age=604800", "Age": "86400", "Expires": expires], Date(timeIntervalSinceNow: 6 * day)),
            (["Cache-Control": "max-age=60"], Date(timeIntervalSinceNow: 60)),
            (["Cache-Control": "public", "Expires": expires], Date(timeIntervalSince1970: 2_524_608_000)),
            (["Expires": "0"], .now),
            ([:], Date(timeIntervalSinceNow: 7 * day)),
            (["Cache-Control": "max-age=60", "Age": "3600"], Date(timeIntervalSinceNow: -3540)),
        ]
        for (x, (headers, expected)) in cases.enumerated() {
            try await TileServer.setRule(.init(headers: headers))
            let id = TileId(z: 11, x: x, y: 1)
            _ = await ask(id)
            let kept = await store.find(id)
            let freshUntil = try XCTUnwrap(kept?.freshUntil)
            XCTAssertEqual(freshUntil.timeIntervalSince1970, expected.timeIntervalSince1970, accuracy: 20, "\(headers)")
        }
    }

    /// NETW-5: a conditional request with the `ETag`, else with `Last-Modified`; 304 makes the tile fresh again.
    func testAnExpiredTileIsAskedForWithACondition() async throws {
        let date = "Fri, 25 Dec 2026 10:00:00 GMT"
        let cases: [([String: String], String?, String?)] = [
            (["ETag": "\"a\"", "Last-Modified": date], "\"a\"", nil), (["Last-Modified": date], nil, date), ([:], nil, nil),
        ]
        for (x, (validators, etag, lastModified)) in cases.enumerated() {
            let id = TileId(z: 11, x: x, y: 1)
            try await TileServer.reset()
            try await TileServer.setRule(.init(headers: validators.merging(["Cache-Control": "max-age=0"]) { $1 }))
            let first = data(await ask(id))
            try await TileServer.setRule(.init(headers: validators.merging(["Cache-Control": "max-age=600"]) { $1 }))
            for _ in 0..<2 { assertTile(first, await ask(id)) }
            let log = try await TileServer.log()
            XCTAssertEqual(log.map(\.status), [200, validators.isEmpty ? 200 : 304], "\(validators)")
            XCTAssertEqual(log.map(\.ifNoneMatch), [nil, etag])
            XCTAssertEqual(log.map(\.ifModifiedSince), [nil, lastModified])
        }
    }

    /// E02-REQ-24: a tile that the server only confirms needed a request, one that is used in place of an answer didn't.
    func testATileSaysWhereItCameFrom() async throws {
        assertFrom(.network, await ask())
        assertFrom(.storage, await ask())
        let old = TileId(z: 11, x: 1, y: 1)
        try await TileServer.setRule(.init(headers: ["ETag": "\"a\"", "Cache-Control": "max-age=0"]))
        for _ in 0..<2 { assertFrom(.network, await ask(old)) }
        let log = try await TileServer.log()
        XCTAssertEqual(log.map(\.status), [200, 200, 304])
        try await TileServer.setRule(.init(status: 500))
        assertFrom(.storage, await ask(old))
        isOnline = false
        assertFrom(.storage, await ask(old))
        let all = try await TileServer.log()
        XCTAssertEqual(all.count, 4)
    }

    /// E02-REQ-19, E02-REQ-20
    func testTheKeptTilesCanBeLimitedAndClearedWithoutARequest() async throws {
        _ = await ask()
        gate.limitKept(0)
        // Nobody hears when that is done.
        try await eventually("the lower limit") { await store.find(tile) == nil }
        assertFrom(.network, await ask())
        gate.limitKept(1 << 30)
        let isCleared = await gate.clearKept()
        XCTAssertTrue(isCleared)
        let log = try await TileServer.log()
        XCTAssertEqual(log.count, 2)
        assertFrom(.network, await ask())
        assertFrom(.storage, await ask())
    }

    /// INV-4
    func testALowerLimitAndClearingChangeNothingForTheRequestsOnTheirWay() async throws {
        try await TileServer.setRule(.init(delay: 300))
        var answers: [TileAnswer] = []
        for x in 0..<60 { _ = gate.get(TileId(z: 12, x: x, y: 1)) { answers.append($0) } }
        try await Task.sleep(for: .milliseconds(400))
        gate.limitKept(1000)
        let isCleared = await gate.clearKept()
        XCTAssertTrue(isCleared)
        try await eventually("60 answers") { answers.count == 60 }
        for answer in answers { assertFrom(.network, answer) }
        let log = try await TileServer.log()
        XCTAssertEqual(log.map(\.path).sorted(), (0..<60).map { "/12/\($0)/1.png" }.sorted())
        let together = log.map { one in log.filter { $0.start <= one.start && $0.end! > one.start }.count }
        XCTAssertLessThanOrEqual(together.max()!, 20)
    }

    /// E02-REQ-29: at a start the app knows the limit by itself, before the page has said anything.
    func testTheChosenLimitHoldsFromTheStart() async {
        Kept.tilesLimit.text = "0"
        defer { Kept.tilesLimit.text = nil }
        let gate = (UIApplication.shared.delegate as! AppDelegate).newGates(in: folder)[.map]!
        // A single tile always has room.
        for (x, origin) in [(1, Origin.network), (1, .storage), (2, .network), (1, .network)] {
            assertFrom(origin, await ask(TileId(z: 11, x: x, y: 1), gate))
        }
    }

    func testAChangedTileReplacesTheKeptOne() async throws {
        try await TileServer.setRule(.init(headers: ["ETag": "\"a\"", "Cache-Control": "max-age=0"]))
        let first = data(await ask())
        try await TileServer.setRule(.init(headers: ["ETag": "\"b\"", "Cache-Control": "max-age=600"], body: "/11/5/5.png"))
        let second = data(await ask())
        XCTAssertNotEqual(first, second)
        assertTile(second, await ask())
        let log = try await TileServer.log()
        XCTAssertEqual(log.map(\.status), [200, 200])
    }

    /// REG-1, TERR-2
    func testATileThatIsNotPublishedIsKeptAsSuch() async throws {
        try await TileServer.setRule(.init(status: 404))
        assertNotPublished(await ask())
        try await TileServer.setRule(.init(status: 200))
        assertNotPublished(await ask())
        let log = try await TileServer.log()
        XCTAssertEqual(log.count, 1)
    }

    /// NETW-6: on a failure the kept tile is used whatever its age, else the tile is unavailable.
    func testAFailureKeepsNothingAndUsesTheKeptTile() async throws {
        let failures: [TileServer.Rule] = [
            .init(status: 500), .init(status: 403), .init(body: "no picture"), .init(body: "half a picture"), .init(delay: -1),
        ]
        for failure in failures {
            try await TileServer.setRule(failure)
            assertUnavailable(await ask(TileId(z: 11, x: 1, y: 1)), "\(failure)")
        }
        try await TileServer.setRule(.init(headers: ["Cache-Control": "max-age=0"]))
        let kept = data(await ask())
        for failure in failures {
            try await TileServer.setRule(failure)
            assertTile(kept, await ask(), "\(failure)")
        }
        let log = try await TileServer.log()
        XCTAssertEqual(log.count, 11)
    }

    /// NETW-6: the heights' pictures say their length.
    func testAPictureThatWasCutOffIsNone() {
        let picture = Data("RIFF".utf8) + Data([8, 1, 0, 0]) + Data("WEBP".utf8) + Data(count: 260)
        XCTAssertTrue(Server.elevation.isPicture(picture))
        XCTAssertFalse(Server.elevation.isPicture(picture.dropLast()))
    }

    /// E01-REQ-24
    func testOfflineAKeptTileOfAnyAgeIsUsedWithoutARequest() async throws {
        try await TileServer.setRule(.init(headers: ["Cache-Control": "max-age=0"]))
        let kept = data(await ask())
        isOnline = false
        assertTile(kept, await ask())
        let offline = try await TileServer.log()
        XCTAssertEqual(offline.count, 1)
        isOnline = true
        _ = await ask()
        let online = try await TileServer.log()
        XCTAssertEqual(online.count, 2)
    }
}
