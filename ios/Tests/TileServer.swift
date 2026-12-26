import Foundation
import XCTest

/// The tests' own tile server, `app/tests/tile-server.ts`.
enum TileServer {
    struct Entry: Decodable {
        let path: String
        let userAgent: String?
        let ifNoneMatch: String?
        let ifModifiedSince: String?
        let start: Double
        let end: Double?
        let status: Int?
    }

    /// What the server answers, as `Rule` in `app/tests/tile-server.ts` says.
    struct Rule: Encodable {
        var path: String?
        var status: Int?
        var retryAfter: String?
        var delay: Int?
        var headers: [String: String]?
        var body: String?
    }

    static let address = URL(string: "http://127.0.0.1:8123")!

    /// The requests for map tiles.
    static func log() async throws -> [Entry] {
        try await everything().filter { $0.path.hasSuffix(".png") }
    }

    /// The requests for elevation tiles.
    static func elevationLog() async throws -> [Entry] {
        try await everything().filter { $0.path.hasSuffix(".webp") }
    }

    static func everything() async throws -> [Entry] {
        let (data, _) = try await URLSession.shared.data(from: address.appending(path: "log"))
        return try JSONDecoder().decode([Entry].self, from: data)
    }

    /// Waits until every request for a map tile is answered and none has followed for a second, at most 60 s.
    static func mapTilesArrive() async throws {
        var before = 0
        for _ in 0..<60 {
            try await Task.sleep(for: .seconds(1))
            let log = try await Self.log()
            if !log.isEmpty, log.count == before, log.allSatisfy({ $0.end != nil }) { return }
            before = log.count
        }
        XCTFail("Still waiting for the map tiles")
    }

    /// Empties the log and drops the rule.
    static func reset() async throws {
        var request = URLRequest(url: address.appending(path: "log"))
        request.httpMethod = "DELETE"
        _ = try await URLSession.shared.data(for: request)
    }

    static func setRule(_ rule: Rule) async throws {
        var request = URLRequest(url: address.appending(path: "rule"))
        request.httpMethod = "PUT"
        request.httpBody = try JSONEncoder().encode(rule)
        _ = try await URLSession.shared.data(for: request)
    }
}
