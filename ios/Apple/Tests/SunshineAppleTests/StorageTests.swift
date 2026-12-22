// The real platform's storage and the scene's activity (design D5.7). The app is built with the
// configuration Release, so the tests use the public interface.
import SunshineApple
import SunshinePlatform
import XCTest

final class StorageTests: XCTestCase {
  private let values: [String: StoredValue] = [
    "bool": .bool(true), "int": .int(7), "double": .double(2), "string": .string("a"), "data": .data(Data([1])),
  ]

  func testValuesKeepTheirKind() {
    let store = DefaultsStore(suite: "com.sunshine.apple-tests")
    for (key, value) in values { store.set(key, value) }
    for (key, value) in values { XCTAssertEqual(store.value(key), value) }
    XCTAssertEqual(store.keys, values.keys.sorted())
    store.removeAll()
    XCTAssertEqual(store.keys, [])
  }

  func testLocalValuesAreInAFileOfTheFolder() throws {
    let storage = DeviceStorage()
    try? FileManager.default.removeItem(at: storage.folder)
    XCTAssertEqual(storage.local.keys, [])
    for (key, value) in values { storage.local.set(key, value) }
    // Another store of the same file, as after a new start.
    let next = DeviceStorage().local
    for (key, value) in values { XCTAssertEqual(next.value(key), value) }
    next.set("int", nil)
    XCTAssertNil(storage.local.value("int"))
    XCTAssertEqual(storage.local.keys, ["bool", "data", "double", "string"])
    XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: path(storage.folder)), ["local.plist"])
    XCTAssertEqual(try isKeptOutOfBackups(storage.folder), true)
  }

  func testAFileThatCannotBeReadHasNoValues() throws {
    let storage = DeviceStorage()
    storage.local.set("int", .int(7))
    try Data([1, 2, 3]).write(to: storage.folder.appending(path: "local.plist"))
    XCTAssertNil(storage.local.value("int"))
    storage.local.set("int", .int(8))
    XCTAssertEqual(storage.local.value("int"), .int(8))
  }

  /// KEEP-1, PRIVACY-3: not where the system clears caches, and not in a backup.
  func testTheDatabasesAreKeptAndNotBackedUp() throws {
    let storage = DeviceStorage()
    // As after the app's data were cleared: the folder comes back with its mark.
    try? FileManager.default.removeItem(at: storage.folder)
    let database = try storage.database("test.sqlite")
    try database.execute("CREATE TABLE IF NOT EXISTS t (a INTEGER)")
    database.close()
    XCTAssertEqual(try isKeptOutOfBackups(storage.folder), true)
    XCTAssertTrue(FileManager.default.fileExists(atPath: path(storage.folder.appending(path: "test.sqlite"))))
    XCTAssertTrue(path(storage.folder).contains("/Library/Application Support/Sunshine/local"))
    XCTAssertGreaterThan(try XCTUnwrap(storage.freeBytesForImportantUse), 0)
  }

  func testTheActivityCarriesTheState() {
    let data = Data([1, 2, 3])
    XCTAssertEqual(SceneActivity.data(of: SceneActivity.make(data)), data)
    XCTAssertNil(SceneActivity.data(of: nil))
    XCTAssertNil(SceneActivity.data(of: NSUserActivity(activityType: "com.sunshine.app.other")))
  }

  private func path(_ url: URL) -> String { url.path(percentEncoded: false) }

  private func isKeptOutOfBackups(_ url: URL) throws -> Bool? {
    // An address remembers what it was asked for: ask a new one.
    try URL(filePath: path(url)).resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup
  }
}
