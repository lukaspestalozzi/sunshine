import Foundation
import SQLite3

/// A database in a file of its own. One that fails never stops the app: what can't be read isn't there, and what can't be
/// written isn't kept.
final class DatabaseFile {
    private let file: URL
    private var database: Database?

    init(_ file: URL) {
        self.file = file
    }

    /// Uses the database, and gives nothing on a failure. `prepare` makes the tables, each time the file is opened.
    @discardableResult
    func attempt<Result>(prepare: (Database) throws -> Void, _ use: (Database) throws -> Result) -> Result? {
        do {
            let database = try database ?? open(prepare)
            self.database = database
            return try use(database)
        } catch {
            if let failure = error as? Database.Failure, failure.isDamage { remove() }
            return nil
        }
    }

    /// Removes the file, so that it also works on a full phone and with a damaged file. Says whether nothing is left.
    func clear() -> Bool {
        remove()
        return !FileManager.default.fileExists(atPath: file.path(percentEncoded: false))
    }

    /// The next use begins a new one.
    private func remove() {
        database = nil
        for end in ["", "-wal", "-shm"] { try? FileManager.default.removeItem(atPath: file.path(percentEncoded: false) + end) }
    }

    private func open(_ prepare: (Database) throws -> Void) throws -> Database {
        try file.deletingLastPathComponent().makeFolderOutsideBackups()
        let database = try Database(file)
        // The file gives back the room of what goes, as Android's always does. Only a new file can be told so. An old one
        // would be written to for it, and on a full phone that fails.
        var givesBack = false
        try database.run("PRAGMA auto_vacuum") { row in
            givesBack = row.number(0) != 0
            return false
        }
        if !givesBack { try database.run("PRAGMA auto_vacuum = FULL") }
        try database.run("PRAGMA journal_mode = WAL")
        // What is lost with the phone's power costs a request.
        try database.run("PRAGMA synchronous = NORMAL")
        try prepare(database)
        return database
    }
}

/// An open database of SQLite.
final class Database {
    struct Failure: Error {
        let code: Int32

        /// The file is damaged, or no database at all.
        var isDamage: Bool { code & 0xFF == SQLITE_CORRUPT || code & 0xFF == SQLITE_NOTADB }
    }

    enum Value {
        case number(Int64)
        case text(String?)
        case data(Data?)
    }

    /// A row of a query's result, valid only while it is read.
    struct Row {
        fileprivate let statement: OpaquePointer?

        func number(_ column: Int32) -> Int64 { sqlite3_column_int64(statement, column) }

        func text(_ column: Int32) -> String? { sqlite3_column_text(statement, column).map { String(cString: $0) } }

        func data(_ column: Int32) -> Data? {
            sqlite3_column_blob(statement, column).map { Data(bytes: $0, count: Int(sqlite3_column_bytes(statement, column))) }
        }
    }

    private var handle: OpaquePointer?

    init(_ file: URL) throws {
        try check(sqlite3_open_v2(file.path(percentEncoded: false), &handle, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, nil))
    }

    deinit {
        sqlite3_close(handle)
    }

    /// Runs a statement and reads its rows as long as `read` says so.
    func run(_ sql: String, _ values: [Value] = [], read: (Row) -> Bool = { _ in true }) throws {
        // SQLite makes a copy of the value.
        let copied = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
        var statement: OpaquePointer?
        try check(sqlite3_prepare_v2(handle, sql, -1, &statement, nil))
        defer { sqlite3_finalize(statement) }
        // A place without a value is NULL.
        for (place, value) in zip(Int32(1)..., values) {
            switch value {
            case .number(let number): try check(sqlite3_bind_int64(statement, place, number))
            case .text(let text?): try check(sqlite3_bind_text(statement, place, text, -1, copied))
            case .data(let data?):
                try check(data.withUnsafeBytes { sqlite3_bind_blob(statement, place, $0.baseAddress, Int32($0.count), copied) })
            case .text(nil), .data(nil): break
            }
        }
        while true {
            let result = sqlite3_step(statement)
            if result == SQLITE_DONE { return }
            guard result == SQLITE_ROW else { throw Failure(code: result) }
            if !read(Row(statement: statement)) { return }
        }
    }

    /// The only number that a query gives.
    func number(_ sql: String, _ values: [Value] = []) throws -> Int64 {
        var number: Int64 = 0
        try run(sql, values) { row in
            number = row.number(0)
            return false
        }
        return number
    }

    /// Does all of it or nothing.
    func transaction(_ use: () throws -> Void) throws {
        try run("BEGIN IMMEDIATE")
        do {
            try use()
            try run("COMMIT")
        } catch {
            try? run("ROLLBACK")
            throw error
        }
    }

    private func check(_ result: Int32) throws {
        guard result == SQLITE_OK else { throw Failure(code: result) }
    }
}
