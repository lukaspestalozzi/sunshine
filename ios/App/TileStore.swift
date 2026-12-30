import Foundation

/// A tile as the server gave it (NETW-5).
struct KeptTile {
    /// Nothing for a tile that is not published.
    let data: Data?
    let freshUntil: Date
    let etag: String?
    let lastModified: String?
    /// Whether a region needs it.
    var isOfRegion = false

    /// What it means for the app.
    func answer(from origin: Origin) -> TileAnswer { data.map { .tile($0, origin) } ?? .notPublished }
}

/// The tiles of one server that the phone keeps (REG-1, KEEP-1, KEEP-2). Android has the same store in `TileStore.kt`.
///
/// On a failure, a tile that can't be read is not kept, and one that can't be written is used without being kept.
actor TileStore {
    struct Contents {
        /// How many tiles of each region are there or known to be missing, by its id.
        let counts: [Int: Int]
        /// Of all tiles.
        let bytes: Int64
        /// How often the file was opened. A new one took the place of a damaged one each time after the first.
        let openings: Int
    }

    /// What is there of a column, in bytes, and which of its tiles aren't.
    struct Column {
        let missing: [TileId]
        let bytes: Int64
    }

    private struct Row {
        /// Its number, or that of its tile in the column.
        let id: Int64
        let size: Int64
        let isOfRegion: Bool
        var browsedSize: Int64 { isOfRegion ? 0 : size }

        init(_ row: Database.Row) {
            (id, size, isOfRegion) = (row.number(0), row.number(1), row.number(2) >= TileStore.ofRegion)
        }
    }

    private static let place = "WHERE z = ? AND x = ? AND y = ?"
    private static let within = "WHERE z = ? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ?"
    private static let mostAtOnce = 100
    /// Less than the size of no tile at all, so that those that aren't published go, too.
    private static let nothing: Int64 = -1
    /// The last use of a tile that a region needs is this much higher. So they come after all others, and the limit finds what
    /// it may remove without looking at them.
    private static let ofRegion: Int64 = 1 << 62
    /// A number with as many bytes as those of regions: the phone then changes one in its place, and doesn't write the whole
    /// tile again. Up to 0.13, the uses were counted from 1.
    private static let firstUse: Int64 = 1 << 61

    private let file: DatabaseFile
    /// For the tiles that no region needs (REG-7).
    private var limitBytes: Int64
    /// The regions that need tiles.
    private var regions: [RegionTiles] = []
    private var counts: [Int: Int] = [:]
    /// The bytes of the tiles that no region needs, and of the others.
    private var browsedBytes: Int64 = 0
    private var regionBytes: Int64 = 0
    private var openings = 0
    /// Counts the uses, so that the tile with the lowest number is the least recently used one.
    private var uses = firstUse

    init(_ file: URL, limitBytes: Int64) {
        self.file = DatabaseFile(file)
        self.limitBytes = limitBytes
    }

    var contents: Contents { Contents(counts: counts, bytes: browsedBytes + regionBytes, openings: openings) }

    /// The tile, if it is kept. It then counts as used.
    func find(_ id: TileId) -> KeptTile? {
        var found: (row: Int64, tile: KeptTile)?
        attempt { database in
            try database.run("SELECT rowid, used, fresh_until, etag, last_modified, data FROM tile \(Self.place)", id.key) { row in
                let freshUntil = Date(timeIntervalSince1970: Double(row.number(2)) / 1000)
                let tile = KeptTile(
                    data: row.data(5), freshUntil: freshUntil, etag: row.text(3), lastModified: row.text(4),
                    isOfRegion: row.number(1) >= Self.ofRegion)
                found = (row.number(0), tile)
                return false
            }
        }
        guard let found else { return nil }
        // On a full phone this fails, and the tile is there all the same.
        attempt { database in
            let use = nextUse(isOfRegion: found.tile.isOfRegion)
            try database.run("UPDATE tile SET used = ? WHERE rowid = ?", [.number(use), .number(found.row)])
        }
        return found.tile
    }

    /// Keeps a tile in place of the one before, and removes the least recently used ones beyond the limit (REG-7). Says whether
    /// it is kept.
    ///
    /// Each statement stands for itself: when one fails, the store is right as it is then.
    @discardableResult
    func keep(_ id: TileId, _ tile: KeptTile) -> Bool {
        attempt { database in
            let replaced = try row(database, "SELECT rowid, size, used FROM tile \(Self.place)", id.key)
            let isOfRegion = regions.contains { $0.contains(id) }
            let size = Int64(tile.data?.count ?? 0)
            // The rows of a table begin at 1.
            if !isOfRegion { try makeRoom(database, within: limitBytes - size + (replaced?.browsedSize ?? 0), sparing: replaced?.id ?? 0) }
            try database.run(
                """
                INSERT OR REPLACE INTO tile (z, x, y, size, used, fresh_until, etag, last_modified, data)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id.key + [
                    .number(size), .number(nextUse(isOfRegion: isOfRegion)), .number(Int64(tile.freshUntil.timeIntervalSince1970 * 1000)),
                    .text(tile.etag), .text(tile.lastModified), .data(tile.data),
                ])
            if let replaced {
                book(-replaced.size, isOfRegion: replaced.isOfRegion)
            } else {
                for region in regions where region.contains(id) { counts[region.id, default: 0] += 1 }
            }
            book(size, isOfRegion: isOfRegion)
            return true
        } ?? false
    }

    /// Keeps at most this much from now on, beside the regions. What is beyond it goes in steps, so that tiles can be had in
    /// between.
    func limit(_ bytes: Int64) async {
        limitBytes = bytes
        await shrink()
    }

    /// Removes the tiles that are beyond the limit.
    func shrink() async {
        while shrink(to: limitBytes) == true { await Task.yield() }
    }

    /// Removes all tiles that no region needs, and says whether none of them is left.
    func clear() async -> Bool {
        while !regions.isEmpty {
            guard let isMore = shrink(to: Self.nothing) else { return false }
            if !isMore { return true }
            await Task.yield()
        }
        // Without regions, this also works on a full phone and with a damaged file.
        guard file.clear() else { return false }
        (browsedBytes, regionBytes) = (0, 0)
        return true
    }

    /// From now on, these regions need tiles. Those of a region that is gone stay marked until `release`.
    func need(_ regions: [RegionTiles]) {
        self.regions = regions
        attempt { try count($0) }
    }

    /// Whether a tile is there, or known to be missing.
    func has(_ id: TileId) -> Bool {
        attempt { try $0.number("SELECT count(*) FROM tile \(Self.place)", id.key) > 0 } ?? false
    }

    /// Looks at a column that a region needs. What is there stays from now on. Gives nothing on a failure.
    func claim(_ column: TileRange) -> Column? {
        attempt { database in
            var rows: [Row] = []
            try database.run("SELECT y, size, used FROM tile \(Self.within)", column.key) { row in
                rows.append(Row(row))
                return true
            }
            if rows.contains(where: { !$0.isOfRegion }) {
                try database.run("UPDATE tile SET used = used + \(Self.ofRegion) \(Self.within) AND used < \(Self.ofRegion)", column.key)
                let browsed = rows.reduce(0) { $0 + $1.browsedSize }
                book(-browsed, isOfRegion: false)
                book(browsed, isOfRegion: true)
            }
            let there = Set(rows.map { Int($0.id) })
            return Column(
                missing: (column.north...column.south).filter { !there.contains($0) }.map { TileId(z: column.z, x: column.west, y: $0) },
                bytes: rows.reduce(0) { $0 + $1.size })
        }
    }

    /// What is there of a column stays from now on, as long as this region needs it. Says whether that worked.
    func mark(_ column: TileRange, of id: Int) -> Bool { counts[id] != nil && claim(column) != nil }

    /// No region that is gone needs a column any more. What no other region needs either counts for the limit from now on. Says
    /// whether that worked.
    func release(_ column: TileRange) -> Bool {
        attempt { database in
            let others = regions.flatMap(\.ranges).filter { $0.z == column.z && ($0.west...$0.east).contains(column.west) }
            let spared = others.map { " AND y NOT BETWEEN \($0.north) AND \($0.south)" }.joined()
            let which = "\(Self.within) AND used >= \(Self.ofRegion)\(spared)"
            let released = try database.number("SELECT total(size) FROM tile \(which)", column.key)
            try database.run("UPDATE tile SET used = used - \(Self.ofRegion) \(which)", column.key)
            book(-released, isOfRegion: true)
            book(released, isOfRegion: false)
            return true
        } ?? false
    }

    /// The next column after this one, or the first one, with everything that is stored of it. Nothing after the last one, or on a
    /// failure.
    func column(after column: TileRange?) -> TileRange? {
        attempt { database in
            var next: TileRange?
            let place = [column?.z ?? -1, column?.west ?? -1].map { Database.Value.number(Int64($0)) }
            try database.run("SELECT z, x FROM tile WHERE (z, x) > (?, ?) ORDER BY z, x LIMIT 1", place) { row in
                let (z, x) = (Int(row.number(0)), Int(row.number(1)))
                next = TileRange(z: z, west: x, north: 0, east: x, south: (1 << z) - 1)
                return false
            }
            return next
        } ?? nil
    }

    /// What was done until now also outlasts a loss of the phone's power, and a file with less in it gets smaller.
    func settle() {
        attempt { try $0.run("PRAGMA wal_checkpoint(TRUNCATE)") }
    }

    private func nextUse(isOfRegion: Bool) -> Int64 {
        uses += 1
        return uses + (isOfRegion ? Self.ofRegion : 0)
    }

    private func count(_ database: Database) throws {
        counts = [:]
        for region in regions {
            counts[region.id] = try region.ranges.reduce(0) {
                $0 + Int(try database.number("SELECT count(*) FROM tile \(Self.within)", $1.key))
            }
        }
    }

    private func book(_ bytes: Int64, isOfRegion: Bool) {
        if isOfRegion { regionBytes += bytes } else { browsedBytes += bytes }
    }

    /// Removes some of the tiles that are beyond a limit. Says whether there are more of them, or nothing on a failure.
    private func shrink(to limit: Int64) -> Bool? {
        attempt { database in
            if browsedBytes <= limit { return false }
            if try makeRoom(database, within: limit) { return true }
            // Some may lie in a region that is just being marked.
            try count(database)
            settle()
            return false
        }
    }

    /// Removes the least recently used tiles that no region needs, until they are within a limit, but only so many that nobody
    /// waits long. Says whether it has to go on.
    @discardableResult
    private func makeRoom(_ database: Database, within limit: Int64, sparing spared: Int64 = 0) throws -> Bool {
        let next = "SELECT rowid, size, used FROM tile WHERE used < \(Self.ofRegion) AND rowid != ? ORDER BY used LIMIT 1"
        for _ in 0..<Self.mostAtOnce {
            guard browsedBytes > limit, let oldest = try row(database, next, [.number(spared)]) else { return false }
            try database.run("DELETE FROM tile WHERE rowid = ?", [.number(oldest.id)])
            browsedBytes -= oldest.size
        }
        return browsedBytes > limit
    }

    /// The first tile of the query.
    private func row(_ database: Database, _ query: String, _ key: [Database.Value]) throws -> Row? {
        var first: Row?
        try database.run(query, key) { row in
            first = Row(row)
            return false
        }
        return first
    }

    @discardableResult
    private func attempt<Result>(_ use: (Database) throws -> Result) -> Result? {
        file.attempt(prepare: { try prepare($0) }, use)
    }

    private func prepare(_ database: Database) throws {
        // The data come last, so that a search doesn't read them.
        try database.run(
            """
            CREATE TABLE IF NOT EXISTS tile (
                z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
                size INTEGER NOT NULL, used INTEGER NOT NULL, fresh_until INTEGER NOT NULL,
                etag TEXT, last_modified TEXT, data BLOB
            )
            """)
        try database.run("CREATE UNIQUE INDEX IF NOT EXISTS tile_id ON tile (z, x, y)")
        try database.run("CREATE INDEX IF NOT EXISTS tile_used ON tile (used, size)")
        browsedBytes = try database.number("SELECT total(size) FROM tile WHERE used < \(Self.ofRegion)")
        regionBytes = try database.number("SELECT total(size) FROM tile WHERE used >= \(Self.ofRegion)")
        let last = try database.number("SELECT max(used) FROM tile WHERE used < \(Self.ofRegion)")
        uses = max(Self.firstUse, last, try database.number("SELECT max(used) FROM tile") - Self.ofRegion)
        try count(database)
        openings += 1
    }
}

extension TileId {
    fileprivate var key: [Database.Value] { [z, x, y].map { .number(Int64($0)) } }
}

extension TileRange {
    fileprivate var key: [Database.Value] { [z, west, east, north, south].map { .number(Int64($0)) } }
}
