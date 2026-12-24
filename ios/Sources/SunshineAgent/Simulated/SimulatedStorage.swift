import Foundation
import SunshineCore
import SunshinePlatform
import Synchronization

/// Where the data of the app under test really lie: files that outlive the process. `FileBacking`
/// is a folder; on the simulator it is the delivered app's own storage (package 05).
public protocol StorageBacking: Sendable {
  var settings: any KeyValueStore { get }
  var local: any KeyValueStore { get }
  /// The database's path in the folder that the system neither purges nor backs up.
  func database(_ name: String) throws -> SQLiteDatabase
  /// A fresh install: removes both stores' contents and every file. Every database is closed. Gives
  /// what could not be removed.
  func wipe() -> [String]
  /// Empties the caches and temporary folders (step 43).
  func clearCaches()
}

/// The storage in a folder of the harness's own: two JSON files and the databases.
public final class FileBacking: StorageBacking {
  public let folder: String
  private let stores: (settings: FileStore, local: FileStore)

  public init(folder: String) {
    self.folder = folder
    try? FileManager.default.createDirectory(atPath: folder + "/databases", withIntermediateDirectories: true)
    stores = (FileStore(path: folder + "/settings.json"), FileStore(path: folder + "/local.json"))
  }

  public var settings: any KeyValueStore { stores.settings }
  public var local: any KeyValueStore { stores.local }

  public func database(_ name: String) throws -> SQLiteDatabase {
    try SQLiteDatabase.openOrReplace(path: "\(folder)/databases/\(name)")
  }

  public func wipe() -> [String] {
    stores.settings.removeAll()
    stores.local.removeAll()
    let databases = folder + "/databases"
    try? FileManager.default.removeItem(atPath: databases)
    let left = (try? FileManager.default.contentsOfDirectory(atPath: databases)) ?? []
    try? FileManager.default.createDirectory(atPath: databases, withIntermediateDirectories: true)
    return left.map { "the file \($0) could not be removed" }
  }

  public func clearCaches() {}
}

/// A key-value store in a JSON file, written at every change.
final class FileStore: KeyValueStore {
  private let path: String
  private let values: Mutex<[String: StoredValue]>

  init(path: String) {
    self.path = path
    let read = FileManager.default.contents(atPath: path)
      .flatMap { try? JSONDecoder().decode([String: StoredValue].self, from: $0) }
    values = Mutex(read ?? [:])
  }

  func value(_ key: String) -> StoredValue? { values.withLock { $0[key] } }
  var keys: [String] { values.withLock { $0.keys.sorted() } }
  func set(_ key: String, _ value: StoredValue?) {
    values.withLock { values in
      values[key] = value
      let data = try? JSONEncoder().encode(values)
      try? data?.write(to: URL(fileURLWithPath: path), options: .atomic)
    }
  }
  func removeAll() {
    values.withLock { values in
      values = [:]
      try? FileManager.default.removeItem(atPath: path)
    }
  }
}

/// The storage seam: the backing's stores and databases, with the faults of steps 38, 39, 41, 61 and
/// 219 at `checkpoint`.
final class SimulatedStorage: Storage {
  /// What `checkpoint` throws when the process ends there: the transaction is lost, as it is when a
  /// process dies before its commit.
  struct ProcessEnded: Error {}
  struct RemovalFailed: Error {}

  private struct State {
    var faults: StorageState
    var databases: [SQLiteDatabase] = []
    var isEnding: StoringTile?
    var hasEnded = false
  }

  private let backing: any StorageBacking
  private let events: EventQueue
  private let state: Mutex<State>
  /// Lets a write go on that waits for the end of its process.
  private let ending = NSCondition()

  init(backing: any StorageBacking, state: StorageState, events: EventQueue) {
    self.backing = backing
    self.events = events
    self.state = Mutex(State(faults: state))
  }

  var settings: any KeyValueStore { backing.settings }
  var local: any KeyValueStore { backing.local }
  var freeBytesForImportantUse: Int64? { state.withLock { $0.faults.freeBytes } }

  func database(_ name: String) throws -> SQLiteDatabase {
    let database = try backing.database(name)
    state.withLock { $0.databases.append(database) }
    return database
  }

  func apply(_ c: StorageCommand) { state.withLock { $0.faults.apply(c) } }

  /// The write that waits for the end of the process, if one has begun.
  var isEnding: StoringTile? { state.withLock { $0.isEnding } }

  func checkpoint(_ what: StoragePoint) throws {
    enum Fault {
      case none, full, removal
      case end(StoringTile)
      case ended
    }
    let fault = state.withLock { state -> Fault in
      if state.hasEnded { return .ended }
      switch what {
      case .keepTile(let kind, let key):
        if let tile = state.faults.endsAtTile, tile.kind == kind, tile.key == key {
          state.faults.endsAtTile = nil
          state.isEnding = tile
          return .end(tile)
        }
        return state.faults.isFull ? .full : .none
      case .removeTiles, .removeRegion:
        guard state.faults.failsNextRemovalOfTiles, what == .removeTiles else { return .none }
        state.faults.failsNextRemovalOfTiles = false
        return .removal
      case .removePlaces:
        guard state.faults.failsNextRemovalOfPlaces else { return .none }
        state.faults.failsNextRemovalOfPlaces = false
        return .removal
      }
    }
    switch fault {
    case .none: return
    case .full: throw SQLiteError.diskFull
    case .removal: throw RemovalFailed()
    case .ended: throw ProcessEnded()
    case .end(let tile):
      events.add(.processEnding(tile))
      ending.lock()
      while !state.withLock({ $0.hasEnded }) { ending.wait() }
      ending.unlock()
      throw ProcessEnded()
    }
  }

  /// The process is over for this storage: a write that waits is lost, and no other one commits.
  func endProcess() {
    state.withLock { $0.hasEnded = true }
    ending.lock()
    ending.broadcast()
    ending.unlock()
  }

  /// Closes every database; after the threads have ended.
  func closeAll() {
    let databases = state.withLock { state in
      defer { state.databases = [] }
      return state.databases
    }
    for database in databases { database.close() }
  }
}
