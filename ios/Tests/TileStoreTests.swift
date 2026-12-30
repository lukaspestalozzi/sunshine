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

    private func region(_ id: Int, _ xs: ClosedRange<Int>) -> RegionTiles {
        RegionTiles(id: id, ranges: [TileRange(z: 11, west: xs.lowerBound, north: 1, east: xs.upperBound, south: 1)])
    }

    /// What the store has of a column with one tile.
    private func claim(_ x: Int, in store: TileStore) async throws -> TileStore.Column {
        let column = await store.claim(TileRange(z: 11, west: x, north: 1, east: x, south: 1))
        return try XCTUnwrap(column)
    }

    /// Those that are there, without using them.
    private func stored(_ xs: ClosedRange<Int>, in store: TileStore) async -> [Int] {
        var stored: [Int] = []
        for x in xs where await store.has(id(x)) { stored.append(x) }
        return stored
    }

    /// E07-REQ-10, E07-REQ-26: the limit counts only what no region needs, and removes nothing else.
    func testTheTilesOfARegionStayBeyondTheLimit() async throws {
        var store = store()
        await store.keep(id(1), tile(400))
        await store.keep(id(9), tile(400))
        await store.need([region(7, 1...4)])
        let atFirst = await store.contents
        XCTAssertEqual(atFirst.counts, [7: 1], "What is there already counts")
        for x in 1...4 where try await !claim(x, in: store).missing.isEmpty { await store.keep(id(x), tile(400)) }
        let all = await store.contents
        XCTAssertEqual(all.counts, [7: 4])
        // One of them is used, and one is renewed.
        for (x, isOfRegion) in [(1, true), (9, false)] {
            let kept = await store.find(id(x))
            XCTAssertEqual(kept?.isOfRegion, isOfRegion)
        }
        await store.keep(id(2), tile(500, content: 8))
        for x in 10...19 { await store.keep(id(x), tile(400)) }
        var there = await stored(1...19, in: store)
        XCTAssertEqual(there, [1, 2, 3, 4, 18, 19])
        var bytes = await store.contents.bytes
        XCTAssertEqual(bytes, 3 * 400 + 500 + 2 * 400)
        // Also after a restart, before the store hears of the regions, and with a lower limit.
        store = self.store()
        await store.keep(id(20), tile(900))
        await store.limit(0)
        there = await stored(1...20, in: store)
        XCTAssertEqual(there, [1, 2, 3, 4])
        bytes = await store.contents.bytes
        XCTAssertEqual(bytes, 1700)
    }

    /// E07-REQ-11, E07-REQ-14
    func testAColumnSaysWhatIsMissingAndHowLargeTheRestIs() async throws {
        let store = store(10_000)
        await store.need([RegionTiles(id: 1, ranges: [TileRange(z: 12, west: 5, north: 10, east: 6, south: 14)])])
        for y in [9, 11, 12, 15] { await store.keep(TileId(z: 12, x: 5, y: y), tile(100 + y)) }
        await store.keep(TileId(z: 12, x: 5, y: 14), KeptTile(data: nil, freshUntil: time, etag: nil, lastModified: nil))
        let found = await store.claim(TileRange(z: 12, west: 5, north: 10, east: 5, south: 14))
        let column = try XCTUnwrap(found)
        XCTAssertEqual(column.missing, [TileId(z: 12, x: 5, y: 10), TileId(z: 12, x: 5, y: 13)])
        XCTAssertEqual(column.bytes, 223)
        let contents = await store.contents
        XCTAssertEqual(contents.counts, [1: 3], "One that isn't published counts as done")
    }

    /// E07-REQ-15: what another region needs stays, and the rest counts for the limit like all others.
    func testADeletedRegionReleasesOnlyItsOwnTiles() async {
        let store = store()
        let (first, second) = (region(1, 1...4), region(2, 3...6))
        await store.need([first, second])
        for x in 1...6 { await store.keep(id(x), tile(400)) }
        await store.need([second])
        for column in first.columns {
            let isReleased = await store.release(column)
            XCTAssertTrue(isReleased)
        }
        var there = await stored(1...6, in: store)
        XCTAssertEqual(there, Array(1...6), "Each was found")
        var ofRegion: [Int] = []
        for x in 1...6 where await store.find(id(x))!.isOfRegion { ofRegion.append(x) }
        XCTAssertEqual(ofRegion, [3, 4, 5, 6])
        await store.keep(id(10), tile(400))
        there = await stored(1...10, in: store)
        XCTAssertEqual(there, [2, 3, 4, 5, 6, 10])
        // Once more, as after a start in the middle of it: nothing changes.
        for column in first.columns { _ = await store.release(column) }
        let bytes = await store.contents.bytes
        XCTAssertEqual(bytes, 2400)
    }

    /// REG-7: every column is found, also those of a region that the list has lost.
    func testTheColumnsOfTheStoreComeOneAfterTheOther() async {
        let store = store(10_000)
        let none = await store.column(after: nil)
        XCTAssertNil(none)
        let tiles = [(6, 33, 22), (11, 1, 5), (11, 1, 2047), (11, 2, 0), (12, 0, 1)].map { TileId(z: $0, x: $1, y: $2) }
        for id in tiles.reversed() { await store.keep(id, tile(10)) }
        var columns: [TileRange] = []
        while let next = await store.column(after: columns.last) { columns.append(next) }
        XCTAssertEqual(columns.map { [$0.z, $0.west, $0.east] }, [[6, 33, 33], [11, 1, 1], [11, 2, 2], [12, 0, 0]])
        for id in tiles { XCTAssertEqual(columns.count { $0.contains(id) }, 1) }
    }

    /// E07-REQ-27
    func testClearingLeavesTheRegionsAsTheyAre() async {
        let store = store(10_000_000)
        await store.need([region(1, 1...3)])
        for x in 1...250 { await store.keep(id(x), tile(10_000)) }
        await store.keep(id(251), KeptTile(data: nil, freshUntil: time, etag: nil, lastModified: nil))
        let isCleared = await store.clear()
        XCTAssertTrue(isCleared)
        let there = await stored(1...251, in: store)
        XCTAssertEqual(there, [1, 2, 3])
        let contents = await store.contents
        XCTAssertEqual(contents.bytes, 30_000)
        XCTAssertEqual(contents.counts, [1: 3])
        XCTAssertLessThan(room(), 200_000)
    }

    /// E07-REQ-27: a phone on which nothing can be written says so.
    func testClearingBesideARegionSaysWhenItFails() async {
        let store = store(10_000)
        await store.need([region(1, 1...1)])
        for x in 1...2 { await store.keep(id(x), tile(300)) }
        var other: OpaquePointer?
        XCTAssertEqual(sqlite3_open(file.path(percentEncoded: false), &other), SQLITE_OK)
        XCTAssertEqual(sqlite3_exec(other, "BEGIN IMMEDIATE", nil, nil, nil), SQLITE_OK)
        let isCleared = await store.clear()
        XCTAssertFalse(isCleared)
        let column = await store.claim(TileRange(z: 11, west: 2, north: 1, east: 2, south: 1))
        XCTAssertNil(column)
        let isReleased = await store.release(TileRange(z: 11, west: 1, north: 1, east: 1, south: 1))
        XCTAssertFalse(isReleased)
        sqlite3_close(other)
        let isClearedNow = await store.clear()
        XCTAssertTrue(isClearedNow)
        let there = await stored(1...2, in: store)
        XCTAssertEqual(there, [1])
    }

    /// E07-REQ-29: what 0.13 has stored, whose uses were counted from 1.
    func testTheTilesOfAnEarlierVersionAreThere() async throws {
        do {
            let before = store(10_000)
            for x in 1...4 { await before.keep(id(x), tile(400)) }
        }
        var other: OpaquePointer?
        XCTAssertEqual(sqlite3_open(file.path(percentEncoded: false), &other), SQLITE_OK)
        XCTAssertEqual(sqlite3_exec(other, "UPDATE tile SET used = 5 - x", nil, nil, nil), SQLITE_OK)
        sqlite3_close(other)
        let store = store(1600)
        await store.need([region(1, 4...4)])
        let bytes = await store.contents.bytes
        XCTAssertEqual(bytes, 1600)
        let fourth = try await claim(4, in: store)
        XCTAssertEqual(fourth.bytes, 400)
        // The fourth one was the least recently used, but now a region needs it.
        for x in 5...6 { await store.keep(id(x), tile(400)) }
        let there = await stored(1...6, in: store)
        XCTAssertEqual(there, [1, 2, 4, 5, 6])
    }

    /// E07-REQ-28: a store that is damaged begins anew, and its regions are empty.
    func testADamagedStoreHasNothingOfARegion() async throws {
        do {
            let before = store(10_000)
            await before.need([region(1, 1...3)])
            for x in 1...3 { await before.keep(id(x), tile(400)) }
        }
        for end in ["-wal", "-shm"] { try? FileManager.default.removeItem(at: folder.appending(path: "tiles/map.db\(end)")) }
        try Data(repeating: 0x55, count: 50_000).write(to: file)
        let store = store(10_000)
        await store.need([region(1, 1...3)])
        await store.need([region(1, 1...3)])
        let contents = await store.contents
        XCTAssertEqual(contents.counts, [1: 0])
        XCTAssertEqual(contents.openings, 1)
        let second = try await claim(2, in: store)
        XCTAssertEqual(second.missing.count, 1)
    }

    /// PRIVACY-3
    func testBackupsLeaveTheFolderOut() async throws {
        await store().keep(id(1), tile(300))
        let values = try folder.appending(path: "tiles").resourceValues(forKeys: [.isExcludedFromBackupKey])
        XCTAssertEqual(values.isExcludedFromBackup, true)
    }
}
