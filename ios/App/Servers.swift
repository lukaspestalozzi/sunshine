import Foundation

/// The servers of tiles (SRC-1), by the page's names for them (`app/src/platform/port.ts`), with their limits (NETW-4,
/// NETW-6).
enum Server: String, CaseIterable {
    case map
    case elevation

    var type: String {
        switch self {
        case .map: "png"
        case .elevation: "webp"
        }
    }

    var limits: Limits {
        switch self {
        case .map: Limits(inProgress: 20, silence: .seconds(10))
        case .elevation: Limits(inProgress: 5, silence: .seconds(20))
        }
    }

    /// Whether the server's answer begins as its tiles do. An answer that isn't readable is a failure (NETW-6).
    func isPicture(_ data: Data) -> Bool {
        switch self {
        case .map: data.starts(with: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        case .elevation: data.count >= 12 && data.starts(with: Data("RIFF".utf8)) && data.dropFirst(8).starts(with: Data("WEBP".utf8))
        }
    }

    func address(of tile: TileId) -> URL {
        URL(string: "\(address)/\(tile.z)/\(tile.x)/\(tile.y).\(type)")!
    }

    #if TESTING
        /// The tests' own tile server, `app/tests/tile-server.ts`.
        private var address: String { "http://127.0.0.1:8123" }
    #else
        private var address: String {
            switch self {
            case .map: "https://tile.opentopomap.org"
            case .elevation: "https://tiles.mapterhorn.com"
            }
        }
    #endif
}
