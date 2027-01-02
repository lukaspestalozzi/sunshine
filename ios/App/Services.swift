import Foundation

/// The one way to the tiles of each kind and to Photon (AD-4), what the phone keeps of the searches, and the offline regions.
@MainActor
struct Services {
    let tiles: [TileSource: KeptTiles]
    /// One for each server of tiles, whose limits hold for all its tiles together (NETW-4).
    private let tileGates: [Server: Gate]
    let photon: Photon
    let shelves: Shelves
    let regions: Regions
    let storage = Storage()
    let background: Background

    var gates: [Gate] { Array(tileGates.values) + [photon.gate] }

    /// The one gate whose rate can slow the map down (STATE-2).
    var swisstopo: Gate { tileGates[.swisstopo]! }

    /// How the app introduces itself, with the address where a map server reaches us (NETW-2).
    private static var userAgent: String {
        let bundle = Bundle.main
        let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as! String
        return "Sunshine/\(version) (iOS; \(bundle.bundleIdentifier!); sunshine@pestalozzi.dev)"
    }

    /// Everything that is kept lies in this folder.
    init(in folder: URL, internet: Internet, scheduler: any BackgroundScheduler) {
        let isOnline = { internet.isThere }
        tileGates = Dictionary(uniqueKeysWithValues: Server.allCases.map { ($0, Gate(userAgent: Self.userAgent, limits: $0.limits)) })
        var tiles: [TileSource: KeptTiles] = [:]
        for source in TileSource.allCases {
            let store = TileStore(folder.appending(path: "tiles/\(source.rawValue).db"), limitBytes: Kept.tilesLimitBytes)
            tiles[source] = KeptTiles(tileGates[source.server]!, source: source, store: store, isOnline: isOnline)
        }
        self.tiles = tiles
        photon = Photon(userAgent: Self.userAgent)
        shelves = Shelves(folder.appending(path: "searches/searches.db"))
        let regions = Regions(
            folder.appending(path: "regions/regions.json"), tiles.mapValues(\.loader), isOnline: isOnline,
            isStorageLow: { [storage] in storage.isLow })
        self.regions = regions
        background = Background(regions, scheduler)
        storage.changed = { regions.look() }
        storage.watch { regions.isUnfinished }
    }
}
