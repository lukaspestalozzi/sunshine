// Values in the user defaults (design D5.7).
import Foundation
import SunshinePlatform

/// A suite of the user defaults; `nil` is the app's own.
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
