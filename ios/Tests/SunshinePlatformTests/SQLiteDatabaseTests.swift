import Foundation
import SunshinePlatform
import Synchronization
import Testing

/// The databases (design D1, D5.1): what is written is read back exactly, and a transaction is kept
/// as a whole or not at all (KEEP-2).
final class SQLiteDatabaseTests {
  private let storage = FakeStorage()

  deinit { storage.cleanUp() }

  private func numbers(_ database: SQLiteDatabase) throws -> [Int64] {
    try database.query("SELECT n FROM t ORDER BY n") { $0[0].integer ?? -1 }
  }

  private func table(_ name: String = "a.sqlite") throws -> SQLiteDatabase {
    let database = try storage.database(name)
    try database.execute("CREATE TABLE IF NOT EXISTS t (n INTEGER)")
    return database
  }

  @Test func isDurable() throws {
    let database = try table()
    #expect(database.name == "a.sqlite")
    #expect(try database.query("PRAGMA journal_mode") { $0[0].text } == ["wal"])
    #expect(try database.query("PRAGMA synchronous") { $0[0].integer } == [2], "2 is FULL")
    #expect(try database.query("PRAGMA checkpoint_fullfsync") { $0[0].integer } == [1])
  }

  // MARK: A damaged file (STATE-4)

  /// Writes over the file of `a.sqlite`, which holds one row, from `offset` on.
  private func damage(at offset: UInt64, _ bytes: Int) throws {
    let database = try table()
    try database.run("INSERT INTO t VALUES (7)")
    storage.closeAll()
    let file = try #require(FileHandle(forWritingAtPath: database.path))
    try file.seek(toOffset: offset)
    file.write(Data(repeating: 0xA5, count: bytes))
    try file.close()
  }

  private var files: [String] {
    (try? FileManager.default.contentsOfDirectory(atPath: storage.folder).sorted()) ?? []
  }

  /// The header; the header and the schema; the schema alone.
  @Test(arguments: [(0, 100), (0, 4096), (100, 3996)])
  func aDamagedFileIsMadeAnewAndWorks(_ offset: UInt64, _ bytes: Int) throws {
    try damage(at: offset, bytes)
    #expect(try numbers(table()) == [], "the first opening works, without the old rows")
    try table().run("INSERT INTO t VALUES (8)")
    storage.closeAll()
    #expect(try numbers(table()) == [8], "it is made anew once, not at every opening")
    #expect(!files.contains("a.sqlite-damaged"))
  }

  @Test func aFileThatWasCutOffIsMadeAnew() throws {
    let database = try table()
    try database.run("INSERT INTO t VALUES (7)")
    storage.closeAll()
    try #require(FileHandle(forWritingAtPath: database.path)).truncate(atOffset: 4096)
    #expect(try numbers(table()) == [])
  }

  /// Damage beyond the schema shows only in a statement: the next opening makes the file anew.
  @Test func damageThatAStatementFindsIsMadeGoodAtTheNextOpening() throws {
    try damage(at: 4096, 4096)
    let database = try table()
    #expect(throws: SQLiteError.self) { try self.numbers(database) }
    #expect(files.contains("a.sqlite-damaged"))
    storage.closeAll()
    #expect(try numbers(table()) == [])
    #expect(!files.contains("a.sqlite-damaged"))
  }

  /// What may pass deletes nothing: another user of the file, a full disk, a file that cannot be opened.
  @Test func aFailureThatMayPassLeavesTheFileAsItIs() throws {
    let database = try table()
    try database.run("INSERT INTO t VALUES (7)")
    try database.execute("PRAGMA max_page_count = 2")
    #expect(throws: SQLiteError.self) { try database.run("INSERT INTO t VALUES (zeroblob(100000))") }
    #expect(!files.contains("a.sqlite-damaged"))
    storage.closeAll()
    #expect(try numbers(table()) == [7])

    let folder = "\(storage.folder)/b.sqlite"
    try FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: false)
    #expect(throws: SQLiteError.self) { try self.storage.database("b.sqlite") }
    #expect(FileManager.default.fileExists(atPath: folder))
  }

  /// SQLite's numbers: 11 and 26 say damage, with their extended codes; the others may pass.
  @Test func onlyTwoCodesSayDamage() {
    let damage = (0..<100).filter { SQLiteError(code: $0, message: "", sql: "").isDamage }
    #expect(damage == [11, 26])
    #expect(SQLiteError(code: 11 | 2 << 8, message: "", sql: "").isDamage)
    // SQLITE_IOERR_READ, SQLITE_IOERR_AUTH, SQLITE_BUSY_SNAPSHOT, SQLITE_CANTOPEN_FULLPATH.
    for code: Int32 in [10 | 1 << 8, 10 | 28 << 8, 5 | 2 << 8, 14 | 3 << 8] {
      #expect(!SQLiteError(code: code, message: "", sql: "").isDamage)
    }
  }

  @Test func givesEveryValueBackAsItWas() throws {
    let database = try storage.database("values.sqlite")
    try database.execute("CREATE TABLE v (value)")
    let values: [SQLiteValue] = [
      .null, .integer(.min), .integer(.max), .real(0.1), .real(-1e300), .text(""), .text("Mürren · 46°"),
      .text("a\0b"), .text("it's"), .blob(Data()), .blob(Data([0, 255, 0, 1])),
      .blob(Data(repeating: 7, count: 300_000)),
    ]
    for value in values { try database.run("INSERT INTO v VALUES (?)", [value]) }
    #expect(try database.query("SELECT value FROM v ORDER BY rowid") { $0[0] } == values)
    #expect(
      try database.query("SELECT value, 1 FROM v LIMIT 1") { ($0.count, $0[5]) }.first ?? (0, .text("")) == (2, .null))
  }

  @Test func readsAValueAsItsOwnKindOnly() {
    #expect(SQLiteValue.integer(3).integer == 3 && SQLiteValue.integer(3).real == 3)
    #expect(SQLiteValue.real(3).integer == nil && SQLiteValue.real(3).real == 3)
    #expect(SQLiteValue.text("3").integer == nil && SQLiteValue.text("3").text == "3")
    #expect(SQLiteValue.blob(Data([3])).blob == Data([3]) && SQLiteValue.blob(Data([3])).text == nil)
    #expect(SQLiteValue.null.isNull && SQLiteValue.null.real == nil)
  }

  @Test func countsTheRowsThatAStatementChanged() throws {
    let database = try table()
    #expect(try database.run("INSERT INTO t VALUES (1), (2), (3)") == 3)
    #expect(database.lastInsertedID == 3)
    #expect(try database.run("DELETE FROM t WHERE n > ?", [.integer(1)]) == 2)
    #expect(try database.run("DELETE FROM t WHERE n > ?", [.integer(1)]) == 0)
  }

  @Test func aTransactionKeepsAllOrNothing() throws {
    struct Stop: Error {}
    let database = try table()
    let result = try database.transaction {
      try database.run("INSERT INTO t VALUES (1)")
      try database.run("INSERT INTO t VALUES (2)")
      return "kept"
    }
    #expect(result == "kept")
    #expect(throws: Stop.self) {
      try database.transaction {
        try database.run("INSERT INTO t VALUES (3)")
        throw Stop()
      }
    }
    #expect(throws: SQLiteError.self) {
      try database.transaction {
        try database.run("INSERT INTO t VALUES (4)")
        try database.run("INSERT INTO nowhere VALUES (4)")
      }
    }
    #expect(try numbers(database) == [1, 2])
    // An inner transaction belongs to the outer one.
    #expect(throws: Stop.self) {
      try database.transaction {
        try database.transaction { _ = try database.run("INSERT INTO t VALUES (5)") }
        throw Stop()
      }
    }
    #expect(try numbers(database) == [1, 2])
    try database.transaction { _ = try database.run("INSERT INTO t VALUES (6)") }
    #expect(try numbers(database) == [1, 2, 6])
  }

  /// What another process would find if this one ended now: a copy of the files as they are.
  private func afterAnEndNow(_ database: SQLiteDatabase, _ name: String) throws -> SQLiteDatabase {
    let copy = "\(storage.folder)/\(name)"
    for suffix in ["", "-wal"] where FileManager.default.fileExists(atPath: database.path + suffix) {
      try FileManager.default.copyItem(atPath: database.path + suffix, toPath: copy + suffix)
    }
    return try storage.database(name)
  }

  @Test func anEndOfTheProcessLeavesWholeTransactions() throws {
    let database = try storage.database("tiles.sqlite")
    try database.execute("PRAGMA cache_size = 1; CREATE TABLE t (n INTEGER, body BLOB)")
    let body = SQLiteValue.blob(Data(repeating: 1, count: 200_000))
    try database.run("INSERT INTO t VALUES (1, ?)", [body])
    // The database was never closed: the commit itself put the row into the files.
    let before = try afterAnEndNow(database, "before.sqlite")
    #expect(try before.query("SELECT n, length(body) FROM t") { [$0[0].integer, $0[1].integer] } == [[1, 200_000]])
    try database.transaction {
      try database.run("INSERT INTO t VALUES (2, ?)", [body])
      // The cache holds one page, so most of the row is in the log already, without its commit.
      let during = try afterAnEndNow(database, "during.sqlite")
      #expect(try numbers(during) == [1])
      #expect(try during.query("PRAGMA integrity_check") { $0[0].text } == ["ok"])
    }
    let after = try afterAnEndNow(database, "after.sqlite")
    #expect(try numbers(after) == [1, 2])
  }

  @Test func aFullDiskRollsBackAndSaysSo() throws {
    let database = try storage.database("full.sqlite")
    try database.execute("CREATE TABLE t (n INTEGER, body BLOB); PRAGMA max_page_count = 10")
    try database.run("INSERT INTO t VALUES (1, NULL)")
    let error = #expect(throws: SQLiteError.self) {
      try database.transaction {
        try database.run("INSERT INTO t VALUES (2, NULL)")
        try database.run("INSERT INTO t VALUES (3, ?)", [.blob(Data(repeating: 1, count: 100_000))])
      }
    }
    #expect(error?.isDiskFull == true)
    #expect(SQLiteError.diskFull.isDiskFull)
    #expect(try numbers(database) == [1])
    try database.run("INSERT INTO t VALUES (4, NULL)")
    #expect(try numbers(database) == [1, 4])
  }

  @Test func aCheckpointThatThrowsRollsBack() throws {
    let database = try table()
    let key = StoragePoint.keepTile(.elevation, .init(z: 12, x: 2137, y: 1445))
    storage.onCheckpoint { if $0 == key { throw SQLiteError.diskFull } }
    let keep = { (point: StoragePoint) in
      try database.transaction {
        try database.run("INSERT INTO t VALUES (1)")
        try self.storage.checkpoint(point)
      }
    }
    #expect(throws: SQLiteError.diskFull) { try keep(key) }
    #expect(try numbers(database) == [])
    try keep(.keepTile(.map, .init(z: 12, x: 2137, y: 1445)))
    #expect(try numbers(database) == [1])
    #expect(storage.checkpoints.count == 2)
  }

  @Test func namesTheStatementThatFailed() throws {
    let database = try table()
    let error = #expect(throws: SQLiteError.self) { try database.run("SELEC 1") }
    #expect(error?.sql == "SELEC 1" && error?.message.contains("syntax error") == true && error?.isDiskFull == false)
    #expect(throws: SQLiteError.self) { try database.run("INSERT INTO t VALUES (?)") }
    #expect(throws: SQLiteError.self) { try database.run("INSERT INTO t VALUES (1)", [.null]) }
    #expect(throws: SQLiteError.self) { try database.run("INSERT INTO t VALUES (1); DELETE FROM t") }
    #expect(throws: SQLiteError.self) { try database.run("  ") }
    #expect(try numbers(database) == [])
    try database.run("INSERT INTO t VALUES (1); ")
    #expect(try numbers(database) == [1])
  }

  @Test func readingCanAskTheSameQuestionAgain() throws {
    let database = try table()
    try database.run("INSERT INTO t VALUES (1), (2)")
    let nested = try database.query("SELECT n FROM t ORDER BY n") { row in
      (row[0].integer ?? 0, try numbers(database))
    }
    #expect(nested.map(\.0) == [1, 2] && nested.allSatisfy { $0.1 == [1, 2] })
    #expect(try numbers(database) == [1, 2])
  }

  @Test func aReaderThatThrowsLeavesTheStatementUsable() throws {
    struct Stop: Error {}
    let database = try table()
    try database.run("INSERT INTO t VALUES (1), (2)")
    #expect(throws: Stop.self) { try database.query("SELECT n FROM t ORDER BY n") { _ in throw Stop() } }
    #expect(try numbers(database) == [1, 2])
  }

  @Test func transactionsOfSeveralThreadsDoNotMix() async throws {
    let database = try table()
    await withTaskGroup(of: Void.self) { group in
      for n in 0..<8 {
        group.addTask {
          for _ in 0..<20 {
            try? database.transaction {
              let count = try database.query("SELECT count(*) FROM t") { $0[0].integer ?? 0 }[0]
              try database.run("INSERT INTO t VALUES (?)", [.integer(count)])
              if n % 4 == 3 { throw SQLiteError.diskFull }
            }
          }
        }
      }
    }
    // Each one that was kept counted exactly the rows before it.
    #expect(try numbers(database) == Array(0..<120))
  }

  @Test func aClosedDatabaseRefusesAndItsFileOpensAgain() throws {
    let database = try table()
    try database.run("INSERT INTO t VALUES (1)")
    database.close()
    database.close()
    #expect(throws: SQLiteError.self) { try database.run("INSERT INTO t VALUES (2)") }
    #expect(throws: SQLiteError.self) { try self.numbers(database) }
    #expect(throws: SQLiteError.self) { try database.transaction {} }
    #expect(try numbers(table()) == [1])
  }

  @Test func aFileThatIsNoDatabaseIsAnError() throws {
    _ = try storage.database("makes-the-folder.sqlite")
    let path = "\(storage.folder)/broken.sqlite"
    try Data(repeating: 65, count: 4096).write(to: URL(filePath: path))
    #expect(throws: SQLiteError.self) { try SQLiteDatabase(path: path) }
    #expect(throws: SQLiteError.self) { try SQLiteDatabase(path: "\(self.storage.folder)/nowhere/a.sqlite") }
  }
}
