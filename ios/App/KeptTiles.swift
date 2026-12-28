import Foundation

/// Where a tile came from: whether a request was needed for it.
enum Origin: String {
    case network, storage
}

enum TileAnswer {
    case tile(Data, Origin)
    /// The server has no such tile: a 404, and nothing else (NETW-6).
    case notPublished
    case unavailable
}

/// Gives the tiles of a server: from its store where it may, else through the server's gate (REG-1, NETW-5).
@MainActor
final class KeptTiles {
    /// NETW-5: how long a tile is fresh when the server says nothing.
    private static let defaultFresh: TimeInterval = 7 * 24 * 60 * 60

    private let gate: Gate
    private let server: Server
    private let store: TileStore
    private let isOnline: () -> Bool

    init(_ gate: Gate, server: Server, store: TileStore, isOnline: @escaping () -> Bool) {
        self.gate = gate
        self.server = server
        self.store = store
        self.isOnline = isOnline
    }

    /// Gets a tile. `answer` is called once, unless the request is dropped.
    func get(_ id: TileId, answer: @escaping (TileAnswer) -> Void) -> Gate.Request {
        let request = Gate.Request(at: gate)
        Task {
            let kept = await store.find(id)
            if request.isDropped { return }
            if let kept, .now < kept.freshUntil || !isOnline() {
                answer(kept.answer(from: .storage))
                return
            }
            // Without a kept tile the server is asked offline, too, in case the phone is wrong about its network.
            request.send(message(id, kept)) { [self] said in
                let tile = said.flatMap { read($0, kept) }
                Task {
                    if let tile { await store.keep(id, tile) }
                    if !request.isDropped { answer(tile?.answer(from: .network) ?? kept?.answer(from: .storage) ?? .unavailable) }
                }
            }
        }
        return request
    }

    /// Keeps at most this much from now on.
    func limit(_ bytes: Int64) {
        Task { await store.limit(bytes) }
    }

    /// Removes all kept tiles, and says whether that worked.
    func clear() async -> Bool {
        await store.clear()
    }

    /// Asks for a tile whose time has run out with a condition.
    private func message(_ id: TileId, _ kept: KeptTile?) -> URLRequest {
        var message = URLRequest(url: server.address(of: id))
        if let etag = kept?.etag {
            message.setValue(etag, forHTTPHeaderField: "If-None-Match")
        } else if let lastModified = kept?.lastModified {
            message.setValue(lastModified, forHTTPHeaderField: "If-Modified-Since")
        }
        return message
    }

    /// What the server says about the tile, or nothing for a failure (NETW-6).
    private func read(_ said: Answer, _ kept: KeptTile?) -> KeptTile? {
        let etag = said.response.value(forHTTPHeaderField: "ETag")
        let lastModified = said.response.value(forHTTPHeaderField: "Last-Modified")
        let freshUntil = Self.freshUntil(said.response)
        switch said.response.statusCode {
        case 200 where server.isPicture(said.body):
            return KeptTile(data: said.body, freshUntil: freshUntil, etag: etag, lastModified: lastModified)
        case 304:
            return kept.map {
                KeptTile(data: $0.data, freshUntil: freshUntil, etag: etag ?? $0.etag, lastModified: lastModified ?? $0.lastModified)
            }
        case 404: return KeptTile(data: nil, freshUntil: freshUntil, etag: nil, lastModified: nil)
        default: return nil
        }
    }

    /// NETW-5
    private static func freshUntil(_ response: HTTPURLResponse) -> Date {
        if let maxAge = response.value(forHTTPHeaderField: "Cache-Control")?.lowercased().firstMatch(of: /\bmax-age="?(\d+)/) {
            let age = response.value(forHTTPHeaderField: "Age").flatMap { TimeInterval($0) } ?? 0
            return Date(timeIntervalSinceNow: TimeInterval(maxAge.1)! - age)
        }
        guard let expires = response.value(forHTTPHeaderField: "Expires") else { return Date(timeIntervalSinceNow: defaultFresh) }
        // What is no date, such as 0, is in the past (RFC 9111).
        return Gate.date(expires) ?? .now
    }
}
