import Foundation

/// A tile of a server.
struct TileId: Hashable {
    let z: Int
    let x: Int
    let y: Int
}

/// A tile as the server gave it (NETW-5).
struct KeptTile {
    /// Nothing for a tile that is not published.
    let data: Data?
    let freshUntil: Date
    let etag: String?
    let lastModified: String?

    /// What it means for the app.
    func answer(from origin: Origin) -> TileAnswer { data.map { .tile($0, origin) } ?? .notPublished }
}

/// The tiles of one server that the phone keeps (REG-1, KEEP-1, KEEP-2). Android has the same store in `TileStore.kt`.
///
/// On a failure, a tile that can't be read is not kept, and one that can't be written is used without being kept.
actor TileStore {
    private static let place = "WHERE z = ? AND x = ? AND y = ?"
    private static let mostAtOnce = 100

    private let file: DatabaseFile
    private var limitBytes: Int64
    /// The bytes of all tiles.
    private var size: Int64 = 0
    /// Counts the uses, so that the tile with the lowest number is the least recently used one.
    private var uses: Int64 = 0

    init(_ file: URL, limitBytes: Int64) {
        self.file = DatabaseFile(file)
        self.limitBytes = limitBytes
    }

    /// The tile, if it is kept. It then counts as used.
    func find(_ id: TileId) -> KeptTile? {
        var found: (row: Int64, tile: KeptTile)?
        attempt { database in
            try database.run("SELECT rowid, fresh_until, etag, last_modified, data FROM tile \(Self.place)", id.key) { row in
                let freshUntil = Date(timeIntervalSince1970: Double(row.number(1)) / 1000)
                found = (row.number(0), KeptTile(data: row.data(4), freshUntil: freshUntil, etag: row.text(2), lastModified: row.text(3)))
                return false
            }
        }
        guard let found else { return nil }
        // On a full phone this fails, and the tile is there all the same.
        attempt { database in
            uses += 1
            try database.run("UPDATE tile SET used = ? WHERE rowid = ?", [.number(uses), .number(found.row)])
        }
        return found.tile
    }

    /// Keeps a tile in place of the one before, and removes the least recently used ones beyond the limit (REG-7).
    ///
    /// Each statement stands for itself: when one fails, the store is right as it is then.
    func keep(_ id: TileId, _ tile: KeptTile) {
        attempt { database in
            let bytes = Int64(tile.data?.count ?? 0)
            // The rows of a table begin at 1.
            let (replaced, replacedBytes) = try place(database, "SELECT rowid, size FROM tile \(Self.place)", id.key) ?? (0, 0)
            let more = bytes - replacedBytes
            try makeRoom(database, for: more, sparing: replaced)
            uses += 1
            try database.run(
                """
                INSERT OR REPLACE INTO tile (z, x, y, size, used, fresh_until, etag, last_modified, data)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id.key + [
                    .number(bytes), .number(uses), .number(Int64(tile.freshUntil.timeIntervalSince1970 * 1000)),
                    .text(tile.etag), .text(tile.lastModified), .data(tile.data),
                ])
            size += more
        }
    }

    /// Keeps at most this much from now on. What is beyond it goes in steps, so that tiles can be had in between.
    func limit(_ bytes: Int64) async {
        limitBytes = bytes
        while shrink() { await Task.yield() }
    }

    /// Removes some of the tiles that are beyond the limit. Says whether there are more of them.
    private func shrink() -> Bool {
        var isMore = false
        attempt { database in
            if size <= limitBytes { return }
            isMore = try makeRoom(database)
            // Only then the file gets smaller.
            if !isMore { try database.run("PRAGMA wal_checkpoint(TRUNCATE)") }
        }
        return isMore
    }

    /// Removes all tiles, and says whether none is left.
    func clear() -> Bool { file.clear() }

    /// Removes the least recently used tiles, until so many more bytes have room, but only so many that nobody waits long.
    /// Says whether it has to go on.
    @discardableResult
    private func makeRoom(_ database: Database, for more: Int64 = 0, sparing spared: Int64 = 0) throws -> Bool {
        for _ in 0..<Self.mostAtOnce {
            guard size + more > limitBytes,
                let (oldest, bytes) = try place(database, "SELECT rowid, size FROM tile WHERE rowid != ? ORDER BY used LIMIT 1", [.number(spared)])
            else { return false }
            try database.run("DELETE FROM tile WHERE rowid = ?", [.number(oldest)])
            size -= bytes
        }
        return size + more > limitBytes
    }

    /// The first tile of the query, with its bytes.
    private func place(_ database: Database, _ query: String, _ key: [Database.Value]) throws -> (row: Int64, bytes: Int64)? {
        var first: (Int64, Int64)?
        try database.run(query, key) { row in
            first = (row.number(0), row.number(1))
            return false
        }
        return first
    }

    private func attempt(_ use: (Database) throws -> Void) {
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
        try database.run("SELECT total(size), max(used) FROM tile") { row in
            size = row.number(0)
            uses = row.number(1)
            return true
        }
    }
}

extension TileId {
    fileprivate var key: [Database.Value] { [.number(Int64(z)), .number(Int64(x)), .number(Int64(y))] }
}
