import Foundation

/// What is kept of the searches (`app/src/platform/port.ts`).
enum Shelf: String, CaseIterable, Decodable {
    case places, answers, recent
}

/// Texts for a shelf, each after its key, as the page sends them (`app/src/platform/shell.ts`).
struct NewTexts: Decodable {
    let shelf: Shelf
    let limit: Int
    let rows: [[String]]
}

/// The page's texts for the search, each under its key: saved places, answers and recent entries (FIND-5, FIND-8, KEEP-1).
/// Android has the same in `Shelves.kt`.
///
/// A queue of its own does everything in the order in which it was asked for. Nothing else touches the file.
final class Shelves: @unchecked Sendable {
    private let queue = DispatchQueue(label: "shelves", qos: .userInitiated)
    private let file: DatabaseFile

    init(_ file: URL) {
        self.file = DatabaseFile(file)
    }

    /// Every text on a shelf, the one that was put there first before the others.
    func all(_ shelf: Shelf, answer: @escaping @MainActor ([String]) -> Void) {
        texts("SELECT text FROM \(shelf) ORDER BY position", [], answer)
    }

    func get(_ shelf: Shelf, _ key: String, answer: @escaping @MainActor (String?) -> Void) {
        texts("SELECT text FROM \(shelf) WHERE key = ?", [.text(key)]) { answer($0.first) }
    }

    /// Puts texts there in place of those with the same keys, and removes the oldest beyond the limit.
    func put(_ new: NewTexts) {
        queue.async { [self] in
            attempt { database in
                try database.transaction {
                    for row in new.rows {
                        try database.run("REPLACE INTO \(new.shelf) (key, text) VALUES (?, ?)", row.map { .text($0) })
                    }
                    let last = "SELECT position FROM \(new.shelf) ORDER BY position DESC LIMIT 1 OFFSET ?"
                    try database.run("DELETE FROM \(new.shelf) WHERE position <= (\(last))", [.number(Int64(new.limit))])
                }
            }
        }
    }

    /// Clears all shelves. `answer` gets whether that worked.
    func clear(answer: @escaping @MainActor (Bool) -> Void) {
        queue.async { [self] in
            let isDone = file.clear()
            DispatchQueue.main.async { answer(isDone) }
        }
    }

    private func texts(_ query: String, _ values: [Database.Value], _ answer: @escaping @MainActor ([String]) -> Void) {
        queue.async { [self] in
            var texts: [String] = []
            attempt { database in
                try database.run(query, values) { row in
                    texts.append(row.text(0)!)
                    return true
                }
            }
            DispatchQueue.main.async { [texts] in answer(texts) }
        }
    }

    private func attempt(_ use: (Database) throws -> Void) {
        file.attempt(
            prepare: { database in
                for shelf in Shelf.allCases {
                    // A new row gets the highest position, also when it replaces another one.
                    let columns = "position INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, text TEXT NOT NULL"
                    try database.run("CREATE TABLE IF NOT EXISTS \(shelf) (\(columns))")
                }
            }, use)
    }
}
