// The downloads of the offline regions, one at a time (REG-5, NETW-4, NETW-8, KEEP-3, APPLE-3).
import SunshineCore
import SunshineData
import SunshinePlatform

/// What a region's status line says (REG-6).
public enum RegionStatus: Sendable, Hashable {
  case complete(on: CivilDate, bytes: Int64)
  case downloading(percent: Int)
  case waiting
  case waitingForNetwork(percent: Int)
  case waitingForStorage(percent: Int)
  /// The platform stopped the download (APPLE-3).
  case paused
}

public struct RegionProgress: Sendable, Hashable, Identifiable {
  public var record: RegionRecord
  public var status: RegionStatus
  public var id: Int64 { record.id }

  public init(record: RegionRecord, status: RegionStatus) {
    self.record = record
    self.status = status
  }
}

/// Every cause (a tile, the network, the storage, the front or the background, a region added or
/// deleted) changes what is known and then calls `update`, which alone decides what happens next. What a
/// region has is in the database: a start reads it, so a download goes on after any end of the process.
@MainActor public final class RegionDownloader: Service {
  /// Every region, the last added first.
  public private(set) var regions: [RegionProgress] = []
  /// Whether the stored regions have been read: before, nobody knows whether there are any.
  public private(set) var areRead = false
  /// Whether a region downloads now: `Clear browsed tiles` is then disabled (REG-7).
  public private(set) var isDownloading = false

  private let platform: Platform
  private let records: Regions
  private let tiles: TileStore
  private let scheduler: Scheduler
  private let connectivity: Connectivity
  private let changes = Observers<Void>()

  /// The regions as they are stored, the last added first; the running download counts its own tiles.
  private var stored: [RegionRecord] = []
  /// The regions whose deletion is being written: gone for the user.
  private var leaving: Set<Int64> = []
  private var regionsBeingAdded = 0
  private var download: Download?

  private var isInFront = true
  private var task: (any BackgroundTask)?
  /// The system is asked for a task once per tap and per return to the front, not at every tile.
  private var mayAskForTask = true
  /// The regions that the task's progress counts, also those that are complete by now.
  private var regionsOfTask: Set<Int64> = []

  private var isStorageLow = false
  private var storageCheckedAt: Instant?

  /// The one timer, for the earliest of all waits.
  private var wake: Cancel?
  /// In the background nothing else asks whether the internet is back (`Connectivity`).
  private var nextAttempt: (at: Instant, failures: Int)?
  /// A read of the regions or of what one misses has failed, which says nothing of them: they are read
  /// again then, and until then no download begins.
  private var rereadAt: Instant?
  private var failedReads = 0
  private var hasEnded = false

  /// APPLE-3: storage is low below 500 MiB.
  static let neededBytes: Int64 = 500 << 20
  /// How often the free space is read while the download waits for it: the system tells of no change.
  static let storageCheckMs: Int64 = 5000
  /// What the system shows as the title of the background task.
  static let taskTitle = "Downloading offline map"
  /// The tiles of a server that are on their way at once. `Scheduler` sends two of them; the others
  /// are being stored, or wait to be sent as soon as a place is free.
  private static let tilesAtOnce = 3

  public init(
    platform: Platform, records: Regions, tiles: TileStore, scheduler: Scheduler, connectivity: Connectivity
  ) {
    self.platform = platform
    self.records = records
    self.tiles = tiles
    self.scheduler = scheduler
    self.connectivity = connectivity
    connectivity.onChange { [weak self] _ in self?.networkChanged() }
  }

  /// Reads the stored regions and goes on with their downloads; at every start.
  public func resume() {
    checkStorage()
    reload()
  }

  /// Adds the area as a region, at the user's tap (REG-3), and starts the background task. `done`:
  /// whether it is stored.
  public func add(area: OverlayArea, plan: RegionPlan, _ done: @escaping @MainActor (Bool) -> Void) {
    guard !hasEnded else { return }
    regionsBeingAdded += 1
    // Now: the system takes such a task only at an act of the user.
    mayAskForTask = true
    askForTask()
    records.add(
      centre: area.centre, mapZoom: area.mapZoom, widthPt: area.widthPt, heightPt: area.heightPt, plan: plan
    ) { [weak self] id in
      self?.reload {
        self?.regionsBeingAdded -= 1
        done(id != nil)
      }
    }
  }

  public func add(area: OverlayArea, plan: RegionPlan) { add(area: area, plan: plan) { _ in } }

  /// Deletes a region: it disappears at once and its download stops (REG-6).
  public func delete(_ region: Int64) {
    guard !hasEnded, stored.contains(where: { $0.id == region }), leaving.insert(region).inserted else { return }
    update()
    records.remove(region) { [weak self] isGone in
      guard let self else { return }
      if isGone {
        tiles.release(region: region)
        stored.removeAll { $0.id == region }
      }
      // A region that could not be removed comes back, and goes on.
      reload { [weak self] in
        self?.leaving.remove(region)
        // Its tiles count as browsed tiles now, and some of them may be gone.
        self?.changes.tell()
      }
    }
  }

  /// Reads the regions and the free space again, for a page that shows them.
  public func refresh() {
    checkStorage()
    update()
    reload()
  }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  /// Without a task the system suspends the app soon: the download pauses until the return.
  public func enteredBackground() {
    isInFront = false
    update()
  }

  public func enteredForeground() {
    isInFront = true
    mayAskForTask = true
    nextAttempt = nil
    checkStorage()
    update()
    if rereadAt != nil { reload() }
  }

  public func shutDown() {
    hasEnded = true
    wake?.cancel()
    stopDownload()
    task?.end(success: false)
    task = nil
    changes.removeAll()
  }

  // MARK: What happens next

  /// Why the download cannot go on now.
  private enum Hold { case paused, storage, network }

  private var hold: Hold? {
    if !isInFront, task == nil { return .paused }
    if isStorageLow { return .storage }
    return connectivity.isOnline ? nil : .network
  }

  /// The incomplete regions, the first added first.
  private var incomplete: [RegionRecord] {
    stored.reversed().filter { $0.completedOn == nil && !leaving.contains($0.id) }
  }

  /// After a read that fails, `stored` stays as it was.
  private func reload(_ then: @escaping @MainActor () -> Void = {}) {
    rereadAt = nil
    records.all { [weak self] all in
      guard let self, !hasEnded else { return }
      if let all { stored = all } else { readFailed() }
      then()
      update()
      guard all != nil, !areRead else { return }
      areRead = true
      changes.tell()
    }
  }

  private func update() {
    guard !hasEnded else { return }
    let next = incomplete.first
    if download?.region != next?.id {
      stopDownload()
      if let next, rereadAt == nil { begin(next.id) }
    }
    if hold == nil { askForTask() }
    work()
    updateTask()
    publish()
    wakeLater()
  }

  private func begin(_ region: Int64) {
    let download = Download(region: region)
    self.download = download
    // All of them: at most some 30 000 keys (REG-3's map zoom 11 on the largest screen).
    records.missing(of: region, limit: .max) { [weak self] missing in
      guard let self, self.download === download else { return }
      guard let missing else {
        self.download = nil
        readFailed()
        return update()
      }
      failedReads = 0
      for kind in TileKind.allCases {
        download.lanes[kind] = Lane(missing.filter { $0.kind == kind }.map(\.key))
      }
      update()
    }
  }

  /// The waits are those of a tile (NETW-8).
  private func readFailed() {
    failedReads += 1
    rereadAt = platform.clock.now + Self.wait(after: failedReads)
  }

  private func stopDownload() {
    download?.cancelRequests()
    download = nil
  }

  /// Starts what may start now.
  private func work() {
    guard let download, let missing = download.missing else { return }
    guard missing > 0 else { return complete(download) }
    switch hold {
    case .paused, .storage: download.cancelRequests()
    case .network: attempt(download)
    case nil:
      nextAttempt = nil
      for kind in TileKind.allCases {
        // First the map's tiles, then the elevation's (overview A17); but these do not wait for a map
        // server that has trouble (NETW-9), and a failed one has a wait of its own (NETW-8).
        let isItsTurn = kind == .map || download.lanes[.map]?.goesWell != true
        while let key = download.lanes[kind]?.take(
          at: platform.clock.now, atOnce: Self.tilesAtOnce, isItsTurn: isItsTurn)
        {
          fetch(kind, key, download)
        }
      }
    }
  }

  /// The system has a path but no server answers. In front `Connectivity` asks for the internet's
  /// return; in the background one of the region's tiles does, less and less often: any answer ends it.
  private func attempt(_ download: Download) {
    guard !isInFront, platform.connectivity.isOnline, download.isIdle else { return }
    let now = platform.clock.now
    guard let next = nextAttempt else {
      nextAttempt = (now + Self.wait(after: 1), 1)
      return
    }
    guard next.at <= now else { return }
    nextAttempt = (now + Self.wait(after: next.failures + 1), next.failures + 1)
    // The servers in turn: one of them may be down.
    let kinds = next.failures.isMultiple(of: 2) ? TileKind.allCases : TileKind.allCases.reversed()
    for kind in kinds {
      if let key = download.lanes[kind]?.take(at: now, atOnce: 1, isItsTurn: true) {
        return fetch(kind, key, download)
      }
    }
  }

  private func networkChanged() {
    nextAttempt = nil
    update()
  }

  private func wakeLater() {
    wake?.cancel()
    wake = nil
    let now = platform.clock.now
    var next: Instant?
    switch hold {
    case .paused: return
    case .storage: next = download == nil ? nil : now + Self.storageCheckMs
    case .network: next = nextAttempt?.at
    case nil: next = download?.lanes.values.compactMap { $0.nextRetry(atOnce: Self.tilesAtOnce) }.min()
    }
    guard let next = [next, rereadAt].compactMap({ $0 }).min() else { return }
    wake = platform.clock.after(max(next - now, 0), "region download") { [weak self] in
      guard let self else { return }
      wake = nil
      if let rereadAt, rereadAt <= platform.clock.now { reload() }
      if isStorageLow { checkStorage() }
      update()
    }
  }

  // MARK: A tile

  private func fetch(_ kind: TileKind, _ key: TileKey, _ download: Download) {
    // The map may have stored it since the download began (NETW-3).
    tiles.read(kind, key) { [weak self] kept in
      guard let self, self.download === download else { return }
      if kept != nil { return finished(kind, key, download) }
      switch hold {
      case .paused, .storage: return putBack(kind, key, download)
      case .network, nil: break
      }
      download.lanes[kind]?.active[key] = .some(
        scheduler.request(tileAddress(kind, key), .regionTile) { [weak self] result in
          guard let self, self.download === download else { return }
          download.lanes[kind]?.active[key] = .some(nil)
          answered(kind, key, download, result)
        })
    }
  }

  private func answered(
    _ kind: TileKind, _ key: TileKey, _ download: Download, _ result: Result<Answer, RequestFailure>
  ) {
    switch result {
    case .failure(let why):
      // Without a network nothing was tried: its return goes on at once.
      let wasTried = why == .offline ? connectivity.isOnline : platform.connectivity.isOnline
      if wasTried { failed(kind, key, download) } else { putBack(kind, key, download) }
    case .success(let answer):
      switch (answer.status, kind) {
      case (404, _): keep(kind, key, download, answer)
      case (200, .map):
        // An unreadable answer is a failure (NETW-6): it would be of no use offline.
        if isMapTile(answer.body) { keep(kind, key, download, answer) } else { failed(kind, key, download) }
      case (200, .elevation):
        _ = platform.tasks.compute(
          "check an elevation tile", .background,
          { _ in (try? decodeElevationTile(answer.body, key: key)) != nil },
          then: { [weak self] isTile in
            guard let self, self.download === download else { return }
            if isTile { keep(kind, key, download, answer) } else { failed(kind, key, download) }
          })
      default: failed(kind, key, download)
      }
    }
  }

  private func keep(_ kind: TileKind, _ key: TileKey, _ download: Download, _ answer: Answer) {
    tiles.keep(kind, key, answer) { [weak self] isKept in
      guard let self, self.download === download else { return }
      if isKept { return finished(kind, key, download) }
      // APPLE-3: low from a failed write until enough is free again. The next check decides.
      isStorageLow = true
      failed(kind, key, download)
    }
  }

  private func finished(_ kind: TileKind, _ key: TileKey, _ download: Download) {
    download.lanes[kind]?.finished(key)
    checkStorageNowAndThen()
    update()
  }

  private func failed(_ kind: TileKind, _ key: TileKey, _ download: Download) {
    download.lanes[kind]?.failed(key, at: platform.clock.now)
    update()
  }

  private func putBack(_ kind: TileKind, _ key: TileKey, _ download: Download) {
    download.lanes[kind]?.putBack(key)
    update()
  }

  /// NETW-8: 5 s, then twice as long after each failure, up to 5 min.
  nonisolated fileprivate static func wait(after failures: Int) -> Int64 {
    min(5000 << Int64(min(max(failures, 1) - 1, 10)), 300_000)
  }

  // MARK: The end of a download

  /// Notes the date. Its status changes when that is stored, with the size of all its tiles.
  private func complete(_ download: Download) {
    guard !download.isEnding, hold != .storage, rereadAt == nil else { return }
    download.isEnding = true
    records.complete(download.region, on: civilDate(of: platform.clock.now, in: platform.clock.zone))
    reload { [weak self] in
      guard let self, self.download === download, incomplete.first?.id == download.region else { return }
      download.isEnding = false
      // The date could not be written: tried again when there is space. After a read that failed nobody
      // knows: the next one decides.
      if rereadAt == nil { isStorageLow = true }
    }
  }

  // MARK: Storage (KEEP-3, APPLE-3)

  private func checkStorage() {
    storageCheckedAt = platform.clock.now
    let free = platform.storage.freeBytesForImportantUse
    isStorageLow = free.map { $0 < Self.neededBytes } ?? false
  }

  /// Reading the free space asks the system: once a second is enough while tiles arrive.
  private func checkStorageNowAndThen() {
    guard !isStorageLow, platform.clock.now - (storageCheckedAt ?? Instant(ms: 0)) >= 1000 else { return }
    checkStorage()
  }

  // MARK: The background task (APPLE-3)

  private func askForTask() {
    guard isInFront, task == nil, mayAskForTask, regionsBeingAdded > 0 || !incomplete.isEmpty else { return }
    mayAskForTask = false
    regionsOfTask = []
    task = platform.background.begin(title: Self.taskTitle) { [weak self] in
      // In front the download goes on without it; in the background it pauses until the return. No
      // new one before then: the user may have stopped this one where the system shows it.
      self?.task = nil
      self?.mayAskForTask = false
      self?.update()
    }
  }

  private func updateTask() {
    guard let task else { return }
    let shown = incomplete
    // Not while a deletion is being written: a region that cannot be removed goes on downloading.
    guard regionsBeingAdded > 0 || !shown.isEmpty || !leaving.isEmpty else {
      self.task = nil
      mayAskForTask = true
      return task.end(success: true)
    }
    regionsOfTask.formUnion(shown.map(\.id))
    let counted = stored.filter { regionsOfTask.contains($0.id) && !leaving.contains($0.id) }
    let total = counted.reduce(0) { $0 + $1.tiles }
    let done = counted.reduce(0) { $0 + ($1.completedOn == nil ? tilesDone($1) : $1.tiles) }
    guard total > 0 else { return }
    let text =
      switch hold {
      case .storage: "Waiting for storage"
      case .network: "Waiting for network"
      case .paused, nil: "\(Self.percent(done, of: total)) %"
      }
    task.report(subtitle: text, done: Int64(done), total: Int64(total))
  }

  // MARK: What the user sees

  private func tilesDone(_ record: RegionRecord) -> Int {
    guard let download, download.region == record.id, let missing = download.missing else { return record.tilesDone }
    return record.tiles - missing
  }

  /// Rounded down; 100 only when the region is complete.
  private static func percent(_ done: Int, of total: Int) -> Int { min(done * 100 / max(total, 1), 99) }

  private func publish() {
    let hold = hold
    let shown = stored.filter { !leaving.contains($0.id) }.map { record -> RegionProgress in
      if let date = record.completedOn {
        return RegionProgress(record: record, status: .complete(on: date, bytes: record.bytes))
      }
      var record = record
      record.tilesDone = tilesDone(record)
      let percent = Self.percent(record.tilesDone, of: record.tiles)
      let status: RegionStatus =
        switch hold {
        case _ where record.id != download?.region: .waiting
        case .paused: .paused
        case .storage: .waitingForStorage(percent: percent)
        case .network: .waitingForNetwork(percent: percent)
        case nil: .downloading(percent: percent)
        }
      return RegionProgress(record: record, status: status)
    }
    let isChanged = shown.map(\.id) != regions.map(\.id) || shown.map(\.status) != regions.map(\.status)
    regions = shown
    isDownloading = hold == nil && download != nil
    if isChanged { changes.tell() }
  }
}

/// The region that downloads now, with what it still needs.
@MainActor private final class Download {
  let region: Int64
  /// By server; empty until the database has said what is missing.
  var lanes: [TileKind: Lane] = [:]
  var isEnding = false

  init(region: Int64) {
    self.region = region
  }

  /// The tiles that are neither stored nor known to be missing; nil until they are known.
  var missing: Int? { lanes.isEmpty ? nil : lanes.values.reduce(0) { $0 + $1.count } }

  var isIdle: Bool { lanes.values.allSatisfy(\.active.isEmpty) }

  /// Gives up the requests, sent or not; what has arrived is still stored.
  func cancelRequests() {
    for kind in lanes.keys { lanes[kind]?.cancelRequests() }
  }
}

/// The tiles that a region still needs of one server.
private struct Lane {
  private struct Failure {
    var count: Int
    var retryAt: Instant
  }

  /// Not tried yet, the last one first.
  private var untried: [TileKey]
  private var failures: [TileKey: Failure] = [:]
  /// The failed ones that are not on their way.
  private var toRetry: Set<TileKey> = []
  /// Those on their way, each with its request while it has one.
  var active: [TileKey: Cancel?] = [:]

  init(_ keys: [TileKey]) {
    untried = keys.reversed()
  }

  var count: Int { untried.count + toRetry.count + active.count }

  /// Tiles are missing, and none of them has failed.
  var goesWell: Bool { count > 0 && failures.isEmpty }

  /// The next tile, a failed one whose wait has ended before a new one; nil: none may start. New ones
  /// only when `isItsTurn`.
  mutating func take(at now: Instant, atOnce limit: Int, isItsTurn: Bool) -> TileKey? {
    guard active.count < limit else { return nil }
    let due = toRetry.filter { failures[$0]!.retryAt <= now }.min(by: isEarlier)
    if let due { toRetry.remove(due) }
    guard let key = due ?? (isItsTurn ? untried.popLast() : nil) else { return nil }
    active[key] = .some(nil)
    return key
  }

  func nextRetry(atOnce limit: Int) -> Instant? {
    active.count < limit ? toRetry.map { failures[$0]!.retryAt }.min() : nil
  }

  mutating func finished(_ key: TileKey) {
    active[key] = nil
    failures[key] = nil
  }

  mutating func failed(_ key: TileKey, at now: Instant) {
    active[key] = nil
    let count = (failures[key]?.count ?? 0) + 1
    failures[key] = Failure(count: count, retryAt: now + RegionDownloader.wait(after: count))
    toRetry.insert(key)
  }

  /// It was not tried: it keeps its place, or its wait.
  mutating func putBack(_ key: TileKey) {
    active[key] = nil
    if failures[key] == nil { untried.append(key) } else { toRetry.insert(key) }
  }

  mutating func cancelRequests() {
    // The first one last, so that it is the next again.
    for key in active.keys.sorted(by: { ($0.z, $0.x, $0.y) > ($1.z, $1.x, $1.y) }) {
      guard let request = active[key] ?? nil else { continue }
      request.cancel()
      putBack(key)
    }
  }

  private func isEarlier(_ a: TileKey, _ b: TileKey) -> Bool {
    let (first, second) = (failures[a]!.retryAt, failures[b]!.retryAt)
    return (first.ms, a.z, a.x, a.y) < (second.ms, b.z, b.x, b.y)
  }
}
