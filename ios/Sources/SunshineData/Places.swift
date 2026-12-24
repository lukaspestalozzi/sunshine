// Saved places, answers and recent entries in `places.sqlite` (FIND-5, FIND-8).
import Foundation
import SunshineCore
import SunshinePlatform

/// The tables of `places.sqlite`.
///
/// - `places`: each map object once. `saved`: when the answer came that saved it last (ms); by
///   (`saved`, `id`) the first is the one saved longest ago. `words`: the words of the title as
///   `matches` compares them, each after a space. The edges of its extent are NULL without one.
/// - `answers`: each text, as NETW-7 sends it, at each bias, in tenths of a degree, once. `places`:
///   its `[Place]` as JSON, so that an answer stays whole when a place is removed.
/// - `recent`: the recent entries as JSON, the most recent one with `position` 0.
public enum PlacesTables {
  /// Creates what is missing; cheap when nothing is.
  public static func create(in database: SQLiteDatabase) throws {
    if try database.query("PRAGMA user_version", [], { $0[0].integer }) == [1] { return }
    try database.transaction { try database.execute(schema) }
  }

  /// Writes an answer to a text at a bias, both as NETW-7 sends them, and each of its places, in
  /// place of what was saved of them before.
  public static func save(
    _ places: [Place], to text: String, bias: LatLon, receivedAt: Instant, in database: SQLiteDatabase
  ) throws {
    let received = SQLiteValue.integer(receivedAt.ms)
    for place in places {
      let words = searchWords(place.title).map { " \($0)" }.joined()
      let extent = place.extent.map { [$0.west, $0.south, $0.east, $0.north].map(SQLiteValue.real) }
      try database.run(
        """
        INSERT OR REPLACE INTO places (osm, title, line, lat, lon, west, south, east, north, words, saved)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
          .text(place.osmID), .text(place.title), .text(place.line), .real(place.position.lat),
          .real(place.position.lon),
        ] + (extent ?? Array(repeating: .null, count: 4)) + [.text(words), received])
    }
    try database.run(
      "INSERT OR REPLACE INTO answers (text, lat, lon, places, received) VALUES (?, ?, ?, ?, ?)",
      key(text, bias) + [.blob(try JSONEncoder().encode(places)), received])
  }

  /// Removes what was saved longest ago until at most so many places and answers are left (FIND-5).
  public static func trim(to limit: Int = 20_000, in database: SQLiteDatabase) throws {
    for (table, age) in [("places", "saved"), ("answers", "received")] {
      try database.run(
        """
        DELETE FROM \(table) WHERE id IN
          (SELECT id FROM \(table) ORDER BY \(age) DESC, id DESC LIMIT -1 OFFSET \(limit))
        """)
    }
  }

  /// The text and the bias as the request has them.
  static func key(_ text: String, _ bias: LatLon) -> [SQLiteValue] {
    photonQuery(text: text, bias: bias).prefix(3).map { .text($0.value) }
  }

  private static let schema = """
    CREATE TABLE places (
      id INTEGER PRIMARY KEY AUTOINCREMENT, osm TEXT NOT NULL UNIQUE, title TEXT NOT NULL, line TEXT NOT NULL,
      lat REAL NOT NULL, lon REAL NOT NULL, west REAL, south REAL, east REAL, north REAL,
      words TEXT NOT NULL, saved INTEGER NOT NULL);
    CREATE INDEX places_by_age ON places (saved, id);
    CREATE TABLE answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, lat TEXT NOT NULL, lon TEXT NOT NULL,
      places BLOB NOT NULL, received INTEGER NOT NULL, UNIQUE (text, lat, lon));
    CREATE INDEX answers_by_age ON answers (received, id);
    CREATE TABLE recent (position INTEGER PRIMARY KEY, entry BLOB NOT NULL);
    PRAGMA user_version = 1;
    """
}

@MainActor public final class Places: Service {
  private let platform: Platform
  private let database: SQLiteDatabase?
  private var hasEnded = false

  /// `database`: `Databases.places`.
  public init(platform: Platform, database: SQLiteDatabase?) {
    self.platform = platform
    self.database = database
  }

  /// Saves an answer to a text at a bias, both as NETW-7 sends them, and each of its places.
  public func save(answer places: [Place], to text: String, bias: LatLon, receivedAt: Instant) {
    job("save an answer", ()) { database in
      try database.transaction {
        try PlacesTables.save(places, to: text, bias: bias, receivedAt: receivedAt, in: database)
        try PlacesTables.trim(in: database)
      }
    } then: { _ in
    }
  }

  /// The saved answer to a text at a bias that is younger than `maxAgeMs`; nil when there is none.
  /// Its places are all that the answer had: the list takes `mergeAndCap` of them.
  public func answer(
    to text: String, bias: LatLon, maxAgeMs: Int64, _ done: @escaping @MainActor ([Place]?) -> Void
  ) {
    let key = PlacesTables.key(text, bias)
    let now = platform.clock.now
    job("a saved answer", nil) { database -> [Place]? in
      // An answer from the future has no age: the device's clock was wrong once.
      try database.query(
        "SELECT places FROM answers WHERE text = ? AND lat = ? AND lon = ? AND received > ? AND received <= ?",
        key + [.integer((now - maxAgeMs).ms), .integer(now.ms)]
      ) { row in
        try JSONDecoder().decode([Place].self, from: row[0].blob ?? Data())
      }.first
    } then: {
      done($0)
    }
  }

  /// The saved places that match the typed words, the nearest to `near` first, as the list shows
  /// them: those of one name near each other are one, and at most 10 (FIND-4).
  public func matching(_ words: String, near: LatLon, _ done: @escaping @MainActor ([Place]) -> Void) {
    let words = searchWords(words)
    job("saved places", []) { database -> [Place] in
      guard !words.isEmpty else { return [] }
      let condition = words.map { _ in "instr(words, ?) > 0" }.joined(separator: " AND ")
      let found = try database.query(
        """
        SELECT osm, title, line, lat, lon, west, south, east, north FROM places
          WHERE \(condition) ORDER BY saved DESC, id DESC
        """, words.map { .text(" \($0)") }, Self.place)
      // Of two at one distance, the one that was saved last is the first.
      let nearest = found.enumerated()
        .map { (place: $0.element, key: (distanceMetres(near, $0.element.position), $0.offset)) }
        .sorted { $0.key < $1.key }
      // Merged before it is cut: many objects of one name do not keep a farther place off the list.
      return mergeAndCap(nearest.map(\.place))
    } then: {
      done($0)
    }
  }

  /// The recent entries, the most recent first.
  public func recent(_ done: @escaping @MainActor ([RecentEntry]) -> Void) {
    job("recent entries", []) {
      try Self.recentEntries($0)
    } then: {
      done($0)
    }
  }

  /// Records a recent entry (FIND-8).
  public func record(_ entry: RecentEntry) {
    job("record a recent entry", ()) { database in
      try database.transaction {
        let entries = recording(entry, in: try Self.recentEntries(database))
        try database.run("DELETE FROM recent")
        for (position, entry) in entries.enumerated() {
          try database.run(
            "INSERT INTO recent (position, entry) VALUES (?, ?)",
            [.integer(Int64(position)), .blob(try JSONEncoder().encode(entry))])
        }
      }
    } then: { _ in
    }
  }

  /// Removes places, answers and recent entries. `done`: whether all are gone.
  public func clear(_ done: @escaping @MainActor (Bool) -> Void) {
    // Without a database nothing is saved, so nothing is left.
    guard database != nil else { return platform.tasks.main("nothing to clear") { done(true) } }
    let storage = platform.storage
    job("clear the saved places", false) { database in
      try database.transaction {
        try database.execute("DELETE FROM places; DELETE FROM answers; DELETE FROM recent")
        try storage.checkpoint(.removePlaces)
      }
      // The file gives the space back, and what it held is gone from it.
      try? database.execute("VACUUM; PRAGMA wal_checkpoint(TRUNCATE)")
      return true
    } then: {
      done($0)
    }
  }

  public func shutDown() { hasEnded = true }

  nonisolated private static func place(_ row: SQLiteRow) -> Place {
    let edges = (5...8).compactMap { row[$0].real }
    return Place(
      osmID: row[0].text ?? "", title: row[1].text ?? "", line: row[2].text ?? "",
      position: LatLon(lat: row[3].real ?? 0, lon: row[4].real ?? 0),
      extent: edges.count == 4
        ? Place.Extent(west: edges[0], south: edges[1], east: edges[2], north: edges[3]) : nil)
  }

  /// An entry that cannot be read is left out.
  nonisolated private static func recentEntries(_ database: SQLiteDatabase) throws -> [RecentEntry] {
    try database.query("SELECT entry FROM recent ORDER BY position") { row in
      try? JSONDecoder().decode(RecentEntry.self, from: row[0].blob ?? Data())
    }.compactMap { $0 }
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
          try PlacesTables.create(in: database)
          return try work(database)
        } catch {
          return failed
        }
      }, then: then)
  }
}
