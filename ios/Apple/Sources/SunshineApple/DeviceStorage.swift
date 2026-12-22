// Where the app keeps its data on the device (KEEP-1, PRIVACY-3, APPLE-3, design D5.7).
import Foundation
import SunshinePlatform

public final class DeviceStorage: Storage {
  public let settings: any KeyValueStore
  public let local: any KeyValueStore
  /// The databases' folder: the system neither purges it nor backs it up.
  public let folder: URL

  public init() {
    settings = DefaultsStore(suite: nil)
    local = DefaultsStore(suite: "com.sunshine.app.local")
    folder = URL.applicationSupportDirectory.appending(path: "Sunshine/local", directoryHint: .isDirectory)
    makeFolder()
  }

  private func makeFolder() {
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var folder = folder
    try? folder.setResourceValues(values)
  }

  public func database(_ name: String) throws -> SQLiteDatabase {
    makeFolder()
    return try SQLiteDatabase(path: folder.appending(path: name).path(percentEncoded: false))
  }

  public func checkpoint(_ what: StoragePoint) throws {}

  public var freeBytesForImportantUse: Int64? {
    let values = try? folder.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
    return values?.volumeAvailableCapacityForImportantUsage
  }
}

/// A suite of the user defaults; `nil` is the app's own, which the device's backup holds.
public final class DefaultsStore: KeyValueStore {
  private let suite: String?

  public init(suite: String?) { self.suite = suite }

  private var defaults: UserDefaults { suite.flatMap { UserDefaults(suiteName: $0) } ?? .standard }
  private var domain: String { suite ?? Bundle.main.bundleIdentifier ?? "" }

  public func value(_ key: String) -> StoredValue? {
    let stored = defaults.object(forKey: key)
    if let text = stored as? String { return .string(text) }
    if let data = stored as? Data { return .data(data) }
    guard let number = stored as? NSNumber else { return nil }
    if CFGetTypeID(number) == CFBooleanGetTypeID() { return .bool(number.boolValue) }
    return CFNumberIsFloatType(number as CFNumber) ? .double(number.doubleValue) : .int(number.int64Value)
  }

  public func set(_ key: String, _ value: StoredValue?) {
    guard let value else { return defaults.removeObject(forKey: key) }
    switch value {
    case .bool(let value): defaults.set(value, forKey: key)
    case .int(let value): defaults.set(NSNumber(value: value), forKey: key)
    case .double(let value): defaults.set(value, forKey: key)
    case .string(let value): defaults.set(value, forKey: key)
    case .data(let value): defaults.set(value, forKey: key)
    }
  }

  public var keys: [String] { (defaults.persistentDomain(forName: domain) ?? [:]).keys.sorted() }

  /// Forgets every value.
  public func removeAll() { defaults.removePersistentDomain(forName: domain) }
}
