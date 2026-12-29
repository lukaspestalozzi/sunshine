import Foundation
import XCTest

@testable import Sunshine

/// What the phone keeps of the searches, without the page. Android has the same tests in `ShelvesTest.kt`.
@MainActor
final class ShelvesTests: XCTestCase {
    private let folder = FileManager.default.temporaryDirectory.appending(path: "shelves-tests")
    private var file: URL { folder.appending(path: "searches/searches.db") }

    override func setUp() async throws {
        try? FileManager.default.removeItem(at: folder)
    }

    private func all(_ shelf: Shelf, _ shelves: Shelves) async -> [String] {
        await withCheckedContinuation { answer in shelves.all(shelf) { answer.resume(returning: $0) } }
    }

    private func text(_ shelf: Shelf, _ key: String, _ shelves: Shelves) async -> String? {
        await withCheckedContinuation { answer in shelves.get(shelf, key) { answer.resume(returning: $0) } }
    }

    private func clear(_ shelves: Shelves) async -> Bool {
        await withCheckedContinuation { answer in shelves.clear { answer.resume(returning: $0) } }
    }

    private func put(_ shelf: Shelf, limit: Int = 10, _ rows: [[String]], _ shelves: Shelves) {
        shelves.put(NewTexts(shelf: shelf, limit: limit, rows: rows))
    }

    /// E05-REQ-30, KEEP-1
    func testTextsAreThereAfterARestartInTheirOrder() async {
        let before = Shelves(file)
        put(.places, [["b", "Zürich"], ["a", "Genève 🏔"]], before)
        put(.answers, [["a", "[]"]], before)
        let first = await all(.places, before)
        XCTAssertEqual(first, ["Zürich", "Genève 🏔"])
        let after = Shelves(file)
        let second = await all(.places, after)
        XCTAssertEqual(second, ["Zürich", "Genève 🏔"])
        let texts = await [text(.places, "b", after), text(.answers, "a", after), text(.recent, "a", after)]
        XCTAssertEqual(texts, ["Zürich", "[]", nil])
        let recent = await all(.recent, after)
        XCTAssertEqual(recent, [])
    }

    /// E05-REQ-24, E05-REQ-26
    func testATextReplacesTheOneWithItsKeyAndTheOldestGoFirst() async {
        let shelves = Shelves(file)
        put(.recent, limit: 3, [["a", "1"], ["b", "2"], ["c", "3"]], shelves)
        put(.recent, limit: 3, [["a", "4"]], shelves)
        let first = await all(.recent, shelves)
        XCTAssertEqual(first, ["2", "3", "4"])
        put(.recent, limit: 3, [["d", "5"], ["c", "6"]], shelves)
        let second = await all(.recent, shelves)
        XCTAssertEqual(second, ["4", "5", "6"])
    }

    /// E05-REQ-26
    func testAtMost20000PlacesAndAnswersStay() async {
        let shelves = Shelves(file)
        for shelf in [Shelf.places, .answers] {
            put(shelf, limit: 20_000, (0..<20_000).map { ["\($0)", "text \($0)"] }, shelves)
            put(shelf, limit: 20_000, [["new", "text"]], shelves)
            let texts = await all(shelf, shelves)
            XCTAssertEqual(texts.count, 20_000)
            XCTAssertEqual([texts.first, texts.last], ["text 1", "text"])
        }
    }

    /// E05-REQ-33
    func testClearingRemovesEverythingWithItsFile() async {
        let shelves = Shelves(file)
        let isEmpty = await clear(shelves)
        XCTAssertTrue(isEmpty, "There is nothing yet")
        for shelf in Shelf.allCases { put(shelf, [["a", "1"]], shelves) }
        let isCleared = await clear(shelves)
        XCTAssertTrue(isCleared)
        XCTAssertFalse(FileManager.default.fileExists(atPath: file.path(percentEncoded: false)))
        for shelf in Shelf.allCases {
            let texts = await all(shelf, shelves)
            XCTAssertEqual(texts, [])
        }
        put(.places, [["a", "2"]], shelves)
        let places = await all(.places, shelves)
        XCTAssertEqual(places, ["2"])
    }

    /// E05-REQ-33
    func testClearingThatFailsSaysSoAndLeavesEverything() async throws {
        let shelves = Shelves(file)
        put(.places, [["a", "1"]], shelves)
        let before = await all(.places, shelves)
        XCTAssertEqual(before, ["1"])
        let searches = file.deletingLastPathComponent().path(percentEncoded: false)
        try FileManager.default.setAttributes([.posixPermissions: 0o500], ofItemAtPath: searches)
        let isCleared = await clear(shelves)
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: searches)
        XCTAssertFalse(isCleared)
        let after = await all(.places, shelves)
        XCTAssertEqual(after, ["1"])
        let isClearedNow = await clear(shelves)
        XCTAssertTrue(isClearedNow)
    }

    /// E05-REQ-30, KEEP-2
    func testADamagedFileBeginsAnew() async throws {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(repeating: 0x55, count: 50_000).write(to: file)
        let shelves = Shelves(file)
        _ = await all(.places, shelves)
        put(.places, [["a", "1"]], shelves)
        let places = await all(.places, shelves)
        XCTAssertEqual(places, ["1"])
    }

    /// E05-REQ-30
    func testAStorageThatCannotBeWrittenKeepsNothing() async throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try Data("a file in the place of the folder".utf8).write(to: folder.appending(path: "searches"))
        let shelves = Shelves(file)
        put(.places, [["a", "1"]], shelves)
        let places = await all(.places, shelves)
        XCTAssertEqual(places, [])
        let place = await text(.places, "a", shelves)
        XCTAssertNil(place)
    }

    /// E05-REQ-31, PRIVACY-3
    func testBackupsLeaveTheFolderOut() async throws {
        let shelves = Shelves(file)
        put(.places, [["a", "1"]], shelves)
        _ = await all(.places, shelves)
        let values = try folder.appending(path: "searches").resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(values.isExcludedFromBackup, true)
    }
}
