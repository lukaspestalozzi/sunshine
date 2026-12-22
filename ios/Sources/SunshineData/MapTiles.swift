// The images of the map tiles in view, their retries and stand-ins (VIEW-6, NETW-3, NETW-5, NETW-8).
import Foundation
import SunshineCore
import SunshinePlatform

/// What the map can draw for a tile.
public enum MapTileImage: Sendable, Hashable {
  /// On its way: a stand-in or Fog until then.
  case loading
  /// The PNG file as the server sent it; the view decodes it.
  case png(Data)
  /// Not published, or failed and not kept: Fog (VIEW-6). A failed one is tried again by itself.
  case blank
}

@MainActor public final class MapTiles: Service {
  /// What the app has of a tile in memory, and what it still does for it.
  @MainActor private final class Entry {
    let key: TileKey
    var image = MapTileImage.loading
    var wasRead = false
    /// The stored tile behind the image; nil when there is none, or none is known yet.
    var kept: KeptTile?
    /// When the server last said that `kept` is right.
    var checkedAt: Instant?
    var isBusy = false
    var ticket: Ticket?
    /// The failures since the last answer; each doubles the wait before the next request (NETW-8).
    var failures = 0
    var failedAt: Instant?
    var retry: Cancel?
    var lastNeeded: UInt64 = 0

    init(_ key: TileKey) {
      self.key = key
    }

    var bytes: Int {
      if case .png(let file) = image { return file.count }
      return 0
    }

    func stop() {
      isBusy = false
      ticket = nil
    }

    /// Forgets the next request, unless it was sent already.
    func dropRequest() {
      retry?.cancel()
      retry = nil
      if ticket?.dropIfUnsent() == true { stop() }
    }
  }

  private let platform: Platform
  private let tiles: TileStore
  private let scheduler: Scheduler
  private let connectivity: Connectivity
  private let memoryLimit: Int
  private var entries: [TileKey: Entry] = [:]
  private var visible: [TileKey] = []
  private var needs: UInt64 = 0
  private var isInFront = true
  private var hasEnded = false

  /// A tile that expires at once, or nearly so, is not asked for at every move of the map.
  private static let checkInterval: Int64 = 60_000

  /// `memoryLimit`: the bytes of the tiles out of view that stay in memory, the last shown ones.
  public init(
    platform: Platform, tiles: TileStore, scheduler: Scheduler, connectivity: Connectivity,
    memoryLimit: Int = 32 << 20
  ) {
    self.platform = platform
    self.tiles = tiles
    self.scheduler = scheduler
    self.connectivity = connectivity
    self.memoryLimit = memoryLimit
    connectivity.onChange { [weak self] in $0 ? self?.networkReturned() : self?.scheduler.wentOffline() }
    scheduler.onSign = { [weak connectivity] in connectivity?.heard($0, from: $1) }
    connectivity.onCheck(.mapTile) { [weak self] in self?.askForOne() ?? .needsNothing }
  }

  /// What there is of a tile now; never starts a request.
  public func image(_ key: TileKey) -> MapTileImage { entries[key]?.image ?? .loading }

  /// The nearest tile of up to 4 lower zooms whose image is in memory: it may stand in, enlarged,
  /// for a tile that is `loading` (overview A12).
  public func standIn(for key: TileKey) -> (key: TileKey, png: Data)? {
    guard image(key) == .loading else { return nil }
    for step in 1...4 where key.z >= step {
      let lower = TileKey(z: key.z - step, x: key.x >> step, y: key.y >> step)
      if case .png(let file) = image(lower) { return (lower, file) }
    }
    return nil
  }

  /// The tiles that the map shows: these are fetched in this order, and requests for others are
  /// dropped, but for those that were sent already: their tiles are kept.
  public func setVisible(_ keys: [TileKey]) {
    guard !hasEnded else { return }
    guard keys != visible else { return loadVisible() }
    let shown = Set(keys)
    for key in visible where !shown.contains(key) { entries[key]?.dropRequest() }
    visible = keys
    needs += 1
    for key in keys {
      let entry = entries[key] ?? Entry(key)
      entries[key] = entry
      entry.lastNeeded = needs
      load(entry)
    }
    dropOld()
  }

  /// An image has changed. One receiver: the map's scene.
  public var onChange: (@MainActor () -> Void)?

  public func enteredBackground() {
    isInFront = false
    for entry in entries.values { entry.dropRequest() }
  }

  public func enteredForeground() {
    isInFront = true
    loadVisible()
  }

  public func memoryWarning() { dropOld(to: 0) }

  public func shutDown() {
    hasEnded = true
    onChange = nil
    for entry in entries.values {
      entry.retry?.cancel()
      entry.ticket?.cancel.cancel()
    }
    entries = [:]
  }

  // MARK: Loading

  private func loadVisible() {
    for key in visible { if let entry = entries[key] { load(entry) } }
  }

  /// Brings a tile in view up to date, unless that is on its way or has to wait.
  private func load(_ entry: Entry) {
    guard !hasEnded, isInFront, !entry.isBusy, entry.retry == nil else { return }
    guard entry.wasRead else {
      entry.isBusy = true
      return tiles.read(.map, entry.key) { [weak self] in self?.wasRead(entry, $0) }
    }
    if let kept = entry.kept {
      let now = platform.clock.now
      if kept.freshUntil > now { return }
      if entry.failedAt == nil, let checkedAt = entry.checkedAt,
        (0..<Self.checkInterval).contains(now - checkedAt)
      {
        return
      }
    }
    request(entry)
  }

  private func wasRead(_ entry: Entry, _ kept: KeptTile?) {
    guard isCurrent(entry) else { return }
    entry.isBusy = false
    entry.wasRead = true
    if let kept, kept.notPublished || kept.body.map(isMapTile) == true {
      entry.kept = kept
      let isFresh = kept.freshUntil > platform.clock.now
      // An expired tile is shown while it is asked for again; an expired 404 may be a tile by now.
      if isFresh || kept.body != nil { show(kept.body.map { .png($0) } ?? .blank, entry) }
      if isFresh { return }
    }
    if visibleNow(entry) { request(entry) }
  }

  private func request(_ entry: Entry) {
    guard connectivity.isOnline else { return offline(entry) }
    // The wait since the last failure holds also for a tile that was out of view meanwhile.
    if let failedAt = entry.failedAt {
      let whole = Self.wait(after: entry.failures)
      let wait = min(whole, failedAt + whole - platform.clock.now)
      if wait > 0 { return retry(entry, in: wait) }
    }
    ask(entry)
  }

  private func ask(_ entry: Entry) {
    entry.isBusy = true
    entry.ticket = scheduler.ask(
      Source.address(.map, entry.key), .mapTile, headers: entry.kept?.conditions ?? [:]
    ) { [weak self] in
      guard let self, isCurrent(entry) else { return }
      entry.stop()
      answered(entry, $0)
      dropOld()
    }
  }

  private func answered(_ entry: Entry, _ result: Result<Answer, RequestFailure>) {
    let answer: Answer
    switch result {
    case .success(let whole): answer = whole
    case .failure(.offline): return offline(entry)
    case .failure: return failed(entry)
    }
    switch answer.status {
    case 200 where isMapTile(answer.body), 404:
      let isTile = answer.status == 200
      tiles.keep(.map, entry.key, answer) { _ in }
      entry.kept = KeptTile(
        body: isTile ? answer.body : nil, notPublished: !isTile, freshUntil: freshUntil(answer),
        etag: header("ETag", of: answer.headers), lastModified: header("Last-Modified", of: answer.headers))
    case 304 where entry.kept?.conditions.isEmpty == false:
      let sent = entry.kept?.sentValidators
      tiles.refresh(.map, entry.key, sentEtag: sent?.etag, sentLastModified: sent?.lastModified, answer)
      entry.kept?.freshUntil = freshUntil(answer)
    default:
      // Among them an unreadable answer (NETW-6).
      return failed(entry)
    }
    entry.checkedAt = answer.receivedAt
    entry.failures = 0
    entry.failedAt = nil
    show(entry.kept?.body.map { .png($0) } ?? .blank, entry)
  }

  /// Shows a stored tile whatever its age, else Fog, and asks again later while the tile is needed.
  private func failed(_ entry: Entry) {
    entry.failures += 1
    entry.failedAt = platform.clock.now
    show(entry.kept?.body.map { .png($0) } ?? .blank, entry)
    if visibleNow(entry) { request(entry) }
  }

  /// Without a network nothing is asked for; `networkReturned` goes on.
  private func offline(_ entry: Entry) {
    show(entry.kept?.body.map { .png($0) } ?? .blank, entry)
  }

  private func networkReturned() {
    for entry in entries.values {
      // At least 1 s after the last failure (overview A15); the waits grow from there again.
      entry.failures = min(entry.failures, 1)
      entry.retry?.cancel()
      entry.retry = nil
    }
    loadVisible()
  }

  /// No internet seems to be there: asks for the one tile in view that failed longest ago, else for
  /// one that is shown; its answer is kept like any other.
  private func askForOne() -> Asked {
    guard !hasEnded, !visible.isEmpty else { return .needsNothing }
    let idle = visible.compactMap { entries[$0] }.filter { $0.wasRead && !$0.isBusy }
    guard let entry = idle.min(by: { $0.failedAt?.ms ?? .max < $1.failedAt?.ms ?? .max }) else { return .underway }
    ask(entry)
    return .sent
  }

  private func retry(_ entry: Entry, in ms: Int64) {
    entry.retry = platform.clock.after(ms, "map tile again") { [weak self] in
      entry.retry = nil
      self?.load(entry)
    }
  }

  /// 1, 2, 4 s and so on (overview A15).
  private static func wait(after failures: Int) -> Int64 { 1000 << Int64(min(max(failures, 1) - 1, 30)) }

  private func visibleNow(_ entry: Entry) -> Bool { isInFront && entry.lastNeeded == needs }

  private func isCurrent(_ entry: Entry) -> Bool { !hasEnded && entries[entry.key] === entry }

  private func show(_ image: MapTileImage, _ entry: Entry) {
    guard entry.image != image else { return }
    entry.image = image
    onChange?()
  }

  // MARK: Memory

  /// Drops the images out of view that were shown longest ago. What failed keeps its place, so that
  /// its wait holds, but costs nothing.
  private func dropOld(to limit: Int? = nil) {
    let limit = limit ?? memoryLimit
    let old = entries.values.filter { $0.lastNeeded != needs && !$0.isBusy }.sorted { $0.lastNeeded > $1.lastNeeded }
    var bytes = 0
    for (place, entry) in old.enumerated() {
      bytes += entry.bytes
      if bytes > limit || place >= 1000 { entries[entry.key] = nil }
    }
  }
}

/// Whether a file is a whole tile of the map: a PNG of 256 × 256 px (SRC-1) with every chunk up to
/// its end. It reads the frames of the chunks only; the view decodes the pixels. Every answer for a map
/// tile that fails it is unreadable (NETW-6), also one for a region.
public func isMapTile(_ file: Data) -> Bool {
  file.withUnsafeBytes { bytes in
    func number(at offset: Int) -> Int { (0..<4).reduce(0) { $0 << 8 | Int(bytes[offset + $1]) } }
    let signature: [UInt8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]
    let frame = 12
    guard bytes.count >= 8 + frame + 13, bytes.prefix(8).elementsEqual(signature),
      bytes[12..<16].elementsEqual("IHDR".utf8), number(at: 16) == 256, number(at: 20) == 256
    else { return false }
    var offset = 8
    var hasPixels = false
    while offset + frame <= bytes.count {
      let type = bytes[offset + 4..<offset + 8]
      offset += frame + number(at: offset)
      if type.elementsEqual("IDAT".utf8) { hasPixels = true }
      if type.elementsEqual("IEND".utf8) { return hasPixels && offset <= bytes.count }
    }
    return false
  }
}
