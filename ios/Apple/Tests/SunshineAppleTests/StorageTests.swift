// The real platform's storage and the scene's activity (design D5.7). Package 19 adds the rest. The
// app is built with the configuration Release, so the tests use the public interface.
import SunshineApple
import SunshinePlatform
import XCTest

final class StorageTests: XCTestCase {
  func testValuesKeepTheirKind() {
    let store = DefaultsStore(suite: "com.sunshine.apple-tests")
    let values: [String: StoredValue] = [
      "bool": .bool(true), "int": .int(7), "double": .double(0.5), "string": .string("a"), "data": .data(Data([1])),
    ]
    for (key, value) in values { store.set(key, value) }
    for (key, value) in values { XCTAssertEqual(store.value(key), value) }
    XCTAssertEqual(store.keys, values.keys.sorted())
    store.removeAll()
    XCTAssertEqual(store.keys, [])
  }

  func testTheDatabasesAreNotBackedUp() throws {
    let storage = DeviceStorage()
    let database = try storage.database("test.sqlite")
    try database.execute("CREATE TABLE IF NOT EXISTS t (a INTEGER)")
    database.close()
    let values = try storage.folder.resourceValues(forKeys: [.isExcludedFromBackupKey])
    XCTAssertEqual(values.isExcludedFromBackup, true)
    XCTAssertGreaterThan(storage.freeBytesForImportantUse ?? 0, 0)
  }

  func testTheActivityCarriesTheState() {
    let data = Data([1, 2, 3])
    XCTAssertEqual(SceneActivity.data(of: SceneActivity.make(data)), data)
    XCTAssertNil(SceneActivity.data(of: nil))
  }
}
