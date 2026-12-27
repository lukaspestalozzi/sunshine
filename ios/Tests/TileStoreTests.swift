import SQLite3
import XCTest

@testable import Sunshine

/// The kept tiles, without gate and page. Android has the same tests in `TileStoreTest.kt`.
final class TileStoreTests: XCTestCase {
    private let folder = FileManager.default.temporaryDirectory.appending(path: "store-tests")
    private var file: URL { folder.appending(path: "tiles/map.db") }
    private let time = Date(timeIntervalSince1970: 1234)

    override func setUp() {
        try? FileManager.default.removeItem(at: folder)
    }

    private func store(_ limitBytes: Int64 = 1000) -> TileStore { TileStore(file, limitBytes: limitBytes) }

    private func tile(_ size: Int, content: UInt8 = 7) -> KeptTile {
        KeptTile(data: Data(repeating: content, count: size), freshUntil: time, etag: "\"tag\"", lastModified: "Sat, 26 Dec 2026 10:00:00 GMT")
    }

    private func id(_ x: Int) -> TileId { TileId(z: 11, x: x, y: 1) }

    /// Which of the first tiles are there.
    private func there(_ count: Int, in store: TileStore) async -> [Bool] {
        var there: [Bool] = []
        for x in 1...count { there.append(await store.find(id(x)) != nil) }
        return there
    }

    /// What the store takes on the phone.
    private func room() -> Int {
        ["", "-wal", "-shm"].reduce(0) { sum, end in
            let file = try? FileManager.default.attributesOfItem(atPath: file.path(percentEncoded: false) + end)
            return sum + (file?[.size] as? Int ?? 0)
        }
    }

    /// KEEP-1
    func testATileIsThereAfterARestartAsItCame() async throws {
        await store().keep(TileId(z: 11, x: 1070, y: 721), tile(300))
        let found = await store().find(TileId(z: 11, x: 1070, y: 721))
        let kept = try XCTUnwrap(found)
        XCTAssertEqual(kept.data, tile(300).data)
        XCTAssertEqual(kept.freshUntil, time)
        XCTAssertEqual(kept.etag, "\"tag\"")
        XCTAssertEqual(kept.lastModified, "Sat, 26 Dec 2026 10:00:00 GMT")
        for other in [TileId(z: 10, x: 1070, y: 721), TileId(z: 11, x: 721, y: 1070), TileId(z: 11, x: 1070, y: 722)] {
            let found = await store().find(other)
            XCTAssertNil(found)
        }
    }

    /// REG-1
    func testATileThatIsNotPublishedIsKeptAsSuch() async throws {
        await store().keep(id(1), KeptTile(data: nil, freshUntil: time, etag: nil, lastModified: nil))
        let kept = await store().find(id(1))
        guard case .notPublished = kept?.answer(from: .storage) else { return XCTFail("\(String(describing: kept))") }
    }

    func testANewTileReplacesTheOldOne() async {
        let store = store()
        await store.keep(id(1), tile(600, content: 1))
        await store.keep(id(2), tile(300))
        // It has room, because the old one goes.
        await store.keep(id(1), tile(700, content: 2))
        let kept = await store.find(id(1))
        XCTAssertEqual(kept?.data, tile(700, content: 2).data)
        let both = await there(2, in: store)
        XCTAssertEqual(both, [true, true])
    }

    /// REG-7
    func testTheLeastRecentlyUsedTilesGoFirst() async {
        var store = store()
        for x in 1...4 { await store.keep(id(x), tile(250)) }
        _ = await store.find(id(1))
        await store.keep(id(5), tile(250))
        // The first one was used again, so the second one went.
        let five = await there(5, in: store)
        XCTAssertEqual(five, [true, false, true, true, true])
        // The order and the size outlive a restart.
        _ = await store.find(id(1))
        store = self.store()
        await store.keep(id(6), tile(500))
        let six = await there(6, in: store)
        XCTAssertEqual(six, [true, false, false, false, true, true])
    }

    /// E02-REQ-19
    func testALowerLimitRemovesTheLeastRecentlyUsedTilesAtOnceAndGivesTheirRoomBack() async {
        do {
            let before = store(4_000_000)
            for x in 1...4 { await before.keep(id(x), tile(1_000_000)) }
        }
        let store = store(4_000_000)
        _ = await store.find(id(1))
        XCTAssertGreaterThan(room(), 4_000_000)
        await store.limit(2_000_000)
        XCTAssertTrue((2_000_000...2_200_000).contains(room()), "\(room())")
        let four = await there(4, in: store)
        XCTAssertEqual(four, [true, false, false, true])
        await store.keep(id(5), tile(1_000_000))
        let five = await there(5, in: store)
        XCTAssertEqual(five, [false, false, false, true, true])
        // A higher one makes room for more.
        await store.limit(3_000_000)
        await store.keep(id(6), tile(1_000_000))
        let six = await there(6, in: store)
        XCTAssertEqual(six, [false, false, false, true, true, true])
    }

    /// E02-REQ-19: also when there are more than go in one step.
    func testALowerLimitRemovesAGreatManyTiles() async {
        let store = store(1_000_000)
        for x in 1...250 { await store.keep(id(x), tile(10)) }
        await store.limit(100)
        let all = await there(250, in: store)
        XCTAssertEqual(all, Array(repeating: false, count: 240) + Array(repeating: true, count: 10))
    }

    /// E02-REQ-20
    func testClearingRemovesAllTilesAndGivesTheirRoomBack() async {
        let store = store(3_000_000)
        let isEmpty = await store.clear()
        XCTAssertTrue(isEmpty, "There is nothing yet")
        for x in 1...3 { await store.keep(id(x), tile(1_000_000)) }
        let isCleared = await store.clear()
        XCTAssertTrue(isCleared)
        XCTAssertEqual(room(), 0)
        let three = await there(3, in: store)
        XCTAssertEqual(three, [false, false, false])
        // They no longer count for the limit.
        for x in 4...6 { await store.keep(id(x), tile(1_000_000)) }
        let six = await there(6, in: store)
        XCTAssertEqual(six, [false, false, false, true, true, true])
    }

    /// E02-REQ-20: a damaged store can be cleared like any other.
    func testClearingRemovesADamagedStore() async throws {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data(repeating: 0x55, count: 50_000).write(to: file)
        let store = store()
        let isCleared = await store.clear()
        XCTAssertTrue(isCleared)
        XCTAssertEqual(room(), 0)
        await store.keep(id(1), tile(300))
        let first = await there(1, in: store)
        XCTAssertEqual(first, [true])
    }

    /// E02-REQ-21
    func testClearingThatFailsSaysSoAndLeavesTheTiles() async throws {
        let store = store()
        await store.keep(id(1), tile(300))
        let tiles = file.deletingLastPathComponent().path(percentEncoded: false)
        try FileManager.default.setAttributes([.posixPermissions: 0o500], ofItemAtPath: tiles)
        let isCleared = await store.clear()
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: tiles)
        XCTAssertFalse(isCleared)
        let first = await there(1, in: store)
        XCTAssertEqual(first, [true])
        let isClearedNow = await store.clear()
        XCTAssertTrue(isClearedNow)
        let none = await there(1, in: store)
        XCTAssertEqual(none, [false])
    }

    /// KEEP-2: a file that is damaged, or something else altogether, never stops the app.
    func testADamagedStoreBeginsAnew() async throws {
        do {
            let before = store(10_000_000)
            for x in 1...100 { await before.keep(id(x), tile(20_000)) }
        }
        for end in ["-wal", "-shm"] { try? FileManager.default.removeItem(at: folder.appending(path: "tiles/map.db\(end)")) }
        try Data(repeating: 0x55, count: 50_000).write(to: file)
        let store = store(10_000_000)
        _ = await store.find(id(1))
        await store.keep(id(1), tile(300))
        let both = await there(2, in: store)
        XCTAssertEqual(both, [true, false])
    }

    /// KEEP-2: SQLite finds damage in the middle of the file only when it comes there, such as while it removes tiles.
    func testDamageInTheMiddleStopsNothing() async throws {
        do {
            let before = store(10_000_000)
            for x in 1...100 { await before.keep(id(x), tile(20_000)) }
        }
        let length = try XCTUnwrap(FileManager.default.attributesOfItem(atPath: file.path(percentEncoded: false))[.size] as? Int)
        XCTAssertGreaterThan(length, 2_000_000)
        let handle = try FileHandle(forWritingTo: file)
        try handle.seek(toOffset: UInt64(length * 2 / 5))
        try handle.write(contentsOf: Data(repeating: 0x55, count: length / 5))
        try handle.close()
        let store = store(1_000_000)
        for x in 101...160 { await store.keep(id(x), tile(20_000)) }
        let kept = await store.find(id(160))
        XCTAssertEqual(kept?.data, tile(20_000).data)
    }

    /// REG-1: when nothing can be written, as on a full phone, the kept tiles are still there.
    func testATileIsFoundWhileNothingCanBeWritten() async {
        let store = store()
        await store.keep(id(1), tile(300))
        var other: OpaquePointer?
        XCTAssertEqual(sqlite3_open(file.path(percentEncoded: false), &other), SQLITE_OK)
        XCTAssertEqual(sqlite3_exec(other, "BEGIN IMMEDIATE", nil, nil, nil), SQLITE_OK)
        await store.keep(id(2), tile(300))
        let meanwhile = await there(2, in: store)
        XCTAssertEqual(meanwhile, [true, false])
        // Also for an app that starts now.
        let second = await there(2, in: self.store())
        XCTAssertEqual(second, [true, false])
        sqlite3_close(other)
        await store.keep(id(2), tile(300))
        let after = await there(2, in: store)
        XCTAssertEqual(after, [true, true])
    }

    /// REG-1: a tile that can't be stored is used without being kept, and nothing fails.
    func testAStoreThatCannotBeWrittenKeepsNothing() async throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try Data("a file in the place of the folder".utf8).write(to: folder.appending(path: "tiles"))
        let store = store()
        await store.keep(id(1), tile(300))
        let kept = await store.find(id(1))
        XCTAssertNil(kept)
    }

    /// PRIVACY-3
    func testBackupsLeaveTheFolderOut() async throws {
        await store().keep(id(1), tile(300))
        let values = try folder.appending(path: "tiles").resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(values.isExcludedFromBackup, true)
    }
}
