import Foundation
import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshinePresentation

/// The agent's side of the steps 25 to 43, 177 to 183, 203 to 206, 248, 256 to 260 and 263: the data
/// that a scenario stores before a launch, and what the app's storage holds. This file is the harness's
/// only use of the app's stores of settings, tiles, places and regions, so a change of a format has its
/// counterpart here. Trust-critical (QA-8).
enum LocationStorageHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? {
    switch r {
    case .storage(.seed(let seed)):
      guard agent.app == nil else {
        throw SideError(.refused, "data are stored before a launch, not while the app runs")
      }
      return try await write(seed, agent) ? .done : nil
    case .read(let query): return try await read(query, agent).map { .answer($0) }
    case .stub(let command): return try await LocationStorageStub.run(command, agent) ? .done : nil
    default: return nil
    }
  }

  // MARK: Before a launch (33 to 37, 257, 258)

  /// False: the app's factory knows such data (step 52's last view, and what the stub calls a setting).
  @MainActor
  private static func write(_ seed: StorageSeed, _ agent: Agent) async throws -> Bool {
    switch seed {
    case .lastView: return false
    case .setting(let name, let value):
      let entries = SettingsFormat.entries(for: (setting: name, value: value))
      for entry in entries { store(entry.store, agent.platform.storage).set(entry.key, entry.value) }
      return !entries.isEmpty
    case .unreadableSettings:
      for key in settingKeys { store(key.store, agent.platform.storage).set(key.name, .data(Data([0xff, 0x00]))) }
      return true
    default:
      let stores = AppStores(agent.platform)
      do {
        try await stores.write(seed, zone: agent.state.zone)
      } catch {
        await stores.close()
        throw error
      }
      await stores.close()
      return true
    }
  }

  private static func store(_ name: StoreName, _ storage: any Storage) -> any KeyValueStore {
    name == .settings ? storage.settings : storage.local
  }

  /// Every stored value of STATE-4, for step 34.
  private static let settingKeys: [(name: String, store: StoreName)] = {
    func key<V>(_ key: SettingKey<V>) -> (String, StoreName) { (key.name, key.store) }
    return [
      key(.coordinates), key(.startAt), key(.shadeResolution), key(.overlayOpacityPercent), key(.customStepMinutes),
      key(.customCellPt), key(.browsedLimitMiB), key(.reuseSearchesHours), key(.keepScreenOn), key(.debugTimings),
      key(.debugTiles), key(.debugDayState), key(.debugAgreement), key(.detailsExpanded), key(.hintDismissed),
      key(.lastView),
    ]
  }()

  // MARK: Readings (177 to 180, 257, 260)

  @MainActor
  private static func read(_ q: SideQuery, _ agent: Agent) async throws -> SideAnswer? {
    switch q {
    case .storedTile(let kind, let key): return .storedTile(try storedTile(kind, key, agent.platform.storage))
    case .storedBytes(let kind): return .number(try storedBytes(kind, agent.platform.storage))
    case .savedPlaces:
      let stores = AppStores(agent.platform)
      let titles = Result { try stores.savedTitles() }
      await stores.close()
      return .texts(try titles.get())
    case .other(name: "saved-answer", let values):
      guard values.count == 3, let lat = Double(values[1]), let lon = Double(values[2]) else { return nil }
      let stores = AppStores(agent.platform)
      let isSaved = await stores.hasAnswer(to: values[0], bias: LatLon(lat: lat, lon: lon))
      await stores.close()
      return .bool(isSaved)
    case .regionTiles(let centre, let zoom, let window):
      return .tileKeys(try await AppStores.regionTiles(centre: centre, zoom: zoom, window, agent.platform))
    case .regions:
      // The rows of the page's own model, whether the page is on the screen or not.
      guard let app = agent.app as? GraphApp else { return nil }
      return .regions(
        app.graph.screen.offlineMaps.regions.rows.map { RegionReading(name: $0.title.text, status: $0.status.text) })
    default: return nil
    }
  }

  /// Read beside the app and not through `TileStore`, whose reads count as uses (REG-7) and reach the
  /// hook (step 248).
  private static func storedTile(
    _ kind: TileKind, _ key: TileKey, _ storage: any Storage
  ) throws -> StoredTileReading? {
    try inTiles(storage, empty: nil) { database in
      try database.query(
        """
        SELECT not_published, LENGTH(body) FROM tiles LEFT JOIN bodies USING (id)
          WHERE kind = ? AND z = ? AND x = ? AND y = ?
        """,
        [.text(kind.rawValue), .integer(Int64(key.z)), .integer(Int64(key.x)), .integer(Int64(key.y))]
      ) { StoredTileReading(isNotPublished: $0[0].integer == 1, bytes: Int($0[1].integer ?? 0)) }.first
    }
  }

  /// Added up from the files themselves, not from the sizes that the app keeps (KEEP-4).
  private static func storedBytes(_ kind: TileKind, _ storage: any Storage) throws -> Double {
    try inTiles(storage, empty: 0) { database in
      try database.query(
        "SELECT SUM(LENGTH(body)) FROM tiles JOIN bodies USING (id) WHERE kind = ?", [.text(kind.rawValue)]
      ) { $0[0].real ?? 0 }.first ?? 0
    }
  }

  private static func inTiles<T>(_ storage: any Storage, empty: T, _ read: (SQLiteDatabase) throws -> T) throws -> T {
    let database = try storage.database("tiles.sqlite")
    defer { database.close() }
    let tables = try database.query("SELECT name FROM sqlite_master WHERE name = 'tiles'") { $0[0].text }
    return tables.isEmpty ? empty : try read(database)
  }
}

/// The app's stores over its own files, for a moment between two steps: `close` waits for every write.
@MainActor
private final class AppStores {
  private let platform: Platform
  private let databases: Databases

  init(_ platform: Platform) {
    self.platform = Self.withoutFaults(platform)
    databases = Databases(platform: self.platform)
  }

  /// What a scenario stores is there whatever it states of the storage besides, and is no work of the
  /// app that the hook should hear of.
  private static func withoutFaults(_ platform: Platform) -> Platform {
    var own = platform
    own.storage = StorageWithoutFaults(storage: platform.storage)
    own.hook = nil
    return own
  }

  func close() async { await withCheckedContinuation { done in databases.close { done.resume() } } }

  func write(_ seed: StorageSeed, zone: TableZone) async throws {
    switch seed {
    case .tile(let kind, let key, let status, let headers, let body, let receivedAt):
      let tiles = TileStore(platform: platform, database: databases.tiles)
      let answer = Answer(status: status, headers: headers, body: body.data, receivedAt: receivedAt)
      let isStored = await withCheckedContinuation { done in
        tiles.keep(kind, key, answer) { done.resume(returning: $0) }
      }
      tiles.shutDown()
      guard isStored else { throw SideError(.broken, "the \(kind) tile \(key) could not be stored") }
    case .region(let centre, let zoom, let window, let keptTiles, let completedAt):
      let kept = try await Self.add(centre: centre, zoom: zoom, window, platform, databases.tiles) { id, regions in
        if let completedAt { regions.complete(id, on: civilDate(of: completedAt, in: zone)) }
      }
      // An earlier step may have stored some of the region's tiles too.
      guard kept.tiles - kept.missing.count >= keptTiles else {
        throw SideError(
          .broken, "the app misses \(kept.missing.count) of the region's \(kept.tiles) tiles; \(keptTiles) were stored")
      }
    case .answer(let text, let lat, let lon, let body, let receivedAt):
      let places = Places(platform: platform, database: databases.places)
      places.save(
        answer: try parsePhotonAnswer(body.data), to: text, bias: LatLon(lat: lat, lon: lon), receivedAt: receivedAt)
      places.shutDown()
    case .generated(let count, let answers, let newestAt):
      try generate(places: count, answers: answers, newestAt: newestAt)
    case .lastView, .setting, .unreadableSettings: break
    }
  }

  // MARK: Places and answers

  /// Step 258. A place comes with an answer; the answers are then written again without places.
  private func generate(places count: Int, answers: Int, newestAt: Instant) throws {
    guard answers > 0 || count == 0 else { throw SideError(.refused, "generated places come with generated answers") }
    guard let database = databases.places else { throw SideError(.broken, "there is no database of places") }
    // Tens of thousands of writes, of which none has to survive a loss of power before the launch.
    try database.execute("PRAGMA synchronous = OFF")
    try PlacesTables.create(in: database)
    let bias = LatLon(lat: 46.8, lon: 8.2)
    try database.transaction {
      for i in stride(from: 1, through: count, by: 1) {
        let place = Place(
          osmID: "N\(9_000_000_000 + i)", title: "Generated place \(i)", line: "Locality · CH",
          position: LatLon(lat: 46, lon: 8))
        try PlacesTables.save(
          [place], to: "generated \(min(i, answers))", bias: bias, receivedAt: newestAt - Int64(count - i) * 1000,
          in: database)
      }
      for i in stride(from: 1, through: answers, by: 1) {
        try PlacesTables.save(
          [], to: "generated \(i)", bias: bias, receivedAt: newestAt - Int64(answers - i) * 1000, in: database)
      }
      try PlacesTables.trim(in: database)
    }
  }

  /// The title of every saved place, the one saved last first. Read from the table: the app's own list
  /// needs a typed word and ends at 10 (FIND-3).
  func savedTitles() throws -> [String] {
    guard let database = databases.places else { return [] }
    let tables = try database.query("SELECT name FROM sqlite_master WHERE name = 'places'") { $0[0].text }
    guard !tables.isEmpty else { return [] }
    return try database.query("SELECT title FROM places ORDER BY saved DESC, id DESC") { $0[0].text ?? "" }
  }

  func hasAnswer(to text: String, bias: LatLon) async -> Bool {
    let places = Places(platform: platform, database: databases.places)
    // Whatever its age: a hundred years.
    let answer = await withCheckedContinuation { done in
      places.answer(to: text, bias: bias, maxAgeMs: 100 * 365 * 86_400_000) { done.resume(returning: $0) }
    }
    places.shutDown()
    return answer != nil
  }

  // MARK: Regions

  /// Adds a region as the app does, and gives how many tiles it has and which of them it still misses,
  /// in the app's own order. Its area is the whole window, which the map fills.
  private static func add(
    centre: LatLon, zoom: Double, _ window: WindowMetrics, _ platform: Platform, _ database: SQLiteDatabase?,
    then: (Int64, Regions) -> Void = { _, _ in }
  ) async throws -> (tiles: Int, missing: [TileOfKind]) {
    guard let plan = regionPlan(centre: centre, mapZoom: zoom, widthPt: window.width, heightPt: window.height) else {
      throw SideError(.refused, "the app plans no region there")
    }
    // The store makes the tables that the regions' records need too.
    let store = TileStore(platform: platform, database: database)
    let regions = Regions(platform: platform, database: database)
    let id = await withCheckedContinuation { done in
      regions.add(centre: centre, mapZoom: zoom, widthPt: window.width, heightPt: window.height, plan: plan) {
        done.resume(returning: $0)
      }
    }
    guard let id else { throw SideError(.broken, "the region could not be stored") }
    let count = plan.mapTiles.count + plan.elevationTiles.count
    let missing = await withCheckedContinuation { done in
      regions.missing(of: id, limit: count) { tiles in
        done.resume(returning: tiles?.map { TileOfKind(kind: $0.kind, key: $0.key) })
      }
    }
    guard let missing else { throw SideError(.broken, "the region's tiles could not be read") }
    then(id, regions)
    regions.shutDown()
    store.shutDown()
    return (count, missing)
  }

  /// The tiles of a region in the order in which the app downloads them: those that it misses in a file
  /// of their own, in which nothing is stored.
  static func regionTiles(
    centre: LatLon, zoom: Double, _ window: WindowMetrics, _ platform: Platform
  ) async throws -> [TileOfKind] {
    let folder = NSTemporaryDirectory() + "sunshine-region-\(UUID().uuidString)"
    try FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let database = try SQLiteDatabase(path: folder + "/region.sqlite")
    defer { database.close() }
    let region = try await add(centre: centre, zoom: zoom, window, withoutFaults(platform), database)
    guard region.missing.count == region.tiles else {
      throw SideError(.broken, "the app names \(region.missing.count) of the region's \(region.tiles) tiles")
    }
    return region.missing
  }
}

private struct StorageWithoutFaults: Storage {
  let storage: any Storage
  var settings: any KeyValueStore { storage.settings }
  var local: any KeyValueStore { storage.local }
  func database(_ name: String) throws -> SQLiteDatabase { try storage.database(name) }
  func checkpoint(_ what: StoragePoint) throws {}
  var freeBytesForImportantUse: Int64? { storage.freeBytesForImportantUse }
}
