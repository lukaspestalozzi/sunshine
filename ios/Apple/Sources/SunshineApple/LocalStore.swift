// Values in a file of the app's own folder (PRIVACY-3, overview A21).
import Foundation
import SunshinePlatform

/// The few values that stay on the device: the last view, the opened details, the dismissed hint. The
/// file is read at every call and written as a whole at every change, both seldom, so nothing is
/// remembered that the file does not hold. A file that cannot be read has no values (STATE-4).
public final class LocalStore: KeyValueStore {
  private let file: URL
  /// Held while the file is read and written, so that no change is lost between two threads.
  private let changing = NSLock()

  public init(file: URL) { self.file = file }

  public func value(_ key: String) -> StoredValue? { changing.withLock { read()[key] } }

  public func set(_ key: String, _ value: StoredValue?) {
    changing.withLock {
      var values = read()
      guard values[key] != value else { return }
      values[key] = value
      try? DeviceStorage.make(file.deletingLastPathComponent())
      try? PropertyListEncoder().encode(values).write(to: file, options: .atomic)
    }
  }

  public var keys: [String] { changing.withLock { read().keys.sorted() } }

  private func read() -> [String: StoredValue] {
    guard let data = try? Data(contentsOf: file) else { return [:] }
    return (try? PropertyListDecoder().decode([String: StoredValue].self, from: data)) ?? [:]
  }
}
