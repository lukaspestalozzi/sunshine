import Foundation

/// The one way to each server (AD-4), what the phone keeps of the searches, and the offline regions.
@MainActor
struct Services {
    let tiles: [Server: KeptTiles]
    let photon: Photon
    let shelves: Shelves
    let regions: Regions
    let storage = Storage()
    let background: Background

    var gates: [Gate] { tiles.values.map(\.gate) + [photon.gate] }

    /// How the app introduces itself (NETW-2).
    private static var userAgent: String {
        let bundle = Bundle.main
        let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
        return "Sunshine/\(version) (iOS; \(bundle.bundleIdentifier!))"
    }

    /// Everything that is kept lies in this folder.
    init(in folder: URL, internet: Internet, scheduler: any BackgroundScheduler) {
        let isOnline = { internet.isThere }
        var tiles: [Server: KeptTiles] = [:]
        for server in Server.allCases {
            let store = TileStore(folder.appending(path: "tiles/\(server.rawValue).db"), limitBytes: Kept.tilesLimitBytes)
            let gate = Gate(userAgent: Self.userAgent, limits: server.limits)
            tiles[server] = KeptTiles(gate, server: server, store: store, isOnline: isOnline)
        }
        self.tiles = tiles
        photon = Photon(userAgent: Self.userAgent)
        shelves = Shelves(folder.appending(path: "searches/searches.db"))
        let regions = Regions(
            folder.appending(path: "regions/regions.json"), tiles.filter { $0.key != .winter }.mapValues(\.loader),
            winter: tiles[.winter]!.loader, isOnline: isOnline, isStorageLow: { [storage] in storage.isLow })
        self.regions = regions
        background = Background(regions, scheduler)
        storage.changed = { regions.look() }
        storage.watch { regions.isUnfinished }
    }
}
