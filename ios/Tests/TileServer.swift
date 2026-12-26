import Foundation

/// The tests' own tile server, `app/tests/tile-server.ts`.
enum TileServer {
    struct Entry: Decodable {
        let path: String
        let userAgent: String?
        let start: Double
        let end: Double?
        let status: Int?
    }

    static let address = URL(string: "http://127.0.0.1:8123")!

    static func log() async throws -> [Entry] {
        let (data, _) = try await URLSession.shared.data(from: address.appending(path: "log"))
        return try JSONDecoder().decode([Entry].self, from: data)
    }

    /// Empties the log and drops the rule.
    static func reset() async throws {
        var request = URLRequest(url: address.appending(path: "log"))
        request.httpMethod = "DELETE"
        _ = try await URLSession.shared.data(for: request)
    }

    static func setRule(_ rule: [String: Any]) async throws {
        var request = URLRequest(url: address.appending(path: "rule"))
        request.httpMethod = "PUT"
        request.httpBody = try JSONSerialization.data(withJSONObject: rule)
        _ = try await URLSession.shared.data(for: request)
    }
}
