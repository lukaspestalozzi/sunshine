import Foundation

/// A range as the page gives it (`app/src/platform/shell.ts`).
struct NewRange: Codable {
    let source: TileSource
    let z: Int
    let west: Int
    let north: Int
    let east: Int
    let south: Int
}

/// A region as the page gives it (`app/src/platform/shell.ts`).
struct NewRegion: Decodable {
    let id: Int
    let text: String
    let ranges: [NewRange]
}

/// Another text for a region (`app/src/platform/shell.ts`).
struct NewText: Decodable {
    let id: Int
    let text: String
}

/// The offline regions, in the order in which they were added (section 3.8 of the spec). Android has the same in `Regions.kt`.
///
/// Their list lies in a file of its own. The `Loader` of each kind of tile loads its part of the current region. Whether a region
/// is complete follows from the tiles that they find stored.
@MainActor
final class Regions {
    private struct Region: Codable {
        let id: Int
        /// What the page keeps with it.
        var text: String
        let ranges: [NewRange]
        /// Whether only its tiles are still to be released.
        var isDeleted = false
        /// In ms since 1970, in UTC.
        var completedAt: Int?
        var bytes: Int64 = 0

        func part(_ source: TileSource) -> RegionTiles {
            RegionTiles(
                id: id,
                ranges: ranges.filter { $0.source == source }
                    .map { TileRange(z: $0.z, west: $0.west, north: $0.north, east: $0.east, south: $0.south) })
        }

        var count: Int { TileSource.allCases.reduce(0) { $0 + part($1).count } }
    }

    /// `KeptContent` in `app/src/platform/port.ts`.
    private struct Content: Encodable {
        struct Region: Encodable {
            let id: Int
            let text: String
            let state: State
            let done: Int
            let all: Int
            let completedAt: Int?
            let bytes: Int64?
        }

        let regions: [Region]
        let bytes: [String: Int64]
    }

    /// REG-6
    private enum State: String, Encodable {
        case waiting, downloading
        case noNetwork = "no network"
        case noStorage = "no storage"
        case noServer = "no server"
        case paused, complete
    }

    private struct Shown: Equatable {
        let id: Int
        let text: String
        let state: State
    }

    private struct Work: Equatable {
        let regions: [Int]
        let deleted: [Int]
        let current: Int?
        let mayLoad: Bool
    }

    /// For the page, as JSON.
    private(set) var content = ""
    /// Called when that has changed.
    var changed: () -> Void = {}
    /// Whether iOS lets the app go on. When it doesn't, the regions wait until the app is open again (APPLE-3).
    var isPaused = false {
        didSet { look() }
    }

    private let file: URL
    private let loaders: [TileSource: Loader]
    private let isOnline: () -> Bool
    private let isStorageLow: () -> Bool
    private var regions: [Region]
    private var loaded: [TileSource: Loaded] = [:]
    /// What the tiles of each kind take.
    private var bytes: [TileSource: Int64]
    /// What the loaders do now, and what the list says besides the progress.
    private var work: Work?
    private var shown: [Shown]?
    private var isTelling = false

    /// `all` has the loaders of all kinds of tiles. Those of a kind that no region holds (REG-4) have nothing to load, and no region
    /// waits for them. They only say what their tiles take.
    init(_ file: URL, _ all: [TileSource: Loader], isOnline: @escaping () -> Bool, isStorageLow: @escaping () -> Bool) {
        self.file = file
        loaders = all.filter { $0.key.isInRegions }
        bytes = all.mapValues { _ in 0 }
        self.isOnline = isOnline
        self.isStorageLow = isStorageLow
        // Before the first region, there is no file.
        regions = (try? JSONDecoder().decode([Region].self, from: Data(contentsOf: file))) ?? []
        content = describe()
        for (source, loader) in all {
            loader.changed = { [self] in
                bytes[source] = $0.bytes
                if source.isInRegions { loaded[source] = $0 }
                look()
            }
            // With this it opens its store and says what is in it.
            if !source.isInRegions { loader.follow(Plan(regions: [], deleted: [], current: nil, mayLoad: false)) }
        }
        look()
    }

    /// Whether a region isn't complete yet.
    var isUnfinished: Bool { current != nil }

    /// How many tiles are still to load, at least 1 until the last region is complete. Nothing until that is known.
    var left: Int? {
        let unfinished = regions.filter { !$0.isDeleted && $0.completedAt == nil }
        if unfinished.isEmpty { return 0 }
        guard loaded.count == loaders.count else { return nil }
        return max(1, unfinished.reduce(0) { $0 + $1.count - done($1) })
    }

    func add(_ new: NewRegion) {
        change { regions.append(Region(id: new.id, text: new.text, ranges: new.ranges)) }
    }

    func change(_ new: NewText) {
        change {
            guard let place = regions.firstIndex(where: { $0.id == new.id }) else { return }
            regions[place].text = new.text
        }
    }

    func delete(_ id: Int) {
        change {
            guard let place = regions.firstIndex(where: { $0.id == id }) else { return }
            regions[place].isDeleted = true
        }
    }

    /// Compares what the loaders say with the list, gives them their next work and tells the page.
    func look() {
        if loaded.count == loaders.count {
            let before = regions.count
            regions.removeAll { region in region.isDeleted && loaded.values.allSatisfy { $0.released.contains(region.id) } }
            var isOther = regions.count != before
            for place in regions.indices where check(&regions[place]) { isOther = true }
            if isOther { write() }
        }
        let (deleted, needed) = (regions.filter(\.isDeleted), regions.filter { !$0.isDeleted })
        let next = Work(
            regions: needed.map(\.id), deleted: deleted.map(\.id), current: current?.id, mayLoad: isOnline() && !isStorageLow() && !isPaused)
        if next != work {
            work = next
            for (source, loader) in loaders {
                loader.follow(
                    Plan(
                        regions: needed.map { $0.part(source) }, deleted: deleted.map { $0.part(source) }, current: next.current,
                        mayLoad: next.mayLoad))
            }
        }
        tell()
    }

    /// The region whose turn it is (REG-5).
    private var current: Region? { regions.first { !$0.isDeleted && $0.completedAt == nil } }

    private func change(_ change: () -> Void) {
        change()
        write()
        look()
    }

    /// Whether a region has become complete, or isn't any more, because the phone has lost its tiles.
    private func check(_ region: inout Region) -> Bool {
        if region.completedAt != nil {
            for (source, it) in loaded {
                guard let count = it.counts[region.id] else { return false }
                if count < region.part(source).count {
                    region.completedAt = nil
                    return true
                }
            }
            return false
        }
        let sizes = loaded.values.compactMap { $0.sizes[region.id] }
        if sizes.count < loaders.count { return false }
        region.completedAt = Int(Date.now.timeIntervalSince1970 * 1000)
        region.bytes = sizes.reduce(0, +)
        return true
    }

    /// REG-6
    private func state(_ region: Region) -> State {
        if region.completedAt != nil { return .complete }
        if region.id != current?.id { return .waiting }
        if isPaused { return .paused }
        if !isOnline() { return .noNetwork }
        let open = loaded.values.filter { $0.sizes[region.id] == nil }
        if isStorageLow() || open.contains(where: { $0.trouble == .storage }) { return .noStorage }
        return !open.isEmpty && open.allSatisfy { $0.trouble == .server } ? .noServer : .downloading
    }

    private func done(_ region: Region) -> Int { loaded.values.reduce(0) { $0 + ($1.counts[region.id] ?? 0) } }

    /// Tells of another list or state at once, and of the progress twice a second.
    private func tell() {
        let now = regions.filter { !$0.isDeleted }.map { Shown(id: $0.id, text: $0.text, state: state($0)) }
        if now != shown {
            shown = now
            publish()
        } else if !isTelling {
            isTelling = true
            Task {
                try? await Task.sleep(for: .milliseconds(500))
                isTelling = false
                publish()
            }
        }
    }

    private func publish() {
        let next = describe()
        if next == content { return }
        content = next
        changed()
    }

    private func describe() -> String {
        let list = regions.filter { !$0.isDeleted }.map {
            Content.Region(
                id: $0.id, text: $0.text, state: state($0), done: done($0), all: $0.count, completedAt: $0.completedAt,
                bytes: $0.completedAt == nil ? nil : $0.bytes)
        }
        let bytes = Dictionary(uniqueKeysWithValues: bytes.map { ($0.key.rawValue, $0.value) })
        let encoder = JSONEncoder()
        // Otherwise the same content could give another text each time.
        encoder.outputFormatting = .sortedKeys
        return String(decoding: try! encoder.encode(Content(regions: list, bytes: bytes)), as: UTF8.self)
    }

    /// On a full phone, the list is the old one again at the next start.
    private func write() {
        try? file.deletingLastPathComponent().makeFolderOutsideBackups()
        try? JSONEncoder().encode(regions).write(to: file, options: .atomic)
    }
}
