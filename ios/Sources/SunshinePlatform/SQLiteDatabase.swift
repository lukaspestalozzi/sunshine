import CSQLite
import Foundation

/// One open SQLite database: the only user of `CSQLite` (design D3).
///
/// It is opened with a write-ahead log and `synchronous=FULL`: a transaction is in the file as a
/// whole or not at all, after an end of the process and after a loss of power (KEEP-2). Every
/// member may be called from any thread; calls wait for each other, and a transaction keeps the
/// others out until it ends. The app calls it on the database's I/O thread
/// (`Tasks.io(_:_:_:then:)`), except for what it must know before its first frame.
public final class SQLiteDatabase: @unchecked Sendable {
  /// The file's name, such as `tiles.sqlite`; also the name of its I/O thread.
  public let name: String
  public let path: String

  private let lock = NSRecursiveLock()
  // Guarded by `lock`:
  private var connection: OpaquePointer?
  private var prepared: [String: OpaquePointer] = [:]
  private var transactionDepth = 0

  /// Whether the file has been opened: from then on `failure` marks a damaged one for the next opening.
  private var isOpen = false

  /// Opens the file, and creates it when it is missing; its folder must exist.
  public init(path: String) throws {
    self.path = path
    name = (path as NSString).lastPathComponent
    do {
      try open()
      isOpen = true
    } catch {
      close()
      throw error
    }
  }

  /// Opens the app's own file. A file that is no database any more, or whose damage a statement found
  /// before, would stay of no use for ever: it is removed with all that it held, and made anew, once
  /// (STATE-4). Every other failure may pass, such as a locked device, a full disk, another user of the
  /// file or an error of the disk: it is thrown, and the file stays as it is.
  public static func openOrReplace(path: String) throws -> SQLiteDatabase {
    if FileManager.default.fileExists(atPath: mark(of: path)) { try remove(path) }
    do {
      return try SQLiteDatabase(path: path)
    } catch let error as SQLiteError where error.isDamage {
      try remove(path)
      return try SQLiteDatabase(path: path)
    }
  }

  /// The empty file that says that the database beside it is damaged.
  private static func mark(of path: String) -> String { path + "-damaged" }

  /// Removes the database, its log and its mark; the mark last, so that an interruption is made good.
  private static func remove(_ path: String) throws {
    for file in [path, path + "-wal", path + "-shm", mark(of: path)]
    where FileManager.default.fileExists(atPath: file) {
      try FileManager.default.removeItem(atPath: file)
    }
  }

  private func open() throws {
    // One connection behind our own lock: SQLite needs none.
    let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_NOMUTEX
    let code = sqlite3_open_v2(path, &connection, flags, nil)
    guard code == SQLITE_OK else { throw failure(code, "open \(path)") }
    sqlite3_extended_result_codes(connection, 1)
    sqlite3_busy_timeout(connection, 5000)
    let mode = try query("PRAGMA journal_mode = WAL") { $0[0].text ?? "" }
    guard mode == ["wal"] else {
      throw SQLiteError(code: SQLITE_CANTOPEN, message: "the journal mode is \(mode), not wal", sql: "open \(path)")
    }
    // Apple's fsync leaves the order of writes to the disk; a checkpoint must not. The last statement
    // reads the schema, so that damage there shows now.
    try execute("PRAGMA synchronous = FULL; PRAGMA checkpoint_fullfsync = ON; SELECT COUNT(*) FROM sqlite_master")
  }

  deinit { close() }

  /// Finishes the statements and closes the file; every later call throws. Closing twice is fine.
  public func close() {
    lock.lock()
    defer { lock.unlock() }
    for statement in prepared.values { sqlite3_finalize(statement) }
    prepared = [:]
    sqlite3_close_v2(connection)
    connection = nil
  }

  /// Runs statements without values and without rows, separated by `;`: the schema, a pragma.
  public func execute(_ sql: String) throws {
    try locked { connection in
      let code = sqlite3_exec(connection, sql, nil, nil, nil)
      guard code == SQLITE_OK else { throw failure(code, sql) }
    }
  }

  /// Runs one statement and gives the number of rows that it inserted, changed or deleted.
  @discardableResult
  public func run(_ sql: String, _ values: [SQLiteValue] = []) throws -> Int {
    try locked { connection in
      try step(sql, values) { _ in }
      return Int(sqlite3_changes(connection))
    }
  }

  /// Runs one statement and gives what `read` makes of each row. A row may be read inside `read`
  /// only.
  public func query<T>(_ sql: String, _ values: [SQLiteValue] = [], _ read: (SQLiteRow) throws -> T) throws -> [T] {
    try locked { _ in
      var rows: [T] = []
      try step(sql, values) { rows.append(try read($0)) }
      return rows
    }
  }

  /// The row id of the last insertion.
  public var lastInsertedID: Int64 {
    lock.lock()
    defer { lock.unlock() }
    return connection.map { sqlite3_last_insert_rowid($0) } ?? 0
  }

  /// Runs `body` as one transaction: everything it writes is kept, or nothing. An error in it, or at
  /// the commit, rolls back and is thrown. A transaction inside another is part of the outer one.
  public func transaction<T>(_ body: () throws -> T) throws -> T {
    try locked { connection in
      guard transactionDepth == 0 else { return try body() }
      try run("BEGIN IMMEDIATE")
      transactionDepth = 1
      defer { transactionDepth = 0 }
      do {
        let result = try body()
        try run("COMMIT")
        return result
      } catch {
        // Some errors, a full disk among them, have rolled back already.
        if self.connection != nil, sqlite3_get_autocommit(connection) == 0 { _ = try? run("ROLLBACK") }
        throw error
      }
    }
  }

  private func locked<T>(_ body: (OpaquePointer) throws -> T) throws -> T {
    lock.lock()
    defer { lock.unlock() }
    guard let connection else {
      throw SQLiteError(code: SQLITE_MISUSE, message: "the database is closed", sql: name)
    }
    return try body(connection)
  }

  private func step(_ sql: String, _ values: [SQLiteValue], _ row: (SQLiteRow) throws -> Void) throws {
    // Out of the store while it runs, so that `row` may run the same text again.
    let statement = try prepared.removeValue(forKey: sql) ?? prepare(sql)
    defer {
      sqlite3_reset(statement)
      sqlite3_clear_bindings(statement)
      if connection == nil || prepared[sql] != nil {
        sqlite3_finalize(statement)
      } else {
        prepared[sql] = statement
      }
    }
    guard sqlite3_bind_parameter_count(statement) == values.count else {
      throw SQLiteError(
        code: SQLITE_RANGE,
        message: "\(values.count) values for \(sqlite3_bind_parameter_count(statement)) parameters", sql: sql)
    }
    for (index, value) in values.enumerated() {
      let code = bind(value, to: statement, at: Int32(index + 1))
      guard code == SQLITE_OK else { throw failure(code, sql) }
    }
    while true {
      let code = sqlite3_step(statement)
      switch code {
      case SQLITE_ROW: try row(SQLiteRow(statement: statement))
      case SQLITE_DONE: return
      default: throw failure(code, sql)
      }
    }
  }

  private func prepare(_ sql: String) throws -> OpaquePointer {
    var statement: OpaquePointer?
    let (code, rest) = sql.withCString { text in
      var tail: UnsafePointer<CChar>?
      let code = sqlite3_prepare_v3(connection, text, -1, UInt32(SQLITE_PREPARE_PERSISTENT), &statement, &tail)
      return (code, tail.map { String(cString: $0) } ?? "")
    }
    guard code == SQLITE_OK else { throw failure(code, sql) }
    guard let statement else { throw SQLiteError(code: SQLITE_MISUSE, message: "no statement", sql: sql) }
    guard rest.allSatisfy({ $0.isWhitespace || $0 == ";" }) else {
      sqlite3_finalize(statement)
      throw SQLiteError(code: SQLITE_MISUSE, message: "more than one statement", sql: sql)
    }
    return statement
  }

  private func bind(_ value: SQLiteValue, to statement: OpaquePointer, at index: Int32) -> Int32 {
    // SQLite copies the bytes before the call returns.
    let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    switch value {
    case .null: return sqlite3_bind_null(statement, index)
    case .integer(let number): return sqlite3_bind_int64(statement, index, number)
    case .real(let number): return sqlite3_bind_double(statement, index, number)
    case .text(let text):
      return text.withCString { sqlite3_bind_text(statement, index, $0, Int32(text.utf8.count), transient) }
    case .blob(let data):
      // Without a byte there is no address, and SQLite would store NULL.
      guard !data.isEmpty else { return sqlite3_bind_zeroblob(statement, index, 0) }
      return data.withUnsafeBytes { bytes in
        sqlite3_bind_blob64(statement, index, bytes.baseAddress, UInt64(bytes.count), transient)
      }
    }
  }

  private func failure(_ code: Int32, _ sql: String) -> SQLiteError {
    let message = connection.map { String(cString: sqlite3_errmsg($0)) } ?? String(cString: sqlite3_errstr(code))
    let error = SQLiteError(code: code, message: message, sql: sql)
    // Not now: other statements still use the file. Where there is no room for the mark, the next read of the
    // damage tries again.
    if isOpen, error.isDamage { _ = FileManager.default.createFile(atPath: Self.mark(of: path), contents: nil) }
    return error
  }
}

/// A value of a column or of a statement's `?`.
public enum SQLiteValue: Sendable, Hashable {
  case null
  case integer(Int64)
  case real(Double)
  case text(String)
  case blob(Data)

  public var isNull: Bool { self == .null }

  /// The number of an integer column, else nil.
  public var integer: Int64? {
    guard case .integer(let number) = self else { return nil }
    return number
  }

  /// The number of a column that holds one, a whole one included, else nil.
  public var real: Double? {
    switch self {
    case .real(let number): return number
    case .integer(let number): return Double(number)
    default: return nil
    }
  }

  public var text: String? {
    guard case .text(let text) = self else { return nil }
    return text
  }

  public var blob: Data? {
    guard case .blob(let data) = self else { return nil }
    return data
  }
}

/// A row of a result, by the columns' numbers from 0. It ends with the call that gave it.
public struct SQLiteRow {
  fileprivate let statement: OpaquePointer

  public var count: Int { Int(sqlite3_column_count(statement)) }

  /// The column's value as it is stored; `.null` also for a column that the row does not have.
  public subscript(column: Int) -> SQLiteValue {
    let index = Int32(column)
    switch sqlite3_column_type(statement, index) {
    case SQLITE_INTEGER: return .integer(sqlite3_column_int64(statement, index))
    case SQLITE_FLOAT: return .real(sqlite3_column_double(statement, index))
    case SQLITE_TEXT:
      guard let bytes = sqlite3_column_text(statement, index) else { return .null }
      let count = Int(sqlite3_column_bytes(statement, index))
      return .text(String(decoding: UnsafeBufferPointer(start: bytes, count: count), as: UTF8.self))
    case SQLITE_BLOB:
      guard let bytes = sqlite3_column_blob(statement, index) else { return .blob(Data()) }
      return .blob(Data(bytes: bytes, count: Int(sqlite3_column_bytes(statement, index))))
    default: return .null
    }
  }
}

/// An error of SQLite, or what a harness puts in its place at a `StoragePoint`.
public struct SQLiteError: Error, Hashable, Sendable, CustomStringConvertible {
  /// The extended result code.
  public var code: Int32
  public var message: String
  /// The statement that failed, or what was done instead.
  public var sql: String

  public init(code: Int32, message: String, sql: String) {
    self.code = code
    self.message = message
    self.sql = sql
  }

  /// The error of a disk without space (REG-1, KEEP-3), for a harness that states one.
  public static let diskFull = SQLiteError(code: SQLITE_FULL, message: "database or disk is full", sql: "commit")

  /// Whether the write failed for lack of space. The extended codes of a full disk are kinds of
  /// `SQLITE_FULL`, whose number is their low byte.
  public var isDiskFull: Bool { code & 0xff == SQLITE_FULL }

  /// Whether the file is no database, or a damaged one: that does not pass. No other code says so, not
  /// even an error of the disk.
  public var isDamage: Bool { [SQLITE_NOTADB, SQLITE_CORRUPT].contains(code & 0xff) }

  public var description: String { "SQLite error \(code): \(message) (\(sql))" }
}
