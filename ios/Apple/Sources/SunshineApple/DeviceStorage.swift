// Where the app keeps its data on the device (KEEP-1, PRIVACY-3, APPLE-3, design D5.7).
import Foundation
import SunshinePlatform

public final class DeviceStorage: Storage {
  /// The app's own user defaults, which the device's backup holds.
  public let settings: any KeyValueStore
  /// A file in `folder`: the system writes the file of a second suite of user defaults anew at every
  /// change, and the mark that keeps it out of a backup would not last.
  public let local: any KeyValueStore
  /// `Library/Application Support/Sunshine/local`, for the databases and the local values: the system
  /// neither purges it nor backs it up.
  public let folder: URL

  public init() {
    folder = URL.applicationSupportDirectory.appending(path: "Sunshine/local", directoryHint: .isDirectory)
    settings = DefaultsStore(suite: nil)
    local = LocalStore(file: folder.appending(path: "local.plist"))
    try? Self.make(folder)
  }

  /// Creates the folder when it is missing and keeps it, with all that is in it, out of backups.
  static func make(_ folder: URL) throws {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var folder = folder
    try folder.setResourceValues(values)
  }

  public func database(_ name: String) throws -> SQLiteDatabase {
    try Self.make(folder)
    return try SQLiteDatabase.openOrReplace(path: folder.appending(path: name).path(percentEncoded: false))
  }

  public func checkpoint(_ what: StoragePoint) throws {}

  public var freeBytesForImportantUse: Int64? {
    // A new value each time: an address remembers what it was asked for.
    var volume = URL.libraryDirectory
    volume.removeAllCachedResourceValues()
    let values = try? volume.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
    return values?.volumeAvailableCapacityForImportantUsage
  }
}
