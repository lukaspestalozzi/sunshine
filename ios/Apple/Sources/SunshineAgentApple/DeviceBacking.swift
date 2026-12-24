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

  /// Everything that the app can have written into its container, also outside its own folder, which a
  /// scenario before this one would else leave behind. The system's own folders in `Library` stay, and the
  /// agent's start, which is no data of the app.
  func wipe() -> [String] {
    for store in [storage.settings, storage.local] { (store as? DefaultsStore)?.removeAll() }
    let folders = [URL.applicationSupportDirectory, URL.documentsDirectory]
    for folder in folders { empty(folder) }
    clearCaches()
    return folders.flatMap { items(of: $0) }.map { "the file \($0.lastPathComponent) could not be removed" }
  }

  func clearCaches() {
    for folder in [URL.cachesDirectory, URL.temporaryDirectory] { empty(folder) }
  }

  private func items(of folder: URL) -> [URL] {
    (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
  }

  private func empty(_ folder: URL) {
    for item in items(of: folder) { try? FileManager.default.removeItem(at: item) }
  }
}
