// The delivered app's own storage under the agent (design D6.6, steps 33 to 37): the real stores and
// folders of `DeviceStorage`, which a new scenario finds empty.
import Foundation
import SunshineAgent
import SunshineApple
import SunshinePlatform

final class DeviceBacking: StorageBacking {
  private let storage = DeviceStorage()

  var settings: any KeyValueStore { storage.settings }
  var local: any KeyValueStore { storage.local }
  func database(_ name: String) throws -> SQLiteDatabase { try storage.database(name) }

  func wipe() -> [String] {
    for store in [storage.settings, storage.local] { (store as? DefaultsStore)?.removeAll() }
    let files = FileManager.default
    try? files.removeItem(at: storage.folder)
    clearCaches()
    let left = (try? files.contentsOfDirectory(atPath: storage.folder.path(percentEncoded: false))) ?? []
    return left.map { "the file \($0) could not be removed" }
  }

  func clearCaches() {
    let files = FileManager.default
    for folder in [URL.cachesDirectory, URL.temporaryDirectory] {
      for item in (try? files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] {
        try? files.removeItem(at: item)
      }
    }
  }
}
