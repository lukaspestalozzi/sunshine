import Foundation

/// The servers of tiles (SRC-1), by the page's names for them (`app/src/platform/port.ts`), with their limits (NETW-4,
/// NETW-6).
enum Server: String, CaseIterable, Codable {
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
        case .map: Limits(inProgress: 20, timeout: .seconds(10))
        case .elevation: Limits(inProgress: 5, timeout: .seconds(20))
        }
    }

    /// Whether the server's answer is a whole picture. One that isn't readable is a failure (NETW-6), and is not kept.
    func isPicture(_ data: Data) -> Bool {
        switch self {
        case .map:
            // From the signature to the last block with its checksum.
            return data.starts(with: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
                && data.range(of: Data([0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82]), options: .backwards) != nil
        case .elevation:
            guard data.count >= 12, data.starts(with: Data("RIFF".utf8)), data.dropFirst(8).starts(with: Data("WEBP".utf8)) else { return false }
            // The file says its length, less the first 8 bytes.
            let length = data.dropFirst(4).prefix(4).reversed().reduce(0) { $0 << 8 | Int($1) }
            return data.count >= length + 8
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
