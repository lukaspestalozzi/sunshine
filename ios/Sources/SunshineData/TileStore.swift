// The kept tiles and stored 404s in `tiles.sqlite` (REG-1, REG-7, KEEP-2, KEEP-4, NETW-5).
import Foundation
import SunshineCore
import SunshinePlatform

/// A tile, or a 404, as it is stored.
public struct KeptTile: Sendable, Hashable {
  /// nil when the server does not publish the tile.
  public var body: Data?
  public var notPublished: Bool
  public var freshUntil: Instant
  public var etag, lastModified: String?

  public init(
    body: Data?, notPublished: Bool, freshUntil: Instant, etag: String? = nil, lastModified: String? = nil
  ) {
    self.body = body
    self.notPublished = notPublished
    self.freshUntil = freshUntil
    self.etag = etag
    self.lastModified = lastModified
  }

  /// The validators that a request for this tile sends (NETW-5): its ETag, else its Last-Modified.
  public var sentValidators: (etag: String?, lastModified: String?) {
    etag.map { ($0, nil) } ?? (nil, lastModified)
  }

  /// The headers of a conditional request; empty when the tile has no validator.
  var conditions: [String: String] {
    if let etag { return ["If-None-Match": etag] }
    return lastModified.map { ["If-Modified-Since": $0] } ?? [:]
  }
}

/// The tables of the kept tiles. `Regions` reads them for a region's progress; it may add and remove
/// rows of `claims` in its own transactions, and never writes the others.
///
/// - `tiles`: a row for each kept tile and each stored 404. `bytes` is the size of its body, `used`
///   when it was used last (ms), `claims` how many regions claim it: 0 makes it a browsed tile.
/// - `bodies`: the file of a tile, by the tile's `id`; apart, so that a tile can be marked as used
///   without writing its file again.
/// - `claims`: the tiles that a region needs, stored or not. A region's id must never be used again.
/// - `sizes`: the bytes of each kind, all and browsed. The triggers keep it and `tiles.claims`
///   right within the transaction of every change, so nothing has to be counted.
public enum TileTables {
  /// Creates what is missing; cheap when nothing is.
  public static func create(in database: SQLiteDatabase) throws {
    if try database.query("PRAGMA user_version", [], { $0[0].integer }) == [1] { return }
    // The file gives back the space of removed tiles; only a file without tables takes the setting
    // without being written anew.
    if try database.query("PRAGMA auto_vacuum", [], { $0[0].integer }) != [2] {
      try database.execute("PRAGMA auto_vacuum = INCREMENTAL")
      try database.execute("VACUUM")
    }
    try database.transaction { try database.execute(schema) }
  }

  private static let schema = """
    CREATE TABLE tiles (
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
      not_published INTEGER NOT NULL, bytes INTEGER NOT NULL, fresh_until INTEGER NOT NULL,
      etag TEXT, last_modified TEXT, used INTEGER NOT NULL, claims INTEGER NOT NULL DEFAULT 0,
      UNIQUE (kind, z, x, y));
    CREATE INDEX browsed_tiles ON tiles (kind, used) WHERE claims = 0;
    CREATE TABLE bodies (id INTEGER PRIMARY KEY, body BLOB NOT NULL);
    CREATE TABLE claims (
      region INTEGER NOT NULL, kind TEXT NOT NULL, z INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
      PRIMARY KEY (region, kind, z, x, y)) WITHOUT ROWID;
    CREATE INDEX claims_of_a_tile ON claims (kind, z, x, y);
    CREATE TABLE sizes (kind TEXT PRIMARY KEY, bytes INTEGER NOT NULL, browsed INTEGER NOT NULL);
    INSERT INTO sizes VALUES ('map', 0, 0), ('elevation', 0, 0);

    CREATE TRIGGER tile_added AFTER INSERT ON tiles BEGIN
      UPDATE sizes SET bytes = bytes + new.bytes, browsed = browsed + (new.claims = 0) * new.bytes
        WHERE kind = new.kind;
    END;
    CREATE TRIGGER tile_changed AFTER UPDATE OF bytes, claims ON tiles BEGIN
      UPDATE sizes SET bytes = bytes + new.bytes - old.bytes,
        browsed = browsed + (new.claims = 0) * new.bytes - (old.claims = 0) * old.bytes
        WHERE kind = new.kind;
    END;
    CREATE TRIGGER tile_removed AFTER DELETE ON tiles BEGIN
      DELETE FROM bodies WHERE id = old.id;
      UPDATE sizes SET bytes = bytes - old.bytes, browsed = browsed - (old.claims = 0) * old.bytes
        WHERE kind = old.kind;
    END;
    CREATE TRIGGER claim_added AFTER INSERT ON claims BEGIN
      UPDATE tiles SET claims = claims + 1 WHERE kind = new.kind AND z = new.z AND x = new.x AND y = new.y;
    END;
    CREATE TRIGGER claim_removed AFTER DELETE ON claims BEGIN
      UPDATE tiles SET claims = claims - 1 WHERE kind = old.kind AND z = old.z AND x = old.x AND y = old.y;
    END;
    PRAGMA user_version = 1;
    """
}

@MainActor public final class TileStore: Service {
  private struct Used: Sendable {
    var kind: TileKind
    var key: TileKey
    var at: Instant
  }

  private let platform: Platform
  private let database: SQLiteDatabase?
  /// The limit of the browsed tiles of each kind, in bytes (CFG-1's default until it is set).
  private var limit: Int64 = 512 << 20
  /// The tiles read since the last write of their uses: one write for many, because each write waits
  /// for the disk.
  private var used: [Used] = []
  private var usesTimer: Cancel?
  private var hasEnded = false

  /// `database`: `Databases.tiles`.
  public init(platform: Platform, database: SQLiteDatabase?) {
    self.platform = platform
    self.database = database
    // Also for `Regions`, whose jobs come after this one.
    write("create the tables") { _ in }
  }

  /// Reads a kept tile and marks it as used now; nil when there is none.
  public func read(_ kind: TileKind, _ key: TileKey, _ done: @escaping @MainActor (KeptTile?) -> Void) {
    // One statement: the row and its body are of one answer, whatever is written meanwhile.
    let sql = """
      SELECT body, not_published, fresh_until, etag, last_modified FROM tiles LEFT JOIN bodies USING (id)
        WHERE kind = ? AND z = ? AND x = ? AND y = ?
      """
    job("read a tile", nil) { database -> KeptTile? in
      try database.query(sql, Self.values(kind, key)) { row in
        KeptTile(
          body: row[0].blob, notPublished: row[1].integer == 1, freshUntil: Instant(ms: row[2].integer ?? 0),
          etag: row[3].text, lastModified: row[4].text)
      }.first { $0.notPublished || $0.body != nil }
    } then: { [weak self] kept in
      if kept != nil { self?.wasUsed(kind, key) }
      done(kept)
    }
  }

  /// Keeps an answer with status 200 or 404. `done`: whether it is stored.
  public func keep(
    _ kind: TileKind, _ key: TileKey, _ answer: Answer, _ done: @escaping @MainActor (Bool) -> Void
  ) {
    guard answer.status == 200 || answer.status == 404 else {
      return platform.tasks.main("keep no tile") { done(false) }
    }
    let body = answer.status == 200 ? answer.body : nil
    let tile = Self.values(kind, key)
    let row: [SQLiteValue] = [
      .integer(body == nil ? 1 : 0), .integer(Int64(body?.count ?? 0)), .integer(freshUntil(answer).ms),
      header("ETag", of: answer.headers).map { .text($0) } ?? .null,
      header("Last-Modified", of: answer.headers).map { .text($0) } ?? .null, .integer(answer.receivedAt.ms),
    ]
    let storage = platform.storage
    write("keep a tile", browsed: kind) { database in
      try database.run(
        """
        INSERT INTO tiles (kind, z, x, y, not_published, bytes, fresh_until, etag, last_modified, used, claims)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            (SELECT COUNT(*) FROM claims WHERE kind = ? AND z = ? AND x = ? AND y = ?))
          ON CONFLICT DO UPDATE SET not_published = excluded.not_published, bytes = excluded.bytes,
            fresh_until = excluded.fresh_until, etag = excluded.etag, last_modified = excluded.last_modified,
            used = MAX(used, excluded.used)
        """, tile + row + tile)
      let id = "(SELECT id FROM tiles WHERE kind = ? AND z = ? AND x = ? AND y = ?)"
      if let body {
        try database.run("INSERT OR REPLACE INTO bodies (id, body) VALUES (\(id), ?)", tile + [.blob(body)])
      } else {
        try database.run("DELETE FROM bodies WHERE id = \(id)", tile)
      }
      try storage.checkpoint(.keepTile(kind, key))
    } then: {
      done($0)
    }
  }

  /// Makes a stored tile fresh again after a 304 to a request with these validators. The stored tile
  /// stays as it is when it has others by now: the 304 says nothing about a newer answer.
  public func refresh(
    _ kind: TileKind, _ key: TileKey, sentEtag: String?, sentLastModified: String?, _ answer: Answer
  ) {
    let validator: (sql: String, value: String)
    if let sentEtag {
      validator = ("etag = ?", sentEtag)
    } else if let sentLastModified {
      validator = ("etag IS NULL AND last_modified = ?", sentLastModified)
    } else {
      return
    }
    let values = [.integer(freshUntil(answer).ms)] + Self.values(kind, key) + [.text(validator.value)]
    write("refresh a tile") { database in
      try database.run(
        "UPDATE tiles SET fresh_until = ? WHERE kind = ? AND z = ? AND x = ? AND y = ? AND \(validator.sql)", values)
    }
  }

  /// The bytes of the tiles of each kind, regions included (KEEP-4).
  public func sizes(_ done: @escaping @MainActor ([TileKind: Int64]) -> Void) {
    job("tile sizes", [:]) { database in
      let rows = try database.query("SELECT kind, bytes FROM sizes") { row in
        (TileKind(rawValue: row[0].text ?? ""), row[1].integer ?? 0)
      }
      return Dictionary(uniqueKeysWithValues: rows.compactMap { kind, bytes in kind.map { ($0, bytes) } })
    } then: {
      done($0)
    }
  }

  /// Removes every tile that no region claims. `done`: whether all are gone.
  public func clearBrowsed(_ done: @escaping @MainActor (Bool) -> Void) {
    // Without a database nothing is kept, so nothing is left.
    guard database != nil else { return platform.tasks.main("nothing to clear") { done(true) } }
    let storage = platform.storage
    write("clear the browsed tiles") { database in
      try database.run("DELETE FROM tiles WHERE claims = 0")
      try storage.checkpoint(.removeTiles)
    } then: { [weak self] isDone in
      done(isDone)
      self?.giveBackSpace()
    }
  }

  /// The limit of the browsed tiles of each kind; lowering it removes tiles at once (REG-7).
  public func setLimit(mib: Int) {
    limit = Int64(mib) << 20
    TileKind.allCases.forEach(trim)
  }

  /// Notes that a region needs these tiles, whether they are stored yet or not.
  public func claim(region: Int64, _ kind: TileKind, _ keys: [TileKey]) {
    write("claim tiles") { database in
      for key in keys {
        try database.run(
          "INSERT OR IGNORE INTO claims (region, kind, z, x, y) VALUES (?, ?, ?, ?, ?)",
          [.integer(region)] + Self.values(kind, key))
      }
    }
  }

  /// Ends a region's claims: its tiles that no other region claims become browsed tiles.
  public func release(region: Int64) {
    write("release tiles") { database in
      try database.run("DELETE FROM claims WHERE region = ?", [.integer(region)])
    }
    TileKind.allCases.forEach(trim)
  }

  public func enteredBackground() { writeUses() }

  public func shutDown() {
    writeUses()
    hasEnded = true
  }

  // MARK: Browsed tiles (REG-7)

  /// Removes the least recently used browsed tiles of a kind until the rest is within the limit.
  private func trim(_ kind: TileKind) {
    writeUses()
    let (limit, storage) = (limit, platform.storage)
    job("trim the browsed tiles", false) {
      try Self.trim(kind, to: limit, $0, storage)
    } then: { [weak self] in
      if $0 { self?.giveBackSpace() }
    }
  }

  /// Whether it has removed any.
  nonisolated private static func trim(
    _ kind: TileKind, to limit: Int64, _ database: SQLiteDatabase, _ storage: any Storage
  ) throws -> Bool {
    func browsed() throws -> Int64 {
      try database.query("SELECT browsed FROM sizes WHERE kind = ?", [.text(kind.rawValue)]) { $0[0].integer ?? 0 }
        .first ?? 0
    }
    guard try browsed() > limit else { return false }
    try database.transaction {
      while try browsed() > limit {
        let removed = try database.run(
          """
          DELETE FROM tiles WHERE id =
            (SELECT id FROM tiles WHERE kind = ? AND claims = 0 ORDER BY used, id LIMIT 1)
          """, [.text(kind.rawValue)])
        if removed == 0 { break }
      }
      try storage.checkpoint(.removeTiles)
    }
    return true
  }

  /// Makes the file smaller after a large removal, a piece at a time, so that reads come in between.
  private func giveBackSpace() {
    job("give back space", false) { database in
      let free = try database.query("PRAGMA freelist_count") { $0[0].integer ?? 0 }.first ?? 0
      // Up to 16 MiB of 4 KiB pages stay for the next tiles.
      guard free > 4096 else { return false }
      try database.execute("PRAGMA incremental_vacuum(2048)")
      return true
    } then: { [weak self] hasMore in
      if hasMore { self?.giveBackSpace() }
    }
  }

  // MARK: Uses

  private func wasUsed(_ kind: TileKind, _ key: TileKey) {
    let now = platform.clock.now
    platform.hook?.tileRead(kind, key, at: now)
    used.append(Used(kind: kind, key: key, at: now))
    if usesTimer == nil, !hasEnded {
      usesTimer = platform.clock.after(1000, "write the uses of tiles") { [weak self] in self?.writeUses() }
    }
  }

  private func writeUses() {
    usesTimer?.cancel()
    usesTimer = nil
    guard !used.isEmpty else { return }
    let used = used
    self.used = []
    write("write the uses of tiles") { database in
      for tile in used {
        try database.run(
          "UPDATE tiles SET used = MAX(used, ?) WHERE kind = ? AND z = ? AND x = ? AND y = ?",
          [.integer(tile.at.ms)] + Self.values(tile.kind, tile.key))
      }
    }
  }

  // MARK: Jobs

  /// Runs `work` on the database's thread, where the jobs follow each other in the order of the
  /// calls. `failed`: the result without a database, or after an error.
  private func job<T: Sendable>(
    _ label: String, _ failed: T, _ work: @escaping @Sendable (SQLiteDatabase) throws -> T,
    then: @escaping @MainActor (T) -> Void
  ) {
    guard let database, !hasEnded else {
      if !hasEnded { platform.tasks.main(label) { then(failed) } }
      return
    }
    platform.tasks.io(
      label, database,
      { database in
        do {
          try TileTables.create(in: database)
          return try work(database)
        } catch {
          return failed
        }
      }, then: then)
  }

  /// Runs `work` as one transaction. `browsed`: afterwards this kind is held within its limit.
  private func write(
    _ label: String, browsed kind: TileKind? = nil, _ work: @escaping @Sendable (SQLiteDatabase) throws -> Void,
    then: @escaping @MainActor (Bool) -> Void = { _ in }
  ) {
    // The uses decide what the limit removes.
    if kind != nil { writeUses() }
    let (limit, storage) = (limit, platform.storage)
    job(label, false) { database in
      try database.transaction { try work(database) }
      // A tile is kept also where another cannot be removed; the next one tries again.
      if let kind { _ = try? Self.trim(kind, to: limit, database, storage) }
      return true
    } then: {
      then($0)
    }
  }

  nonisolated private static func values(_ kind: TileKind, _ key: TileKey) -> [SQLiteValue] {
    [.text(kind.rawValue), .integer(Int64(key.z)), .integer(Int64(key.x)), .integer(Int64(key.y))]
  }
}
