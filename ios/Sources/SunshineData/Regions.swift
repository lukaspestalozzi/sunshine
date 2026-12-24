// The records of the offline regions in `tiles.sqlite` (REG-3 to REG-6).
import SunshineCore
import SunshinePlatform

/// A region as it is stored.
public struct RegionRecord: Sendable, Hashable, Identifiable {
  public var id: Int64
  /// The view of the map when `Settings` was opened: its centre is the region's name.
  public var centre: LatLon
  public var mapZoom: Double
  public var widthPt, heightPt: Double
  /// All its tiles, and those that are stored or known to be missing.
  public var tiles, tilesDone: Int
  /// The bytes of its tiles.
  public var bytes: Int64
  /// The date on which its last tile came; nil while it is incomplete.
  public var completedOn: CivilDate?

  public init(
    id: Int64, centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, tiles: Int, tilesDone: Int = 0,
    bytes: Int64 = 0, completedOn: CivilDate? = nil
  ) {
    self.id = id
    self.centre = centre
    self.mapZoom = mapZoom
    self.widthPt = widthPt
    self.heightPt = heightPt
    self.tiles = tiles
    self.tilesDone = tilesDone
    self.bytes = bytes
    self.completedOn = completedOn
  }
}

/// The table of the regions, beside those of `TileTables`. What a region needs stands in `claims`,
/// written with the region itself; what it has is read from `tiles`.
///
/// `AUTOINCREMENT`: the id of a removed region is never given again, so what comes late for the old
/// one cannot meet a new one. For the same reason a region that is gone gets no claims.
public enum RegionTables {
  /// Creates what is missing, also of `TileTables`; cheap when nothing is.
  public static func create(in database: SQLiteDatabase) throws {
    try TileTables.create(in: database)
    try database.execute(schema)
  }

  private static let schema = """
    CREATE TABLE IF NOT EXISTS regions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, lat REAL NOT NULL, lon REAL NOT NULL, map_zoom REAL NOT NULL,
      width_pt REAL NOT NULL, height_pt REAL NOT NULL, tiles INTEGER NOT NULL, completed_on TEXT);
    CREATE TRIGGER IF NOT EXISTS claim_of_no_region BEFORE INSERT ON claims
      WHEN NOT EXISTS (SELECT 1 FROM regions WHERE id = new.region)
      BEGIN SELECT RAISE(IGNORE); END;
    """
}

@MainActor public final class Regions: Service {
  private let platform: Platform
  private let database: SQLiteDatabase?
  /// The regions whose removal was asked for. A result that was read before is heard after it, and
  /// must not bring them back.
  private var removed: Set<Int64> = []
  private var hasEnded = false

  /// `database`: `Databases.tiles`.
  public init(platform: Platform, database: SQLiteDatabase?) {
    self.platform = platform
    self.database = database
    job("create the regions", ()) { _ in
    } then: { _ in
    }
  }

  /// Every region, the last added first; nil when they could not be read, which says nothing of them. It
  /// counts the stored tiles, so a download that shows its progress counts its own tiles in between.
  public func all(_ done: @escaping @MainActor ([RegionRecord]?) -> Void) {
    // Without a database there is no region.
    guard database != nil else { return answer("the regions") { done([]) } }
    job("the regions", nil) { database -> [RegionRecord]? in
      try database.query(
        """
        SELECT r.id, r.lat, r.lon, r.map_zoom, r.width_pt, r.height_pt, r.tiles, r.completed_on,
            COUNT(t.id), TOTAL(t.bytes)
          FROM regions r LEFT JOIN claims c ON c.region = r.id
            LEFT JOIN tiles t ON t.kind = c.kind AND t.z = c.z AND t.x = c.x AND t.y = c.y
          GROUP BY r.id ORDER BY r.id DESC
        """
      ) { row in
        RegionRecord(
          id: row[0].integer ?? 0, centre: LatLon(lat: row[1].real ?? 0, lon: row[2].real ?? 0),
          mapZoom: row[3].real ?? 0, widthPt: row[4].real ?? 0, heightPt: row[5].real ?? 0,
          tiles: Int(row[6].integer ?? 0), tilesDone: Int(row[8].integer ?? 0), bytes: Int64(row[9].real ?? 0),
          completedOn: row[7].text.flatMap(Self.date))
      }
    } then: { [weak self] records in
      done(records?.filter { self?.removed.contains($0.id) != true })
    }
  }

  /// Adds a region with its plan. `done`: its id; nil when it could not be stored.
  public func add(
    centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, plan: RegionPlan,
    _ done: @escaping @MainActor (Int64?) -> Void
  ) {
    let values = [centre.lat, centre.lon, mapZoom, widthPt, heightPt].map { SQLiteValue.real($0) }
    job("add a region", nil) { database -> Int64? in
      try database.transaction {
        try database.run(
          "INSERT INTO regions (lat, lon, map_zoom, width_pt, height_pt, tiles) VALUES (?, ?, ?, ?, ?, ?)",
          values + [.integer(Int64(plan.mapTiles.count + plan.elevationTiles.count))])
        let id = database.lastInsertedID
        for (kind, keys) in [(TileKind.map, plan.mapTiles), (.elevation, plan.elevationTiles)] {
          for key in keys {
            try database.run(
              "INSERT INTO claims (region, kind, z, x, y) VALUES (?, ?, ?, ?, ?)",
              [
                .integer(id), .text(kind.rawValue), .integer(Int64(key.z)), .integer(Int64(key.x)),
                .integer(Int64(key.y)),
              ])
          }
        }
        return id
      }
    } then: {
      done($0)
    }
  }

  /// The next tiles of a region that are neither stored nor known to be missing, in the app's order:
  /// the map's, then the elevation's, each by zoom, column and row. None for a removed region; nil when
  /// they could not be read: the region may miss any.
  public func missing(
    of region: Int64, limit: Int, _ done: @escaping @MainActor ([(kind: TileKind, key: TileKey)]?) -> Void
  ) {
    guard database != nil else { return answer("missing tiles") { done([]) } }
    job("missing tiles", nil) { database -> [(kind: TileKind, key: TileKey)]? in
      var found: [(kind: TileKind, key: TileKey)] = []
      for kind in [TileKind.map, .elevation] where found.count < limit {
        // In the order of the table's key, so that it reads no further than it must.
        found += try database.query(
          """
          SELECT z, x, y FROM claims c WHERE region = ? AND kind = ? AND NOT EXISTS
              (SELECT 1 FROM tiles t WHERE t.kind = c.kind AND t.z = c.z AND t.x = c.x AND t.y = c.y)
            ORDER BY z, x, y LIMIT ?
          """, [.integer(region), .text(kind.rawValue), .integer(Int64(limit - found.count))]
        ) { row in
          (kind, TileKey(z: Int(row[0].integer ?? 0), x: Int(row[1].integer ?? 0), y: Int(row[2].integer ?? 0)))
        }
      }
      return found
    } then: { [weak self] tiles in
      done(self?.removed.contains(region) == true ? [] : tiles)
    }
  }

  /// Notes the date on which a region became complete. A region that has one keeps it.
  public func complete(_ region: Int64, on date: CivilDate) {
    job("complete a region", ()) { database in
      try database.run(
        "UPDATE regions SET completed_on = ? WHERE id = ? AND completed_on IS NULL",
        [.text(date.description), .integer(region)])
    } then: { _ in
    }
  }

  /// Removes a region and its claims, both or neither. From now on nothing gives this region,
  /// unless the removal fails. `done`: whether it is gone. Its tiles that no other region needs are
  /// browsed tiles then: the caller calls `TileStore.release(region:)`, which holds them within
  /// their limit (REG-7).
  public func remove(_ region: Int64, _ done: @escaping @MainActor (Bool) -> Void) {
    // Without a database there is no region.
    guard database != nil else { return platform.tasks.main("no region to remove") { done(true) } }
    removed.insert(region)
    let storage = platform.storage
    job("remove a region", false) { database in
      try database.transaction {
        try database.run("DELETE FROM regions WHERE id = ?", [.integer(region)])
        try database.run("DELETE FROM claims WHERE region = ?", [.integer(region)])
        try storage.checkpoint(.removeRegion(region))
      }
      return true
    } then: { [weak self] isGone in
      if !isGone { self?.removed.remove(region) }
      done(isGone)
    }
  }

  public func shutDown() { hasEnded = true }

  /// `YYYY-MM-DD`.
  nonisolated private static func date(_ text: String) -> CivilDate? {
    let parts = text.split(separator: "-").compactMap { Int($0) }
    return parts.count == 3 ? CivilDate(year: parts[0], month: parts[1], day: parts[2]) : nil
  }

  /// The answer where there is no database.
  private func answer(_ label: String, _ then: @escaping @MainActor () -> Void) {
    if !hasEnded { platform.tasks.main(label, then) }
  }

  /// Runs `work` on the database's thread, after every job that was asked for before. `failed`: the
  /// result without a database, or after an error.
  private func job<T: Sendable>(
    _ label: String, _ failed: T, _ work: @escaping @Sendable (SQLiteDatabase) throws -> T,
    then: @escaping @MainActor (T) -> Void
  ) {
    guard !hasEnded else { return }
    guard let database else { return platform.tasks.main(label) { then(failed) } }
    platform.tasks.io(
      label, database,
      { database in
        do {
          try RegionTables.create(in: database)
          return try work(database)
        } catch {
          return failed
        }
      }, then: then)
  }
}
