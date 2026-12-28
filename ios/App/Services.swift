import Foundation

/// The one way to each server (AD-4), and what the phone keeps of the searches.
@MainActor
struct Services {
    let tiles: [Server: KeptTiles]
    let photon: Photon
    let shelves: Shelves

    /// How the app introduces itself (NETW-2).
    private static var userAgent: String {
        let bundle = Bundle.main
        let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
        return "Sunshine/\(version) (iOS; \(bundle.bundleIdentifier!))"
    }

    /// Everything that is kept lies in this folder.
    init(in folder: URL, isOnline: @escaping () -> Bool) {
        var tiles: [Server: KeptTiles] = [:]
        for server in Server.allCases {
            let store = TileStore(folder.appending(path: "tiles/\(server.rawValue).db"), limitBytes: Kept.tilesLimitBytes)
            let gate = Gate(userAgent: Self.userAgent, limits: server.limits)
            tiles[server] = KeptTiles(gate, server: server, store: store, isOnline: isOnline)
        }
        self.tiles = tiles
        photon = Photon(userAgent: Self.userAgent)
        shelves = Shelves(folder.appending(path: "searches/searches.db"))
    }
}
