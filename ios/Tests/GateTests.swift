import XCTest

@testable import Sunshine

/// The gate against the tests' own tile server.
@MainActor
final class GateTests: XCTestCase {
    private let gate = Gate(userAgent: Servers.userAgent)

    override func setUp() async throws {
        // The app that carries the tests must ask for no tiles of its own.
        _ = try await emptyScreen()
        try await TileServer.reset()
    }

    private func tile(_ x: Int, _ y: Int) -> URL {
        Servers.tile(source: "map", z: 10, x: x, y: y)
    }

    /// NETW-4
    func testAtMost20RequestsAtOnceAndADroppedOneIsNeverSent() async throws {
        try await TileServer.setRule(.init(delay: 300))
        var answers = 0
        var requests: [Gate.Request] = []
        for x in 0..<80 { requests.append(gate.get(tile(x, 1)) { _ in answers += 1 }) }
        // The first 20 are on their way, the last 20 still wait.
        for request in requests.suffix(20) { gate.drop(request) }
        try await eventually("60 answers") { answers == 60 }
        let log = try await TileServer.log()
        XCTAssertEqual(Set(log.map(\.path)), Set((0..<60).map { "/10/\($0)/1.png" }))
        let together = log.map { one in log.filter { $0.start <= one.start && $0.end! > one.start }.count }
        XCTAssertLessThanOrEqual(together.max()!, 20)
        XCTAssertGreaterThanOrEqual(together.max()!, 10)
    }

    /// NETW-9
    func testNothingIsSentWhileTheServerAsksForAPause() async throws {
        try await TileServer.setRule(.init(status: 503, retryAfter: "5"))
        var first: TileAnswer?
        _ = gate.get(tile(1, 1)) { first = $0 }
        try await eventually("the first answer") { first != nil }
        guard case .unavailable = first else { return XCTFail("\(first!)") }
        try await TileServer.setRule(.init(status: 200))
        var second: TileAnswer?
        _ = gate.get(tile(2, 2)) { second = $0 }
        try await eventually("the second answer") { second != nil }
        guard case .tile = second else { return XCTFail("\(second!)") }
        let log = try await TileServer.log()
        XCTAssertEqual(log.count, 2)
        XCTAssertGreaterThanOrEqual(log[1].start - log[0].start, 5000)
    }

    /// The server closes a connection that rests for more than 5 s. The next request must not fail on it.
    func testATileArrivesAfterARest() async throws {
        for x in 1...2 {
            var answer: TileAnswer?
            _ = gate.get(tile(x, 1)) { answer = $0 }
            try await eventually("tile \(x)") { answer != nil }
            guard case .tile = answer else { return XCTFail("\(answer!)") }
            if x == 1 { try await Task.sleep(for: .seconds(8)) }
        }
    }

    /// NETW-6
    func testARequestFailsAfter10SecondsOfSilence() async throws {
        try await TileServer.setRule(.init(delay: -1))
        let start = ContinuousClock.now
        var answer: TileAnswer?
        _ = gate.get(tile(1, 1)) { answer = $0 }
        try await eventually("the answer") { answer != nil }
        guard case .unavailable = answer else { return XCTFail("\(answer!)") }
        let waited = ContinuousClock.now - start
        XCTAssertTrue(waited >= .seconds(9.9) && waited < .seconds(14), "\(waited)")
    }
}
