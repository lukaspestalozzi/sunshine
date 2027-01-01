import XCTest

@testable import Sunshine

/// The gate and the kept tiles against the tests' own tile server, without the page.
@MainActor
final class GateTests: XCTestCase {
    private let folder = FileManager.default.temporaryDirectory.appending(path: "gate-tests")
    private let tile = TileId(z: 11, x: 1070, y: 721)
    private var isOnline = true
    private var store: TileStore!
    private var tiles: KeptTiles!
    private let photon = Photon(userAgent: "Tests")

    override func setUp() async throws {
        // The app that carries the tests must ask for no tiles of its own.
        _ = try await emptyScreen()
        try? FileManager.default.removeItem(at: folder)
        try await TileServer.reset()
        isOnline = true
        store = newStore(.map)
        tiles = newTiles(.map, store)
    }

    private func newStore(_ source: TileSource) -> TileStore {
        TileStore(folder.appending(path: "\(source.rawValue).db"), limitBytes: 1 << 30)
    }

    private func newTiles(_ source: TileSource, _ store: TileStore, at gate: Gate? = nil) -> KeptTiles {
        let gate = gate ?? Gate(userAgent: "Tests", limits: source.server.limits)
        return KeptTiles(gate, source: source, store: store) { self.isOnline }
    }

    private func ask(_ id: TileId? = nil, _ tiles: KeptTiles? = nil) async -> TileAnswer {
        let (id, tiles) = (id ?? tile, tiles ?? self.tiles!)
        return await withCheckedContinuation { answer in
            _ = tiles.get(id) { answer.resume(returning: $0) }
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

    /// NETW-4: OpenTopoMap's 20, swisstopo's 20 and the elevation's 5 at the same time.
    func testEachServerHasItsOwnLimitAndADroppedRequestIsNeverSent() async throws {
        try await TileServer.setRule(.init(delay: 300))
        var answers = 0
        var requests: [Gate.Request] = []
        let gates = Dictionary(uniqueKeysWithValues: Server.allCases.map { ($0, Gate(userAgent: "Tests", limits: $0.limits)) })
        for source in TileSource.allCases {
            let tiles = newTiles(source, newStore(source), at: gates[source.server])
            for x in 0..<80 { requests.append(tiles.get(TileId(z: 10, x: x, y: 1)) { _ in answers += 1 }) }
        }
        // The first ones are on their way, the last 20 of each still wait.
        try await Task.sleep(for: .milliseconds(150))
        for first in stride(from: 60, to: 320, by: 80) { for request in requests[first..<(first + 20)] { request.drop() } }
        try await eventually("240 answers") { answers == 240 }
        for (log, types, limit) in [
            (try await TileServer.log(), ["/10/*/1.png"], 20), (try await TileServer.elevationLog(), ["/10/*/1.webp"], 5),
            (try await TileServer.swisstopoLog(), ["/10/*/1.jpeg", "/routes/10/*/1.png"], 20),
        ] {
            let all = types.flatMap { type in (0..<60).map { type.replacingOccurrences(of: "*", with: "\($0)") } }
            XCTAssertEqual(log.map(\.path).sorted(), all.sorted())
            let together = log.map { one in log.filter { $0.start <= one.start && $0.end! > one.start }.count }
            XCTAssertLessThanOrEqual(together.max()!, limit)
            XCTAssertGreaterThanOrEqual(together.max()!, limit / 2)
        }
        XCTAssertEqual(answers, 240)
    }

    /// NETW-4: at most 4 in any 2 s, whenever they are asked for. One that is dropped while it waits is never sent.
    func testTheRateHoldsInAnyTimeOfItsLength() async throws {
        let gate = Gate(userAgent: "Tests", limits: Limits(inProgress: 20, timeout: .seconds(10), rate: Rate(count: 4, time: .seconds(2))))
        let start = ContinuousClock.now
        var answers: [Int: Duration] = [:]
        func send(_ x: Int) -> Gate.Request {
            let request = Gate.Request(at: gate)
            request.send(URLRequest(url: TileSource.winter.address(of: TileId(z: 12, x: x, y: 1)))) { _ in answers[x] = .now - start }
            return request
        }
        _ = send(1)
        // A time that began with the first one would be over while the next three are still counted.
        try await Task.sleep(for: .seconds(1))
        let later = ContinuousClock.now - start
        let requests = (2...10).map(send)
        try await eventually("the first four") { answers.count >= 4 }
        requests[3].drop()
        try await eventually("the others") { answers.count >= 9 }
        let log = try await TileServer.winterLog()
        XCTAssertEqual(log.map(\.path).sorted(), [1, 10, 2, 3, 4, 6, 7, 8, 9].map { "/12/\($0)/1.jpeg" })
        // The phone's own clock: none can have begun after its answer.
        let waited = answers.sorted { $0.key < $1.key }.map(\.value)
        let two = Duration.seconds(2)
        let earliest = [.zero, later, later, later, two, later + two, later + two, later + two, two * 2]
        XCTAssertTrue(zip(waited, earliest).allSatisfy { $0 >= $1 }, "\(waited)")
    }

    /// E09-REQ-14: what swisstopo allows is 1200 a minute, and renewals come on top.
    func testTheWinterMapHasALimitForEachMinute() async {
        let limits = Server.swisstopo.limits
        XCTAssertEqual([limits.inProgress, limits.rate?.count], [20, 900])
        XCTAssertEqual(limits.rate?.time, .seconds(60))
    }

    /// NETW-4: without a network, the repeats use up nothing of the rate.
    func testARequestWithoutAConnectionDoesNotCountForTheRate() async throws {
        let gate = Gate(userAgent: "Tests", limits: Limits(inProgress: 20, timeout: .seconds(10), rate: Rate(count: 2, time: .seconds(60))))
        for _ in 0..<5 {
            let failure = await withCheckedContinuation { done in
                // Nothing listens there.
                Gate.Request(at: gate).send(URLRequest(url: URL(string: "http://127.0.0.1:1/")!)) { done.resume(returning: $0 == nil) }
            }
            XCTAssertTrue(failure)
        }
        let start = ContinuousClock.now
        for x in 1...2 {
            let said = await answer(to: Gate.Request(at: gate), for: x)
            XCTAssertEqual(said?.response.statusCode, 200)
        }
        XCTAssertLessThan(.now - start, .seconds(20))
    }

    /// STATE-2: the gate says when its rate has held a request back for 2 s, and when it does no more.
    func testTheGateSaysWhenItsRateSlowsTheMapDown() async throws {
        let gate = Gate(userAgent: "Tests", limits: Limits(inProgress: 20, timeout: .seconds(10), rate: Rate(count: 1, time: .seconds(5))))
        let start = ContinuousClock.now
        var told: [(isSlowed: Bool, at: Duration)] = []
        gate.slowedChanged = { told.append((gate.isSlowed, .now - start)) }
        let requests = (1...3).map { x in
            let request = Gate.Request(at: gate)
            if x < 3 { request.send(URLRequest(url: TileSource.winter.address(of: TileId(z: 12, x: x, y: 1)))) { _ in } }
            return request
        }
        try await eventually("the end of the wait") { told.count == 2 }
        XCTAssertEqual(told.map(\.isSlowed), [true, false])
        XCTAssertTrue(told[0].at >= .seconds(2) && told[0].at < .seconds(5), "\(told)")
        XCTAssertGreaterThanOrEqual(told[1].at, .seconds(5))
        // One that nobody needs any more isn't held back.
        requests[2].send(URLRequest(url: TileSource.winter.address(of: TileId(z: 12, x: 3, y: 1)))) { _ in }
        try await eventually("the next wait") { told.count == 3 }
        requests[2].drop()
        XCTAssertEqual(told.map(\.isSlowed), [true, false, true, false])
    }

    /// STATE-2: not for the number of requests in progress, nor for a pause of the server.
    func testOnlyTheRateSlowsTheMapDown() async throws {
        let limits = Limits(inProgress: 1, timeout: .seconds(10), rate: Rate(count: 900, time: .seconds(60)))
        let crowded = Gate(userAgent: "Tests", limits: limits)
        let paused = Gate(userAgent: "Tests", limits: limits)
        var told = 0
        for gate in [crowded, paused] { gate.slowedChanged = { told += 1 } }
        try await TileServer.setRule(.init(status: 503, retryAfter: "30"))
        let refusal = await answer(to: Gate.Request(at: paused), for: 1)
        XCTAssertEqual(refusal?.response.statusCode, 503)
        try await TileServer.setRule(.init(delay: 5000))
        let requests = [(crowded, 2), (crowded, 3), (paused, 4)].map { gate, x in
            let request = Gate.Request(at: gate)
            request.send(URLRequest(url: TileSource.winter.address(of: TileId(z: 12, x: x, y: 1)))) { _ in }
            return request
        }
        try await Task.sleep(for: .seconds(3))
        XCTAssertEqual(told, 0)
        // From the last one on, so that none of them reaches the server during the next test.
        for request in requests.reversed() { request.drop() }
    }

    /// NETW-4, NETW-9: the longer of both waits counts.
    func testTheRateAndAPauseHoldTogether() async throws {
        let gate = Gate(userAgent: "Tests", limits: Limits(inProgress: 20, timeout: .seconds(10), rate: Rate(count: 1, time: .seconds(1))))
        try await TileServer.setRule(.init(status: 429, retryAfter: "3"))
        let refusal = await answer(to: Gate.Request(at: gate), for: 1)
        XCTAssertEqual(refusal?.response.statusCode, 429)
        try await TileServer.setRule(.init())
        for x in 2...3 { _ = await answer(to: Gate.Request(at: gate), for: x) }
        let starts = try await TileServer.log().map(\.start)
        XCTAssertEqual(starts.count, 3)
        XCTAssertGreaterThanOrEqual(starts[1] - starts[0], 2900)
        XCTAssertGreaterThanOrEqual(starts[2] - starts[1], 700)
    }

    /// A long walk over the map must not fill the memory with the tiles of every place.
    func testNothingHoldsARequestAfterItsAnswerOrItsDrop() async throws {
        weak var answered: Gate.Request?
        weak var dropped: Gate.Request?
        weak var waiting: Gate.Request?
        await withCheckedContinuation { done in
            answered = tiles.get(tile) { _ in done.resume() }
        }
        try await TileServer.setRule(.init(delay: 1000))
        do {
            let requests = (0..<30).map { tiles.get(TileId(z: 10, x: $0, y: 1)) { _ in } }
            (dropped, waiting) = (requests[0], requests[29])
            try await eventually("the requests") { try await TileServer.log().count == 21 }
            for request in requests { request.drop() }
        }
        try await eventually("no request in memory") { answered == nil && dropped == nil && waiting == nil }
    }

    /// NETW-9
    func testNothingIsSentWhileTheServerAsksForAPause() async throws {
        let elevation = newTiles(.elevation, newStore(.elevation))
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

    /// NETW-9: the server may ask for a pause while a download looks into the store.
    func testADownloadThatWasBegunBeforeAPauseIsNotSentInIt() async throws {
        let gate = Gate(userAgent: "Tests", limits: Server.openTopoMap.limits)
        let download = gate.requestOfDownload()
        try await TileServer.setRule(.init(status: 429, retryAfter: "5"))
        let refusal = await answer(to: Gate.Request(at: gate), for: 1)
        XCTAssertEqual(refusal?.response.statusCode, 429)
        let second = await answer(to: download, for: 2)
        XCTAssertNil(second)
        let sent = try await TileServer.log().count
        XCTAssertEqual(sent, 1)
    }

    /// NETW-4: the requests of a download are sent far enough apart, however long the store takes.
    func testASlowStoreBringsNoRequestsOfADownloadCloserTogether() async throws {
        let gate = Gate(userAgent: "Tests", limits: Server.openTopoMap.limits)
        var begun = 0
        gate.beginDownload.append {
            if begun == 8 { return false }
            begun += 1
            let (number, request) = (begun, gate.requestOfDownload())
            Task {
                if number % 2 == 1 { try? await Task.sleep(for: .milliseconds(300)) }
                _ = await self.answer(to: request, for: number)
                gate.download()
            }
            return true
        }
        gate.download()
        try await eventually("all of them") { try await TileServer.log().count == 8 }
        let starts = try await TileServer.log().map(\.start)
        XCTAssertTrue(zip(starts, starts.dropFirst()).allSatisfy { $1 - $0 >= 150 }, "\(starts)")
    }

    private func answer(to request: Gate.Request, for x: Int) async -> Answer? {
        await withCheckedContinuation { answer in
            request.send(URLRequest(url: TileSource.map.address(of: TileId(z: 11, x: x, y: 1)))) { answer.resume(returning: $0) }
        }
    }

    /// The server closes a connection that rests for more than 5 s. The next request must not fail on it.
    func testATileArrivesAfterARest() async throws {
        _ = data(await ask(TileId(z: 11, x: 1, y: 1)))
        try await Task.sleep(for: .seconds(8))
        _ = data(await ask(TileId(z: 11, x: 2, y: 1)))
    }

    /// NETW-6
    func testARequestFailsAfterItsTimeOfSilence() async throws {
        for (server, seconds) in [(TileSource.map, 10.0), (.elevation, 20)] {
            let tiles = newTiles(server, newStore(server))
            // The server answers, and so there is a connection to it.
            try await TileServer.reset()
            _ = data(await ask(TileId(z: 10, x: 1, y: 1), tiles))
            try await TileServer.setRule(.init(delay: -1))
            let waited = await timeToFail(tiles)
            XCTAssertTrue(waited >= .seconds(seconds - 0.1) && waited < .seconds(seconds + 4), "\(waited)")
        }
    }

    /// NETW-6: the elevation server has 20 s for its answer, but only 10 s for a connection. This gate has never heard
    /// of its server, and so there is no connection as far as it knows.
    func testARequestWithoutAConnectionFailsAfter10Seconds() async throws {
        try await TileServer.setRule(.init(delay: -1))
        let waited = await timeToFail(newTiles(.elevation, newStore(.elevation)))
        XCTAssertTrue(waited >= .seconds(9.9) && waited < .seconds(14), "\(waited)")
    }

    private func timeToFail(_ tiles: KeptTiles) async -> Duration {
        let start = ContinuousClock.now
        assertUnavailable(await ask(TileId(z: 10, x: 2, y: 1), tiles))
        return ContinuousClock.now - start
    }

    /// NETW-6: iOS ends the connections of an app that it suspends. A test can't suspend its app, so a silent server ends them.
    func testARequestThatFailsInTheBackgroundIsSentAgainAfterTheReturn() async throws {
        try await TileServer.setRule(.init(delay: -1))
        var answers: [Int: TileAnswer] = [:]
        func get(_ x: Int) -> Gate.Request { tiles.get(TileId(z: 11, x: x, y: 1)) { answers[x] = $0 } }
        _ = get(1)
        let dropped = get(2)
        try await eventually("two requests") { try await TileServer.log().count == 2 }
        tiles.gate.goToBackground()
        _ = get(3)
        try await eventually("the third request") { try await TileServer.log().count == 3 }
        try await TileServer.setRule(.init())
        try await eventually("their end") { try await TileServer.log().allSatisfy { $0.end != nil } }
        try await Task.sleep(for: .seconds(1))
        XCTAssertEqual(answers.count, 0)
        let meanwhile = try await TileServer.log().count
        XCTAssertEqual(meanwhile, 3, "Nothing is sent again in the background")
        dropped.drop()
        tiles.gate.comeToFront()
        try await eventually("two answers") { answers.count == 2 }
        for x in [1, 3] { assertFrom(.network, try XCTUnwrap(answers[x])) }
        let paths = try await TileServer.log().map(\.path)
        XCTAssertEqual(paths.sorted(), [1, 1, 2, 3, 3].map { "/11/\($0)/1.png" })
    }

    /// NETW-6: iOS may say only after the return that a request has failed. The second one has its whole time, and is the last.
    func testARequestOfTheBackgroundThatFailsAfterTheReturnIsSentAgainOnce() async throws {
        try await TileServer.setRule(.init(delay: -1))
        var answer: TileAnswer?
        _ = tiles.get(tile) { answer = $0 }
        try await eventually("the request") { try await TileServer.log().count == 1 }
        tiles.gate.goToBackground()
        tiles.gate.comeToFront()
        try await eventually("the second request") { try await TileServer.log().count == 2 }
        XCTAssertNil(answer)
        try await eventually("the failure") { answer != nil }
        assertUnavailable(answer!)
        try await Task.sleep(for: .seconds(1))
        let log = try await TileServer.log()
        XCTAssertEqual(log.count, 2)
        let last = try XCTUnwrap(log.last)
        XCTAssertGreaterThanOrEqual(try XCTUnwrap(last.end) - last.start, 9500)
    }

    /// REG-1, NETW-5
    func testAFreshTileIsUsedWithoutARequest() async throws {
        let first = data(await ask())
        assertTile(first, await ask())
        // As after a restart of the app.
        assertTile(first, await ask(nil, newTiles(.map, newStore(.map))))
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

    /// NETW-5: a tile of swisstopo is fresh for 7 days, whatever the server says. After that it is shown at once, and renewed
    /// beside everything else, those of both kinds within the limits of one server.
    func testATileOfSwisstopoIsFreshFor7Days() async throws {
        let gate = Gate(userAgent: "Tests", limits: Server.swisstopo.limits)
        let kinds = [TileSource.winter, .routes].map { kind in
            let store = newStore(kind)
            return (store: store, tiles: newTiles(kind, store, at: gate))
        }
        /// Of the one that is over first.
        func daysLeft() async -> Double {
            var all: [Double] = []
            for (store, _) in kinds { all.append((await store.find(tile)?.freshUntil.timeIntervalSinceNow ?? 0) / 86_400) }
            return all.min()!
        }
        // What its server often says: the answer is older than it may be.
        let headers = ["ETag": "\"a\"", "Cache-Control": "max-age=3600", "Age": "9000"]
        try await TileServer.setRule(.init(headers: headers))
        var pictures: [Data?] = []
        for (_, tiles) in kinds { pictures.append(data(await ask(nil, tiles))) }
        let fresh = await daysLeft()
        XCTAssertEqual(fresh, 7, accuracy: 0.01)
        for (_, tiles) in kinds { assertFrom(.storage, await ask(nil, tiles)) }
        let first = try await TileServer.everything().count
        XCTAssertEqual(first, 2)

        try await TileServer.reset()
        for (kind, picture) in zip(kinds, pictures) {
            await kind.store.keep(tile, KeptTile(data: picture, freshUntil: .now - 1, etag: "\"a\"", lastModified: nil))
        }
        try await TileServer.setRule(.init(delay: 1000, headers: headers))
        for (_, tiles) in kinds { assertFrom(.storage, await ask(nil, tiles)) }
        for _ in 0..<100 {
            if await daysLeft() > 6 { break }
            try await Task.sleep(for: .milliseconds(100))
        }
        let renewed = await daysLeft()
        XCTAssertEqual(renewed, 7, accuracy: 0.01)
        let log = try await TileServer.everything()
        XCTAssertEqual(log.map(\.status), [304, 304])
        XCTAssertEqual(log.map(\.ifNoneMatch), ["\"a\"", "\"a\""])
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
        tiles.limit(0)
        // Nobody hears when that is done.
        try await eventually("the lower limit") { await store.find(tile) == nil }
        assertFrom(.network, await ask())
        tiles.limit(1 << 30)
        let isCleared = await tiles.clear()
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
        for x in 0..<60 { _ = tiles.get(TileId(z: 12, x: x, y: 1)) { answers.append($0) } }
        try await Task.sleep(for: .milliseconds(400))
        tiles.limit(1000)
        let isCleared = await tiles.clear()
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
        let tiles = Services(in: folder, internet: Internet(), scheduler: MadeUpScheduler()).tiles[.map]!
        // A single tile always has room.
        for (x, origin) in [(1, Origin.network), (1, .storage), (2, .network), (1, .network)] {
            assertFrom(origin, await ask(TileId(z: 11, x: x, y: 1), tiles))
        }
    }

    /// REG-7: each kind has the limit for itself.
    func testNoKindTakesRoomFromTheOthers() async {
        Kept.tilesLimit.text = "0"
        defer { Kept.tilesLimit.text = nil }
        let services = Services(in: folder, internet: Internet(), scheduler: MadeUpScheduler())
        func assertFrom(_ origin: Origin, _ source: TileSource, _ x: Int, line: UInt = #line) async {
            self.assertFrom(origin, await ask(TileId(z: 11, x: x, y: 1), services.tiles[source]!), line: line)
        }
        // A single tile always has room.
        for origin in [Origin.network, .storage] { for source in TileSource.allCases { await assertFrom(origin, source, 1) } }
        for x in [2, 1] { await assertFrom(.network, .routes, x) }
        for source in TileSource.allCases where source != .routes { await assertFrom(.storage, source, 1) }
        // Both kinds of swisstopo share its limits.
        for source in [TileSource.winter, .routes] { XCTAssertTrue(services.tiles[source]!.gate === services.swisstopo) }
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
        XCTAssertTrue(TileSource.elevation.isPicture(picture))
        XCTAssertFalse(TileSource.elevation.isPicture(picture.dropLast()))
    }

    /// NETW-6, KEEP-2: a picture of the winter map goes to its end mark, and one that doesn't is not kept.
    func testOnlyAWholeJPEGIsATileOfTheWinterMap() async throws {
        let winter = newTiles(.winter, newStore(.winter))
        for failure in ["no picture", "half a picture"] {
            try await TileServer.setRule(.init(body: failure))
            assertUnavailable(await ask(tile, winter), failure)
        }
        try await TileServer.setRule(.init())
        let first = data(await ask(tile, winter))
        let whole = try XCTUnwrap(first)
        assertFrom(.storage, await ask(tile, winter))
        XCTAssertTrue(TileSource.winter.isPicture(whole))
        for cut in [whole.dropLast(), whole.dropLast(2), whole.prefix(3), whole.dropFirst(), Data()] {
            XCTAssertFalse(TileSource.winter.isPicture(cut), "\(cut.count) of \(whole.count)")
        }
        let png = data(await ask())
        XCTAssertFalse(TileSource.winter.isPicture(try XCTUnwrap(png)))
        XCTAssertFalse(TileSource.map.isPicture(whole))
        let paths = try await TileServer.winterLog().map(\.path)
        XCTAssertEqual(paths, Array(repeating: "/11/1070/721.jpeg", count: 3))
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

    private func question(_ text: String) -> String { "q=\(text)&lat=46.6&lon=8.0&limit=10&lang=default" }

    /// What Photon gives for a text, or nothing.
    private func search(_ text: String) async -> String? {
        await withCheckedContinuation { answer in
            _ = photon.get(question(text)) { answer.resume(returning: $0.map { String(decoding: $0, as: UTF8.self) }) }
        }
    }

    /// E05-REQ-34, NETW-2
    func testASearchSendsTheQuestionAsItIs() async throws {
        let text = await search("lauteraar%20roth")
        XCTAssertEqual(text?.contains("Lauteraar Rothörner"), true)
        let log = try await TileServer.everything()
        XCTAssertEqual(log.map(\.path), ["/api/?\(question("lauteraar%20roth"))"])
        XCTAssertEqual(log.first?.userAgent, "Tests")
    }

    /// E05-REQ-09, E05-REQ-35, NETW-4: one at a time, and none that was dropped while it waited.
    func testSearchesGoOneByOne() async throws {
        try await TileServer.setRule(.init(delay: 1000))
        var answers = 0
        let requests = "abcdef".map { photon.get(question(String($0))) { _ in answers += 1 } }
        try await eventually("the first request") { try await !TileServer.everything().isEmpty }
        requests[0].drop()
        requests[2].drop()
        try await eventually("four answers") { answers == 4 }
        let log = try await TileServer.everything()
        XCTAssertEqual(log.compactMap { $0.path.split(separator: "=")[1].first }.map(String.init).joined(), "abdef")
        for (one, next) in zip(log, log.dropFirst()) { XCTAssertGreaterThanOrEqual(next.start, try XCTUnwrap(one.end) - 1) }
    }

    /// E05-REQ-35, NETW-6: for a search, everything but a whole answer is a failure.
    func testASearchWithoutAWholeAnswerFails() async throws {
        for status in [404, 500, 302] {
            try await TileServer.setRule(.init(status: status))
            let text = await search("lau")
            XCTAssertNil(text, "\(status)")
        }
        try await TileServer.setRule(.init())
        // One space a second: it is never silent, but never whole.
        let start = ContinuousClock.now
        let text = await search("slow")
        XCTAssertNil(text)
        let waited = ContinuousClock.now - start
        XCTAssertTrue((.milliseconds(9900)...(.seconds(14))).contains(waited), "\(waited)")
    }

    /// E05-REQ-35, NETW-9
    func testASearchWaitsForTheEndOfThePauseThatPhotonAsksFor() async throws {
        let rules: [(TileServer.Rule, Double)] = [
            (.init(status: 429, retryAfter: "3"), 3000), (.init(status: 503, retryAfter: "2"), 2000),
            (.init(status: 429), 5000), (.init(status: 503), 0),
        ]
        for (rule, least) in rules {
            try await TileServer.reset()
            try await TileServer.setRule(rule)
            let first = await search("lau")
            XCTAssertNil(first, "\(rule)")
            try await TileServer.setRule(.init())
            let second = await search("lau")
            XCTAssertNotNil(second, "\(rule)")
            let log = try await TileServer.everything()
            let waited = try log[1].start - XCTUnwrap(log[0].end)
            XCTAssertTrue((least - 100...least + 2500).contains(waited), "\(rule): \(waited)")
        }
    }
}
