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

        /// Their pictures are of the same type as those of OpenTopoMap.
        var isOfSkiRoutes: Bool { path.hasPrefix("/routes/") }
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
        try await everything().filter { $0.path.hasSuffix(".png") && !$0.isOfSkiRoutes }
    }

    /// The requests for elevation tiles.
    static func elevationLog() async throws -> [Entry] {
        try await everything().filter { $0.path.hasSuffix(".webp") }
    }

    /// The requests for tiles of the Swiss winter map.
    static func winterLog() async throws -> [Entry] {
        try await everything().filter { $0.path.hasSuffix(".jpeg") }
    }

    /// The requests to swisstopo.
    static func swisstopoLog() async throws -> [Entry] {
        try await everything().filter { $0.path.hasSuffix(".jpeg") || $0.isOfSkiRoutes }
    }

    /// The questions to Photon.
    static func searchLog() async throws -> [String] {
        try await everything().map(\.path).filter { $0.hasPrefix("/api/?") }.map { String($0.dropFirst(6)) }
    }

    static func everything() async throws -> [Entry] {
        let (data, _) = try await URLSession.shared.data(from: address.appending(path: "log"))
        return try JSONDecoder().decode([Entry].self, from: data)
    }

    /// Waits until every request for a tile of the map in this log is answered and none has followed for a second, at most 60 s.
    static func mapTilesArrive(in requests: () async throws -> [Entry] = TileServer.log) async throws {
        var before = 0
        for _ in 0..<60 {
            try await Task.sleep(for: .seconds(1))
            let log = try await requests()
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
