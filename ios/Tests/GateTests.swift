import XCTest

@testable import Sunshine

/// The gate against the tests' own tile server.
@MainActor
final class GateTests: XCTestCase {
    override func setUp() async throws {
        // The app that carries the tests must ask for no tiles of its own.
        _ = try await emptyScreen()
        try await TileServer.reset()
    }

    private func get(_ x: Int, _ y: Int, from server: Server = .map, answer: @escaping (TileAnswer) -> Void) -> Gate.Request {
        server.gate.get(server.tile(z: 10, x: x, y: y), answer: answer)
    }

    /// NETW-4: the map's 20 and the elevation's 5 at the same time.
    func testEachServerHasItsOwnLimitAndADroppedRequestIsNeverSent() async throws {
        try await TileServer.setRule(.init(delay: 300))
        var answers = 0
        var requests: [Gate.Request] = []
        for server in [Server.map, .elevation] {
            for x in 0..<80 { requests.append(get(x, 1, from: server) { _ in answers += 1 }) }
            // The first ones are on their way, the last 20 still wait.
            for request in requests.suffix(20) { request.drop() }
        }
        try await eventually("120 answers") { answers == 120 }
        for (log, type, limit) in [(try await TileServer.log(), "png", 20), (try await TileServer.elevationLog(), "webp", 5)] {
            XCTAssertEqual(Set(log.map(\.path)), Set((0..<60).map { "/10/\($0)/1.\(type)" }))
            let together = log.map { one in log.filter { $0.start <= one.start && $0.end! > one.start }.count }
            XCTAssertLessThanOrEqual(together.max()!, limit)
            XCTAssertGreaterThanOrEqual(together.max()!, limit / 2)
        }
    }

    /// NETW-9
    func testNothingIsSentWhileTheServerAsksForAPause() async throws {
        try await TileServer.setRule(.init(path: "webp$", status: 503, retryAfter: "5"))
        var first: TileAnswer?
        _ = get(1, 1, from: .elevation) { first = $0 }
        try await eventually("the first answer") { first != nil }
        guard case .unavailable = first else { return XCTFail("\(first!)") }
        try await TileServer.setRule(.init(status: 200))
        var second: TileAnswer?
        var map: TileAnswer?
        _ = get(2, 2, from: .elevation) { second = $0 }
        _ = get(2, 2) { map = $0 }
        try await eventually("the map tile") { map != nil }
        guard case .tile = map else { return XCTFail("\(map!)") }
        XCTAssertNil(second)
        try await eventually("the second answer") { second != nil }
        guard case .tile = second else { return XCTFail("\(second!)") }
        let log = try await TileServer.elevationLog()
        XCTAssertEqual(log.count, 2)
        XCTAssertGreaterThanOrEqual(log[1].start - log[0].start, 5000)
    }

    /// The server closes a connection that rests for more than 5 s. The next request must not fail on it.
    func testATileArrivesAfterARest() async throws {
        for x in 1...2 {
            var answer: TileAnswer?
            _ = get(x, 1) { answer = $0 }
            try await eventually("tile \(x)") { answer != nil }
            guard case .tile = answer else { return XCTFail("\(answer!)") }
            if x == 1 { try await Task.sleep(for: .seconds(8)) }
        }
    }

    /// NETW-6
    func testARequestFailsAfterItsTimeOfSilence() async throws {
        for (server, seconds) in [(Server.map, 10.0), (.elevation, 20)] {
            // The server answers, and so there is a connection to it.
            try await TileServer.reset()
            var first: TileAnswer?
            _ = get(1, 1, from: server) { first = $0 }
            try await eventually("the first answer") { first != nil }
            try await TileServer.setRule(.init(delay: -1))
            let waited = try await timeToFail { self.get(2, 1, from: server, answer: $0) }
            XCTAssertTrue(waited >= .seconds(seconds - 0.1) && waited < .seconds(seconds + 4), "\(waited)")
        }
    }

    /// NETW-6: the elevation server has 20 s for its answer, but only 10 s for a connection. This gate has never heard
    /// of its server, and so there is no connection as far as it knows.
    func testARequestWithoutAConnectionFailsAfter10Seconds() async throws {
        try await TileServer.setRule(.init(delay: -1))
        let gate = Gate(userAgent: "Sunshine", limits: Limits(inProgress: 5, silence: .seconds(20)))
        let waited = try await timeToFail { gate.get(Server.elevation.tile(z: 10, x: 1, y: 1), answer: $0) }
        XCTAssertTrue(waited >= .seconds(9.9) && waited < .seconds(14), "\(waited)")
    }

    private func timeToFail(_ ask: (@escaping (TileAnswer) -> Void) -> Gate.Request) async throws -> Duration {
        let start = ContinuousClock.now
        var answer: TileAnswer?
        _ = ask { answer = $0 }
        try await eventually("the answer") { answer != nil }
        guard case .unavailable = answer else {
            XCTFail("\(answer!)")
            return .zero
        }
        return ContinuousClock.now - start
    }
}
