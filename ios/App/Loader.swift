import Foundation

/// Why a kind's part of a region can't go on for now (REG-6).
enum Trouble {
    /// The server fails.
    case server
    /// A tile can't be written.
    case storage
}

/// What the loader of one kind of tile has to do.
struct Plan {
    /// All regions.
    let regions: [RegionTiles]
    /// Those whose tiles are to be released.
    let deleted: [RegionTiles]
    /// The id of the one to load now.
    let current: Int?
    let mayLoad: Bool
}

/// How far a loader has come.
struct Loaded {
    /// How many tiles of each region are stored or known to be missing, by its id.
    let counts: [Int: Int]
    /// The bytes of each region whose tiles it has all found stored.
    let sizes: [Int: Int64]
    /// The ids of the deleted regions that are gone.
    let released: Set<Int>
    let trouble: Trouble?
    /// What all stored tiles take.
    let bytes: Int64
}

/// Loads the part of the regions that is of one kind of tile, one region at a time and beside everything else (REG-5), and
/// renews old tiles that were shown, of regions and of swisstopo (NETW-5). Android has the same in `Loader.kt`.
///
/// It goes through the columns of a region and asks for the tiles that aren't stored, until it finds every one of them. It
/// lives as long as the app, like the gate and the store.
@MainActor
final class Loader {
    /// Asks for a tile, or asks for a stored one again. It then says what came, if anything, and whether that is stored.
    typealias Load = (_ id: TileId, _ isRenewal: Bool, _ answered: @escaping (KeptTile?, Bool) -> Void) -> Gate.Request

    private struct Loading {
        let request: Gate.Request
        let isRenewal: Bool
        /// Whether it asks a server in trouble whether it goes again.
        let isRetry: Bool
        /// Who else needs the tile.
        var waiting: [(KeptTile?) -> Void] = []
    }

    private static let firstWait = Duration.seconds(5)
    private static let longestWait = Duration.seconds(300)

    /// Hears what has changed.
    var changed: (Loaded) -> Void = { _ in }

    private let gate: Gate
    private let store: TileStore
    private let isOnline: () -> Bool
    private let load: Load
    private var loading: [TileId: Loading] = [:]
    private var renewals: [TileId] = []
    private var mayLoad = false
    private var sizes: [Int: Int64] = [:]
    private var marked: Set<Int> = []
    private var releasing: Set<Int> = []
    private var released: Set<Int> = []
    private var hasReleasedLost = false
    private var trouble: Trouble?
    private var failures = 0

    /// The region that is loaded now, and where the search for its missing tiles is.
    private var region: RegionTiles?
    private var columns = AnyIterator<TileRange> { nil }
    private var missing: ArraySlice<TileId> = []
    private var size: Int64 = 0
    private var isComplete = true
    private var hasAsked = false
    private var search: Task<Void, Never>?

    /// How often the store's file was opened.
    private var openings = 0
    /// What waits for the store goes one after the other.
    private var last: Task<Void, Never>?

    init(_ gate: Gate, _ store: TileStore, isOnline: @escaping () -> Bool, load: @escaping Load) {
        self.gate = gate
        self.store = store
        self.isOnline = isOnline
        self.load = load
        gate.beginDownload.append(begin)
    }

    func follow(_ plan: Plan) {
        inTurn { [self] in
            await store.need(plan.regions)
            let ids = Set(plan.regions.map(\.id))
            sizes = sizes.filter { ids.contains($0.key) }
            // After a pause, the server gets a new chance at once.
            if plan.mayLoad, !mayLoad { recover() }
            mayLoad = plan.mayLoad
            // iOS ends the connections of an app that it suspends.
            if !mayLoad { dropLoads() }
            if region?.id != plan.current {
                dropLoads()
                region = plan.regions.first { $0.id == plan.current }
                recover()
                await beginSearch()
            }
            for region in plan.regions where marked.insert(region.id).inserted { mark(region) }
            for region in plan.deleted where releasing.insert(region.id).inserted { release(region) }
            if !hasReleasedLost {
                hasReleasedLost = true
                releaseLost()
            }
            await tell()
            gate.download()
        }
    }

    /// Drops the requests that only a region needs.
    private func dropLoads() {
        for (id, one) in loading where !one.isRenewal && one.waiting.isEmpty {
            loading[id] = nil
            one.request.drop()
        }
    }

    /// Asks for a stored tile again, beside everything else.
    func renew(_ id: TileId) {
        if loading[id] == nil, !renewals.contains(id) { renewals.append(id) }
        gate.download()
    }

    /// Waits for a tile that is just loaded. `answer` gets what came. Says whether it is.
    func join(_ id: TileId, _ answer: @escaping (KeptTile?) -> Void) -> Bool {
        loading[id]?.waiting.append(answer) != nil
    }

    func report() {
        inTurn { [self] in await tell() }
    }

    private func tell() async {
        let contents = await store.contents
        if contents.openings != openings {
            // Other tiles than before can be stored now.
            openings = contents.openings
            sizes = [:]
            await beginSearch()
            gate.download()
        }
        changed(Loaded(counts: contents.counts, sizes: sizes, released: released, trouble: trouble, bytes: contents.bytes))
    }

    private func inTurn(_ work: @escaping () async -> Void) {
        last = Task { [last] in
            await last?.value
            await work()
        }
    }

    /// Begins the next request, if there is one now.
    private func begin() -> Bool {
        // A server in trouble gets one request after the other (NETW-8).
        guard trouble == nil || loading.isEmpty else { return false }
        let isRenewal = isOnline() && !renewals.isEmpty
        guard let id = isRenewal ? renewals.removeFirst() : nextMissing() else { return false }
        let request = load(id, isRenewal) { [self] in loaded(id, $0, $1) }
        loading[id] = Loading(request: request, isRenewal: isRenewal, isRetry: trouble != nil)
        return true
    }

    private func loaded(_ id: TileId, _ tile: KeptTile?, _ isStored: Bool) {
        // It was dropped before.
        guard let one = loading.removeValue(forKey: id) else { return }
        if trouble != nil, !one.isRetry {
            // It was on its way when another one failed. Whether that is over, the next one says.
        } else if isStored {
            recover()
        } else if tile != nil {
            fail(.storage)
        } else if isOnline() {
            fail(.server)
        }
        for answer in one.waiting { answer(tile) }
        report()
        gate.download()
    }

    /// NETW-8
    private func fail(_ why: Trouble) {
        trouble = why
        gate.holdDownloads(for: min(Self.firstWait * (1 << min(failures, 10)), Self.longestWait))
        failures += 1
    }

    private func recover() {
        if trouble == nil { return }
        trouble = nil
        failures = 0
        gate.holdDownloads(for: .zero)
    }

    /// Begins to look for the missing tiles of the region.
    private func beginSearch() async {
        search?.cancel()
        missing = []
        // What it has asked the store for must not come after what is asked next.
        await search?.value
        search = nil
        restart()
    }

    private func restart() {
        columns = region.map { AnyIterator($0.columns.makeIterator()) } ?? AnyIterator { nil }
        missing = []
        size = 0
        isComplete = true
        hasAsked = false
    }

    private func nextMissing() -> TileId? {
        guard mayLoad, let region, sizes[region.id] == nil else { return nil }
        while let id = missing.popFirst() {
            // The map may load it just now. The next search looks again.
            if loading[id] != nil || gate.isAskedFor(id) { continue }
            hasAsked = true
            return id
        }
        if search == nil {
            search = Task {
                let isMore = await look(for: region)
                if Task.isCancelled { return }
                search = nil
                if isMore { gate.download() }
            }
        }
        return nil
    }

    /// Goes on with the search until it finds missing tiles. Says whether to go on, now or after a while.
    private func look(for region: RegionTiles) async -> Bool {
        while missing.isEmpty {
            if let next = columns.next() {
                let column = await store.claim(next)
                if Task.isCancelled { return false }
                guard let column else {
                    fail(.storage)
                    restart()
                    report()
                    return true
                }
                missing = column.missing[...]
                size += column.bytes
                if !missing.isEmpty { isComplete = false }
            } else if isComplete {
                sizes[region.id] = size
                report()
                return false
            } else if !loading.isEmpty {
                return false
            } else {
                let isMapLoading = !hasAsked
                restart()
                if isMapLoading {
                    gate.holdDownloads(for: .seconds(1))
                    return true
                }
            }
        }
        return true
    }

    /// What is stored of a region stays from now on, although its turn may come much later. Each start does it again, in case the
    /// phone has lost its power before it was written.
    private func mark(_ region: RegionTiles) {
        Task {
            for column in region.columns where await !store.mark(column, of: region.id) {
                marked.remove(region.id)
                return
            }
        }
    }

    /// The tiles of a deleted region are like all others from now on, but those that another region needs. It goes in steps, so
    /// that tiles can be had in between.
    private func release(_ region: RegionTiles) {
        Task {
            for column in region.columns {
                // It is tried again when the app starts next.
                if await !store.release(column) { return }
            }
            // First this: once the region has left the list, nobody would release them again.
            await store.settle()
            released.insert(region.id)
            await store.shrink()
            report()
        }
    }

    /// On a full phone, the list can have lost a region whose tiles are stored. Nobody could delete it, so each start looks for
    /// tiles that no region on the list needs, and releases them like those of a deleted one.
    private func releaseLost() {
        Task {
            var last: TileRange?
            while let column = await store.column(after: last) {
                // It is tried again when the app starts next.
                if await !store.release(column) { return }
                last = column
            }
            await store.shrink()
            report()
        }
    }
}
