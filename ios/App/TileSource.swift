import Foundation

/// The servers of tiles (SRC-1) with their limits (NETW-4, NETW-6).
enum Server: CaseIterable {
    case openTopoMap
    case mapterhorn
    case swisstopo

    var limits: Limits {
        switch self {
        case .openTopoMap: Limits(inProgress: 20, timeout: .seconds(10))
        case .mapterhorn: Limits(inProgress: 5, timeout: .seconds(20))
        case .swisstopo: Limits(inProgress: 20, timeout: .seconds(10), rate: Rate(count: 900, time: .seconds(60)))
        }
    }
}

/// The kinds of tiles, by the page's names for them (`app/src/platform/port.ts`).
enum TileSource: String, CaseIterable, Codable {
    case map
    case elevation
    case winter
    case routes

    var server: Server {
        switch self {
        case .map: .openTopoMap
        case .elevation: .mapterhorn
        case .winter, .routes: .swisstopo
        }
    }

    var type: String {
        switch self {
        case .map, .routes: "png"
        case .elevation: "webp"
        case .winter: "jpeg"
        }
    }

    /// Whether a region holds such tiles (REG-4).
    var isInRegions: Bool { server != .swisstopo }

    /// How long a tile is fresh, where that is not for the server to say. Then the old one is shown at once and asked for again
    /// afterwards (NETW-5).
    var fresh: TimeInterval? { server == .swisstopo ? KeptTiles.sevenDays : nil }

    /// Whether the server's answer is a whole picture. One that isn't readable is a failure (NETW-6), and is not kept.
    func isPicture(_ data: Data) -> Bool {
        switch self {
        case .map, .routes:
            // From the signature to the last block with its checksum.
            return data.starts(with: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
                && data.range(of: Data([0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82]), options: .backwards) != nil
        case .elevation:
            guard data.count >= 12, data.starts(with: Data("RIFF".utf8)), data.dropFirst(8).starts(with: Data("WEBP".utf8)) else { return false }
            // The file says its length, less the first 8 bytes.
            let length = data.dropFirst(4).prefix(4).reversed().reduce(0) { $0 << 8 | Int($1) }
            return data.count >= length + 8
        case .winter:
            // From the first marker to the last one, with nothing behind it. A part of a file has no such end.
            return data.starts(with: [0xFF, 0xD8, 0xFF]) && data.suffix(2).elementsEqual([0xFF, 0xD9])
        }
    }

    func address(of tile: TileId) -> URL {
        URL(string: "\(address)/\(tile.z)/\(tile.x)/\(tile.y).\(type)")!
    }

    #if TESTING
        /// The tests' own tile server, `app/tests/tile-server.ts`.
        private var address: String {
            let server = "http://127.0.0.1:8123"
            return switch self {
            case .map, .elevation, .winter: server
            // Its tiles are of the same type as those of the map.
            case .routes: "\(server)/routes"
            }
        }
    #else
        private var address: String {
            switch self {
            case .map: "https://tile.opentopomap.org"
            case .elevation: "https://tiles.mapterhorn.com"
            case .winter: Self.swisstopo("ch.swisstopo.pixelkarte-farbe-winter")
            case .routes: Self.swisstopo("ch.swisstopo-karto.skitouren")
            }
        }

        private static func swisstopo(_ layer: String) -> String { "https://wmts.geo.admin.ch/1.0.0/\(layer)/default/current/3857" }
    #endif
}
