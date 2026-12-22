import Foundation
import SunshineCore

/// Where the app keeps its data (design D5.1).
public protocol Storage: Sendable {
  /// Follows the device's backup (PRIVACY-3): the settings of CFG-1.
  var settings: any KeyValueStore { get }
  /// Stays on the device: the last view, the opened details, the dismissed hint (overview A21).
  var local: any KeyValueStore { get }
  /// Opens a database, such as `tiles.sqlite`, in the folder that the system neither purges nor
  /// backs up (KEEP-1, APPLE-3), and creates it when it is missing. The app opens each once.
  /// A damaged file is replaced by an empty one (`SQLiteDatabase.openOrReplace`).
  func database(_ name: String) throws -> SQLiteDatabase
  /// `SunshineData` calls it inside a transaction, after its writes and before its commit. It does
  /// nothing in the delivered app; a harness throws here, or ends the process (steps 38, 41, 61).
  /// What it throws rolls the transaction back, like any error of the database.
  func checkpoint(_ what: StoragePoint) throws
  /// The free space with what the system would purge for important use (APPLE-3); nil: unknown.
  var freeBytesForImportantUse: Int64? { get }
}

/// A commit that a harness can stop.
public enum StoragePoint: Sendable, Hashable, Codable {
  /// A tile, with the claims on it, is written (KEEP-2).
  case keepTile(TileKind, TileKey)
  /// Some of the browsed tiles are removed (REG-7).
  case removeTiles
  /// Saved places and answers are removed (CFG-2).
  case removePlaces
  /// A region is removed (REG-6).
  case removeRegion(Int64)
}

/// A small store of values by key. Every call is safe from any thread; a write is read back at once
/// and is on the disk before the process can end by itself.
public protocol KeyValueStore: Sendable {
  /// The value, or nil when there is none or it is of no kind of `StoredValue`.
  func value(_ key: String) -> StoredValue?
  /// Writes the value; nil removes the key.
  func set(_ key: String, _ value: StoredValue?)
  /// The keys that the app has written.
  var keys: [String] { get }
}

/// A value of a `KeyValueStore`.
public enum StoredValue: Sendable, Hashable, Codable {
  case bool(Bool)
  case int(Int64)
  case double(Double)
  case string(String)
  case data(Data)
}
