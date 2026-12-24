// The elevation tiles for the computations: memory, then `TileStore`, then `Scheduler` (NETW-3,
// NETW-5, NETW-8, TERR-2). A compute thread asks its reader and blocks; everything else happens on
// the main actor. What both see is in `Shared`, under one lock.
import Foundation
import SunshineCore
import SunshinePlatform

/// What a computation needs tiles for. A failed tile is requested again only when its need changes
/// (NETW-8), and a need that is gone drops its waiting requests.
public struct NeedID: Hashable, Sendable {
  public let name: String

  public init(_ name: String) {
    self.name = name
  }

  public static let altitude = NeedID("altitude")
  public static let horizon = NeedID("horizon")
  public static let overlay = NeedID("overlay")
  public static let agreement = NeedID("agreement")
}

/// Where the tiles that were read came from (CFG-4 `Tiles`).
public struct SourceCounts: Sendable, Hashable {
  public var network, storage, memory, unavailable: Int

  public init(network: Int = 0, storage: Int = 0, memory: Int = 0, unavailable: Int = 0) {
    self.network = network
    self.storage = storage
    self.memory = memory
    self.unavailable = unavailable
  }
}

public struct TileCounts: Sendable, Hashable {
  public var byNeed: [NeedID: SourceCounts]
  /// The decoded tiles in memory.
  public var memoryBytes: Int64

  public init(byNeed: [NeedID: SourceCounts] = [:], memoryBytes: Int64 = 0) {
    self.byNeed = byNeed
    self.memoryBytes = memoryBytes
  }
}

@MainActor public final class ElevationStore: Service {
  /// A tile on its way from the store or the network to those who wait for it.
  @MainActor private final class Load {
    var kept: KeptTile?
    var ticket: Ticket?
  }

  /// A need that waits on the main thread.
  private struct Read {
    var keys: [TileKey]
    var reader: any TerrainReader
    var then: @MainActor ([TileHeights]) -> Void
  }

  private let platform: Platform
  private let tiles: TileStore
  private let scheduler: Scheduler
  private let connectivity: Connectivity
  private let shared: Guarded<Shared>
  /// By tile; a tile that is `open` has at most one, so it is requested once (NETW-3).
  private var loads: [TileKey: Load] = [:]
  private var reads: [NeedID: Read] = [:]
  /// The tile that `askForOne` asked for last.
  private var lastAsked: TileKey?
  private var hasEnded = false

  /// How many decoded tiles stay in memory at most, whatever a view needs. The largest one, an iPad Pro in
  /// full screen at map zoom 11, needs up to 584 for a day; such an iPad has 4 GB and more. A phone's day
  /// needs 221 at most, and gets no more room.
  public nonisolated static let mostTiles = 672

  /// `memoryLimit`: the bytes of the decoded tiles that stay in memory, the last used ones; a tile takes
  /// 1 MiB. `makeRoom` raises it for a view that needs more, up to `mostMemory`.
  public init(
    platform: Platform, tiles: TileStore, scheduler: Scheduler, connectivity: Connectivity,
    memoryLimit: Int64 = 256 << 20, mostMemory: Int64 = Int64(mostTiles) << 20
  ) {
    self.platform = platform
    self.tiles = tiles
    self.scheduler = scheduler
    self.connectivity = connectivity
    shared = Guarded(Shared(memoryLimit: memoryLimit, mostMemory: mostMemory))
    connectivity.onChange { [weak self] in $0 ? self?.networkReturned() : self?.scheduler.wentOffline() }
    connectivity.onCheck(.elevationTile) { [weak self] in self?.askForOne() ?? .needsNothing }
  }

  /// The tiles as a computation for this need reads them, from a compute thread. A reader serves the
  /// location or area for which it was made: after the next `needChanged` it knows no tile and asks
  /// for none, so take a new one then.
  public func reader(for need: NeedID) -> any TerrainReader {
    Reader(need, platform, shared) { [weak self] in self?.load($0) }
  }

  /// Gives what the need's reader would, all tiles together and without a thread that waits for them:
  /// before this returns when none has to be loaded. A newer call for the need, and `needChanged`, take
  /// the place of an older one, whose `then` is not called any more.
  /// The need waits for no other tile any more: a request for one that was not sent yet is dropped (NETW-4).
  public func read(_ keys: [TileKey], for need: NeedID, then: @escaping @MainActor ([TileHeights]) -> Void) {
    drop(shared.with { $0.leave(need, but: keys) })
    let reader = reader(for: need)
    reader.want(keys)
    reads[need] = Read(keys: keys, reader: reader, then: then)
    answerReads()
  }

  private func answerReads() {
    for (need, read) in reads where !shared.with({ $0.isAwaited(read.keys, by: need) }) {
      reads[need] = nil
      read.then(read.keys.map(read.reader.heights))
    }
  }

  /// The need has another location or area: the requests that wait for it alone are dropped, and the
  /// failures that it met are forgotten, so that those tiles are asked for again (NETW-8). A request
  /// that was sent already goes on, and its tile is kept: it has cost the server its work. Not for
  /// every move of the camera: it `rests` at another place.
  public func needChanged(_ need: NeedID) {
    reads[need] = nil
    drop(shared.with { $0.end(need) })
  }

  /// Nobody waits for the need's tiles for now, but it is the same need: a request that was not sent yet
  /// is dropped, and a failure still counts. A tile that is read after this is asked for again.
  public func stopWaiting(_ need: NeedID) {
    reads[need] = nil
    drop(shared.with { $0.leave(need, but: []) })
  }

  /// A computation for the need has ended, or was given up, and its place is still the same one: what it
  /// read is forgotten, its reader knows no tile any more, and a request that was not sent yet is dropped.
  /// A failure still counts, for this need and for every other one (NETW-8).
  public func needEnded(_ need: NeedID) {
    reads[need] = nil
    drop(shared.with { $0.end(need, forgetsFailures: false) })
  }

  /// Ends the waiting of a need for tiles, and the requests of those that nobody else waits for.
  private func drop(_ left: (latches: [Latch<TileHeights>], alone: [TileKey])) {
    let (latches, alone) = left
    for latch in latches { latch.open(.unavailable) }
    for key in alone.sorted(by: Self.order) {
      if let load = loads[key] {
        // Without a ticket it is being read or decoded, and looks for itself who still needs it.
        guard load.ticket?.dropIfUnsent() == true else { continue }
        load.ticket = nil
        if !gaveUp(key) { request(key, load) }
      } else {
        _ = gaveUp(key)
      }
    }
  }

  public var counts: TileCounts { shared.with { $0.counts } }

  /// The tiles that the need reads again and again, such as those of the steps of a day: so many stay in
  /// memory, and a quarter of the usual limit beside them. With fewer, each step would drop what the next
  /// one reads first. 0: the need is gone, and what exceeds the usual limit goes at once.
  public func makeRoom(for need: NeedID, tiles: Int) { shared.with { $0.makeRoom(for: need, tiles) } }

  /// From now on the usual limit holds for every view: the system has said that there is no more room.
  public func memoryWarning() { shared.with { $0.dropHeld() } }

  public func shutDown() {
    hasEnded = true
    reads = [:]
    for load in loads.values { load.ticket?.cancel.cancel() }
    loads = [:]
    for latch in shared.with({ $0.endAll() }) { latch.open(.unavailable) }
  }

  // MARK: Loading a tile

  private func networkReturned() {
    // What was used without the network, whatever its age, is asked for when it is read again.
    shared.with { $0.forgetFailures() }
  }

  /// No internet seems to be there: asks for one of the tiles that a need could not have, each in turn; its
  /// answer is kept like any other.
  private func askForOne() -> Asked {
    let missed = shared.with { $0.missed }.sorted(by: Self.order)
    guard !hasEnded, !missed.isEmpty else { return .needsNothing }
    let idle = missed.filter { loads[$0] == nil }
    let next = lastAsked.flatMap { last in idle.first { Self.order(last, $0) } }
    guard let key = next ?? idle.first else { return .underway }
    lastAsked = key
    let load = Load()
    loads[key] = load
    tiles.read(.elevation, key) { [weak self] in
      guard let self, !hasEnded else { return }
      load.kept = $0
      ask(key, load)
    }
    return .sent
  }

  /// Compute threads wait for these tiles, or will soon.
  private func load(_ keys: [TileKey]) {
    for key in keys where !hasEnded && loads[key] == nil && !gaveUp(key) {
      let load = Load()
      loads[key] = load
      tiles.read(.elevation, key) { [weak self] in self?.wasRead(key, load, $0) }
    }
  }

  /// Whether nobody needs an open tile any more; then it is not open any more either.
  private func gaveUp(_ key: TileKey) -> Bool {
    guard shared.with({ $0.closeIfUnneeded(key) }) else { return false }
    loads[key] = nil
    return true
  }

  private func wasRead(_ key: TileKey, _ load: Load, _ kept: KeptTile?) {
    guard !hasEnded, !gaveUp(key) else { return }
    load.kept = kept
    let now = platform.clock.now
    if let kept, kept.freshUntil > now || shared.with({ $0.mayUseExpired(key, now) }) {
      use(kept, key, load)
    } else {
      request(key, load)
    }
  }

  private func request(_ key: TileKey, _ load: Load) {
    // Also behind a network without internet, where a request would wait for its timeout (decision I7).
    guard connectivity.isOnline else { return failed(key, load) }
    ask(key, load)
  }

  private func ask(_ key: TileKey, _ load: Load) {
    load.ticket = scheduler.ask(
      Source.address(.elevation, key), .elevationTile, headers: load.kept?.conditions ?? [:]
    ) { [weak self] in
      load.ticket = nil
      self?.answered(key, load, $0)
    }
  }

  private func answered(_ key: TileKey, _ load: Load, _ result: Result<Answer, RequestFailure>) {
    guard case .success(let answer) = result else { return failed(key, load) }
    switch answer.status {
    case 200:
      decode(answer.body, key) { [weak self] tile in
        guard let self else { return }
        // An unreadable answer is a failure, and nothing of it is kept (NETW-6).
        guard let tile else { return failed(key, load) }
        tiles.keep(.elevation, key, answer) { _ in }
        finish(key, .tile(tile), freshUntil: freshUntil(answer), from: .network)
      }
    case 404:
      tiles.keep(.elevation, key, answer) { _ in }
      finish(key, Self.missing(key), freshUntil: freshUntil(answer), from: .network)
    default:
      guard var kept = load.kept, !kept.conditions.isEmpty else { return failed(key, load) }
      let sent = kept.sentValidators
      tiles.refresh(.elevation, key, sentEtag: sent.etag, sentLastModified: sent.lastModified, answer)
      kept.freshUntil = freshUntil(answer)
      use(kept, key, load)
    }
  }

  /// On a failure the stored tile is used whatever its age; without one the tile is unavailable.
  private func failed(_ key: TileKey, _ load: Load) {
    guard let kept = load.kept else {
      return finish(key, .unavailable, freshUntil: platform.clock.now, from: .unavailable, afterFailure: true)
    }
    use(kept, key, load, afterFailure: true)
  }

  private func use(_ kept: KeptTile, _ key: TileKey, _ load: Load, afterFailure: Bool = false) {
    guard let body = kept.body else {
      return finish(
        key, Self.missing(key), freshUntil: kept.freshUntil, from: .storage, afterFailure: afterFailure)
    }
    decode(body, key) { [weak self] tile in
      guard let self else { return }
      if let tile {
        finish(key, .tile(tile), freshUntil: kept.freshUntil, from: .storage, afterFailure: afterFailure)
      } else {
        // The stored file is of no use: as if there were none.
        load.kept = nil
        if afterFailure {
          failed(key, load)
        } else if !gaveUp(key) {
          request(key, load)
        }
      }
    }
  }

  private func decode(_ body: Data, _ key: TileKey, _ done: @escaping @MainActor (ElevationTile?) -> Void) {
    _ = platform.tasks.compute(
      "decode an elevation tile", .selected, { _ in try? decodeElevationTile(body, key: key) },
      then: { [weak self] in if self?.hasEnded == false { done($0) } })
  }

  private func finish(
    _ key: TileKey, _ heights: TileHeights, freshUntil: Instant,
    from source: TileSource, afterFailure: Bool = false
  ) {
    loads[key] = nil
    let now = platform.clock.now
    let latches = shared.with { shared in
      shared.close(key, heights, freshUntil: freshUntil, now: now, from: source, afterFailure: afterFailure)
    }
    for latch in latches { latch.open(heights) }
    answerReads()
  }

  /// What a 404 stands for (TERR-2).
  private static func missing(_ key: TileKey) -> TileHeights { key.z <= 12 ? .sea : .notPublished }

  private static func order(_ a: TileKey, _ b: TileKey) -> Bool { (a.z, a.x, a.y) < (b.z, b.x, b.y) }
}

private enum TileSource: Sendable { case network, storage, memory, unavailable }

/// What the compute threads and the main actor share.
private struct Shared: Sendable {
  struct Held: Sendable {
    var heights: TileHeights
    var freshUntil: Instant
    var lastUse: UInt64

    var bytes: Int64 {
      guard case .tile(let tile) = heights else { return 0 }
      return Int64(tile.heights.count * MemoryLayout<Float>.stride)
    }
  }

  /// A tile that could not be had is not asked for again before one of the needs that met the
  /// failure changes, or the network returns (NETW-8).
  struct Failure: Sendable {
    var met: Set<NeedID>
    /// Whether an expired tile stands in for it.
    var hasKept: Bool
  }

  enum Look: Sendable {
    case there(TileHeights)
    case coming(Latch<TileHeights>)
  }

  /// A computation that goes on for a while uses a tile again that has expired since it was read:
  /// for so long, and only for the same location or area.
  static let useOfExpired: Int64 = 600_000

  private let memoryLimit: Int64
  private var mostMemory: Int64
  private var room: [NeedID: Int] = [:]
  private var held: [TileKey: Held] = [:]
  private var bytes: Int64 = 0
  private var uses: UInt64 = 0
  /// The tiles on their way, with a latch for each need that waits.
  private var open: [TileKey: [NeedID: Latch<TileHeights>]] = [:]
  private var failures: [TileKey: Failure] = [:]
  /// When each need read a tile that was fresh, or as fresh as it could be had.
  private var readAt: [NeedID: [TileKey: Instant]] = [:]
  private var sources: [NeedID: [TileKey: TileSource]] = [:]
  private var generations: [NeedID: Int] = [:]
  private var hasEnded = false

  init(memoryLimit: Int64, mostMemory: Int64) {
    self.memoryLimit = memoryLimit
    self.mostMemory = mostMemory
  }

  /// The bytes of the tiles that stay in memory now.
  private var limit: Int64 {
    let tile = Int64(ElevationTile.side * ElevationTile.side * MemoryLayout<Float>.stride)
    let needed = room.values.reduce(0) { $0 + Int64($1) * tile }
    return max(memoryLimit, min(mostMemory, needed + memoryLimit / 4))
  }

  mutating func makeRoom(for need: NeedID, _ tiles: Int) {
    room[need] = tiles == 0 ? nil : tiles
    dropOld()
  }

  func generation(of need: NeedID) -> Int { generations[need, default: 0] }

  /// A compute thread needs a tile. `start`: whether it is the first to ask for it.
  mutating func look(
    _ key: TileKey, for need: NeedID, generation: Int, now: Instant, isOnline: Bool, start: inout [TileKey],
    latch: () -> Latch<TileHeights>
  ) -> Look {
    guard !hasEnded, generation == self.generation(of: need) else { return .there(.unavailable) }
    let failure = failures[key]
    if let tile = held[key],
      tile.freshUntil > now || !isOnline || failure != nil || wasJustRead(key, by: need, now)
    {
      failures[key]?.met.insert(need)
      uses += 1
      held[key]?.lastUse = uses
      note(key, need, now, .memory)
      return .there(tile.heights)
    }
    if let failure, !failure.hasKept {
      failures[key]?.met.insert(need)
      note(key, need, now, .unavailable)
      return .there(.unavailable)
    }
    if let latch = open[key]?[need] { return .coming(latch) }
    if open[key] == nil { start.append(key) }
    let latch = latch()
    open[key, default: [:]][need] = latch
    return .coming(latch)
  }

  /// Whether an expired stored tile is used without a request: after a failure, or by those who have
  /// read it already.
  func mayUseExpired(_ key: TileKey, _ now: Instant) -> Bool {
    failures[key] != nil || open[key]?.keys.allSatisfy { wasJustRead(key, by: $0, now) } == true
  }

  /// The tiles that a need could not have, or only an expired one of.
  var missed: [TileKey] { failures.filter { !$0.value.met.isEmpty }.map(\.key) }

  /// Whether one of the tiles is still to come for the need.
  func isAwaited(_ keys: [TileKey], by need: NeedID) -> Bool { keys.contains { open[$0]?[need] != nil } }

  private func wasJustRead(_ key: TileKey, by need: NeedID, _ now: Instant) -> Bool {
    readAt[need]?[key].map { (0..<Self.useOfExpired).contains(now - $0) } ?? false
  }

  private mutating func note(
    _ key: TileKey, _ need: NeedID, _ now: Instant, _ source: TileSource
  ) {
    if source != .unavailable, readAt[need]?[key] == nil { readAt[need, default: [:]][key] = now }
    let before = sources[need]?[key]
    if before == nil || before == .unavailable { sources[need, default: [:]][key] = source }
  }

  mutating func closeIfUnneeded(_ key: TileKey) -> Bool {
    guard open[key]?.isEmpty != false else { return false }
    open[key] = nil
    return true
  }

  /// A tile has arrived, or will not. Gives the latches of those who wait.
  mutating func close(
    _ key: TileKey, _ heights: TileHeights, freshUntil: Instant, now: Instant,
    from source: TileSource, afterFailure: Bool
  ) -> [Latch<TileHeights>] {
    let waiting = open.removeValue(forKey: key) ?? [:]
    let isUnavailable = if case .unavailable = heights { true } else { false }
    // Those that met an earlier failure still lack the tile.
    let met = Set(waiting.keys).union(failures[key]?.met ?? [])
    failures[key] = afterFailure ? Failure(met: met, hasKept: !isUnavailable) : nil
    for need in waiting.keys {
      readAt[need]?[key] = nil
      note(key, need, now, source)
    }
    if !isUnavailable { hold(key, heights, freshUntil) }
    return Array(waiting.values)
  }

  private mutating func hold(_ key: TileKey, _ heights: TileHeights, _ freshUntil: Instant) {
    uses += 1
    let tile = Held(heights: heights, freshUntil: freshUntil, lastUse: uses)
    bytes += tile.bytes - (held.updateValue(tile, forKey: key)?.bytes ?? 0)
    dropOld()
  }

  private mutating func dropOld() {
    let limit = limit
    while bytes > limit, let last = held.min(by: { $0.value.lastUse < $1.value.lastUse }) {
      bytes -= last.value.bytes
      held[last.key] = nil
    }
  }

  /// The need changed, or a computation for it has ended: gives its latches, and the tiles that nobody
  /// else waits for.
  mutating func end(
    _ need: NeedID, forgetsFailures: Bool = true
  ) -> (latches: [Latch<TileHeights>], alone: [TileKey]) {
    generations[need, default: 0] += 1
    readAt[need] = nil
    sources[need] = nil
    if forgetsFailures { failures = failures.filter { !$0.value.met.contains(need) } }
    return leave(need, but: [])
  }

  /// The need waits for these tiles only: gives the latches of the others, and those of them that nobody
  /// else waits for.
  mutating func leave(_ need: NeedID, but keys: [TileKey]) -> (latches: [Latch<TileHeights>], alone: [TileKey]) {
    var latches: [Latch<TileHeights>] = []
    var alone: [TileKey] = []
    for (key, waiting) in open where !keys.contains(key) {
      guard let latch = waiting[need] else { continue }
      latches.append(latch)
      open[key]?[need] = nil
      if waiting.count == 1 { alone.append(key) }
    }
    return (latches, alone)
  }

  mutating func endAll() -> [Latch<TileHeights>] {
    hasEnded = true
    defer { open = [:] }
    return open.values.flatMap(\.values)
  }

  mutating func forgetFailures() {
    failures = [:]
    readAt = [:]
  }

  mutating func dropHeld() {
    held = [:]
    bytes = 0
    mostMemory = memoryLimit
  }

  var counts: TileCounts {
    TileCounts(
      byNeed: sources.mapValues { tiles in
        tiles.values.reduce(into: SourceCounts()) { counts, source in
          switch source {
          case .network: counts.network += 1
          case .storage: counts.storage += 1
          case .memory: counts.memory += 1
          case .unavailable: counts.unavailable += 1
          }
        }
      }, memoryBytes: bytes)
  }
}

private final class Reader: TerrainReader {
  private let need: NeedID
  private let generation: Int
  private let platform: Platform
  private let shared: Guarded<Shared>
  private let load: @MainActor ([TileKey]) -> Void

  init(
    _ need: NeedID, _ platform: Platform, _ shared: Guarded<Shared>, load: @escaping @MainActor ([TileKey]) -> Void
  ) {
    self.need = need
    self.platform = platform
    self.shared = shared
    self.load = load
    generation = shared.with { $0.generation(of: need) }
  }

  func heights(_ key: TileKey) -> TileHeights {
    switch look([key])[0] {
    case .there(let heights): heights
    case .coming(let latch): latch.wait()
    }
  }

  func want(_ keys: [TileKey]) { _ = look(keys) }

  private func look(_ keys: [TileKey]) -> [Shared.Look] {
    let (now, isOnline, tasks) = (platform.clock.now, platform.connectivity.isOnline, platform.tasks)
    let (looks, start) = shared.with { [need, generation] shared in
      var start: [TileKey] = []
      let looks = keys.map { key in
        shared.look(key, for: need, generation: generation, now: now, isOnline: isOnline, start: &start) {
          Latch(tasks, "the elevation tile \(key)")
        }
      }
      return (looks, start)
    }
    if !start.isEmpty {
      let load = load
      tasks.main("load elevation tiles") { load(start) }
    }
    return looks
  }
}
