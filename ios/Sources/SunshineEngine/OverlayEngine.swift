// The overlay of the selected time and the steps of its day (OVL-2, OVL-6 to OVL-9): the selected step
// first and on all threads, then the others in the background; what is computed is kept by area, date
// and resolution, and a pan takes over the cells of a kept day (`OverlayDay`).
import SunshineCore
import SunshineData
import SunshinePlatform

/// What a map view shows: the area of an overlay, and the one that a page works on (VIEW-3).
public struct OverlayArea: Sendable, Hashable, Codable {
  public var centre: LatLon
  public var mapZoom: Double
  public var widthPt, heightPt: Double

  public init(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double) {
    self.centre = centre
    self.mapZoom = mapZoom
    self.widthPt = widthPt
    self.heightPt = heightPt
  }
}

/// A computed step, ready to draw: its cells' grid is fixed to the world, so the map can move and
/// scale it until its replacement is ready (OVL-6).
public struct OverlayImage: Sendable {
  public var cells: OverlayCells
  /// The step.
  public var at: Instant
  /// Another number for other cells: the view draws the image again only when it changes.
  public var version: Int

  public init(cells: OverlayCells, at: Instant, version: Int) {
    self.cells = cells
    self.at = at
    self.version = version
  }
}

public enum OverlayNotice: Sendable, Hashable {
  /// Below map zoom 11 (OVL-2).
  case zoomIn
  /// Part of the view lacks the overlay of the selected time (OVL-6).
  case computing
}

@MainActor public final class OverlayEngine: Service {
  /// What the map draws; nil: nothing.
  public private(set) var shown: OverlayImage?
  public private(set) var notice: OverlayNotice?
  /// The steps of the shown day that are ready (INFO-6).
  public private(set) var readySteps = 0
  /// What the debug box says of the day (CFG-4).
  public private(set) var dayStats = OverlayDayStats()

  /// The computation of the selected step.
  private struct Running {
    var step: Int
    var job: Cancel
  }

  /// The jobs that have begun and not returned. A cancelled one that waits for a tile returns when the
  /// tile comes, and holds its thread until then.
  private struct Begun {
    var selected: Set<Int> = []
    var background: Set<Int> = []
    /// Whether the next computation waits for one of them to return.
    var isAwaited = false
  }

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let connectivity: Connectivity
  private let stats: Stats
  private let need: NeedID
  /// The reader of `Works`, which knows the tiles that were read; nil: the engine takes its own.
  private let givenReader: (any TerrainReader)?
  private let changes = Observers<Void>()

  /// Draws and computes nothing below it (OVL-2).
  public nonisolated static let lowestZoom = 11.0

  private var day: OverlayDay?
  /// The computed days, the one used last first (OVL-8).
  private var kept: [OverlayDay] = []
  private var selected = Instant(ms: 0)
  private var reader: (any TerrainReader)?
  private var running: Running?
  /// The computations of the other steps, by step.
  private var background: [Int: (id: Int, job: Cancel)] = [:]
  private let begun = Guarded(Begun())
  private var lastJob = 0
  private var willAdvance = false
  /// While the camera moves (VIEW-8).
  private var isPaused = false
  /// Counts the causes to try unknown cells again: a day is shown, or the network returns.
  private var attempt = 0
  private var lastVersion = 0
  /// Since the work on the shown day began, while there is some.
  private var dayTime: (@Sendable () -> Double)?

  public convenience init(
    platform: Platform, compute: Compute, elevation: ElevationStore, connectivity: Connectivity, stats: Stats
  ) {
    self.init(
      platform: platform, compute: compute, elevation: elevation, connectivity: connectivity, stats: stats,
      need: .overlay, reader: nil)
  }

  private init(
    platform: Platform, compute: Compute, elevation: ElevationStore, connectivity: Connectivity, stats: Stats,
    need: NeedID, reader: (any TerrainReader)?
  ) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.connectivity = connectivity
    self.stats = stats
    self.need = need
    givenReader = reader
  }

  /// An engine of the same kind without a kept day, for the timed works (STEPS 6.16): its jobs belong to
  /// another need, and its tiles come from the given reader.
  func another(for need: NeedID, reader: any TerrainReader) -> OverlayEngine {
    OverlayEngine(
      platform: platform, compute: compute, elevation: elevation, connectivity: connectivity, stats: stats,
      need: need, reader: reader)
  }

  /// Shows the day of an area at rest: the selected step first, then the rest in the background. The
  /// same arguments again change nothing; another `selected` alone does not restart the day.
  public func show(area: OverlayArea, day: Day, resolution: Resolution, selected: Instant) {
    guard area.mapZoom >= Self.lowestZoom else {
      // At once, also what was drawn before (OVL-2; overview decision 30).
      guard self.day != nil || notice != .zoomIn else { return }
      leave()
      notice = .zoomIn
      return changes.tell()
    }
    let key = OverlayDay.Key(area: area, day: day, resolution: resolution)
    let wasPaused = isPaused
    isPaused = false
    if self.day?.key != key {
      begin(key)
    } else if selected == self.selected {
      // At rest where it was before: the work goes on.
      if wasPaused { advanceSoon() }
      return
    }
    self.selected = selected
    showSelected()
    changes.tell()
    advanceSoon()
  }

  /// `Off`: draws and computes nothing; the computed days are kept.
  public func hide() {
    guard day != nil || notice != nil else { return }
    leave()
    changes.tell()
  }

  /// Computes the shown day's unknown cells again.
  public func networkReturned() {
    // A computation that runs may have met a failure before: its unknown cells are tried again too.
    attempt += 1
    advanceSoon()
  }

  /// The state of the cell under the crosshair at a step (INFO-6). Of another day than the shown one
  /// nothing is known: while the camera moves that is still the day before (PRIN-2).
  public func stepState(at t: Instant) -> StepState {
    guard let day, day.key.day.start <= t, t < day.key.day.end, let i = day.step(at: t) else { return .notComputed }
    return day.centreState(at: i)
  }

  /// The steps of a day that are ready; 0 where it is not the shown one.
  public func readySteps(of day: Day) -> Int { self.day?.key.day == day ? readySteps : 0 }

  /// The camera moves: until the next `show` nothing is computed and no tile is asked for (VIEW-8). What
  /// is there stays.
  public func cameraMoves() {
    guard day != nil, !isPaused else { return }
    isPaused = true
    stop()
    if givenReader == nil { elevation.stopWaiting(need) }
  }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  /// The days that are not shown can be computed again (decision I15).
  public func memoryWarning() {
    kept = kept.filter { $0 === day }
    updateStats()
  }

  public func shutDown() {
    stop()
    elevation.makeRoom(for: need, tiles: 0)
    day = nil
    kept = []
    changes.removeAll()
  }

  // MARK: The day

  private func begin(_ key: OverlayDay.Key) {
    stop()
    // Another area is another need: what failed for the last one is asked for again (NETW-8).
    if day?.key.area != key.area {
      endReading()
      reader = givenReader ?? elevation.reader(for: need)
    }
    // A day with unknown cells is computed again when it is shown (OVL-8).
    attempt += 1
    let next = kept.first { $0.key == key } ?? OverlayDay(key)
    // An area that was left before one of its steps was there takes no place of another day.
    kept.removeAll { $0 === next || $0.readySteps == 0 }
    kept.insert(next, at: 0)
    day = next
    dayTime = nil
    trim()
  }

  /// Below zoom 11 and with `Off` there is no overlay and no work for it.
  private func leave() {
    stop()
    endReading()
    elevation.makeRoom(for: need, tiles: 0)
    isPaused = false
    day = nil
    shown = nil
    notice = nil
    readySteps = 0
  }

  private func endReading() {
    guard reader != nil else { return }
    reader = nil
    if givenReader == nil { elevation.needChanged(need) }
  }

  /// Cancels every computation; the computed steps are kept.
  private func stop() {
    if let running { report(.abandoned, running.step) }
    for step in background.keys.sorted() { report(.abandoned, step) }
    running = nil
    background = [:]
    compute.drop(need)
  }

  /// The day that is shown and the 4 days used last stay whatever they take (BUDGET-4); of the others
  /// as many as there is room for (overview decision 24).
  private func trim() {
    var bytes = 0
    var count = 0
    kept = kept.filter { one in
      count += 1
      bytes += one.bytes
      return count <= Self.surelyKept || count <= Self.mostDays && bytes <= Self.mostBytes
    }
  }

  private nonisolated static let surelyKept = 5
  private nonisolated static let mostDays = 32
  private nonisolated static let mostBytes = 64 << 20

  // MARK: What is shown

  /// Draws the selected step if it is ready; else the overlay before it stays (OVL-6).
  private func showSelected() {
    guard let day, let i = day.step(at: selected) else {
      shown = nil
      notice = nil
      return
    }
    readySteps = day.readySteps
    if let step = day.computed[i] {
      notice = nil
      if shown?.version != step.version {
        shown = OverlayImage(cells: step.cells(on: day.grid), at: day.steps[i], version: step.version)
      }
    } else {
      notice = .computing
    }
    updateStats()
  }

  private func updateStats() {
    guard let day else {
      dayStats.keptDays = kept.count
      return
    }
    dayStats.steps = day.steps.count
    dayStats.resolution = day.key.resolution
    dayStats.area = day.key.area
    dayStats.reusedCells = day.allCells == 0 ? 0 : Double(day.reusedCells) / Double(day.allCells)
    dayStats.keptDays = kept.count
  }

  // MARK: The work

  /// At the next turn of the main thread: of causes that come together only the last one counts.
  private func advanceSoon() {
    guard !willAdvance else { return }
    willAdvance = true
    platform.tasks.main("overlay") { [weak self] in
      self?.willAdvance = false
      self?.advance()
    }
  }

  /// Starts what is next: the selected step, and once it is shown the others, nearer ones first (OVL-7).
  private func advance() {
    guard !isPaused, let day, let selected = day.step(at: selected) else { return }
    if let step = running?.step, step != selected { cancelRunning() }
    guard running == nil else { return }
    if isMissing(selected, of: day) {
      // It is computed on all threads and not on the background's.
      background.removeValue(forKey: selected).map {
        $0.job.cancel()
        report(.abandoned, selected)
      }
      computeSelected(selected, of: day)
    }
    // Unknown cells that are tried again are on the screen: the other steps need not wait for them.
    guard day.computed[selected] != nil else { return }
    while hasPlaceInBackground(), let next = nextStep(from: selected, of: day) { computeInBackground(next, of: day) }
    if background.isEmpty, let time = dayTime, !day.steps.indices.contains(where: { isMissing($0, of: day) }) {
      dayTime = nil
      stats.timings.wholeDay = time()
    }
  }

  /// The background has half of the threads (`ThreadTasks`). No job waits there for its turn: one behind a
  /// job that waits for a tile would wait as long.
  private func hasPlaceInBackground() -> Bool {
    let ids = Set(background.values.map(\.id))
    let places = max(1, compute.threads / 2) - ids.count
    return begun.with { begun in
      let leftOver = begun.background.subtracting(ids).count
      if places > 0, leftOver >= places { begun.isAwaited = true }
      return places > leftOver
    }
  }

  private func isMissing(_ i: Int, of day: OverlayDay) -> Bool {
    guard let step = day.computed[i] else { return true }
    return step.attempt < attempt && step.hasUnknown && connectivity.isOnline
  }

  private func nextStep(from selected: Int, of day: OverlayDay) -> Int? {
    let isNext = { [self] (i: Int) in
      day.steps.indices.contains(i) && background[i] == nil && running?.step != i && isMissing(i, of: day)
    }
    for distance in 1..<max(2, day.steps.count) {
      if isNext(selected + distance) { return selected + distance }
      if isNext(selected - distance) { return selected - distance }
    }
    return nil
  }

  private func cancelRunning() {
    guard let running else { return }
    running.job.cancel()
    report(.abandoned, running.step)
    self.running = nil
  }

  private func computeSelected(_ i: Int, of day: OverlayDay) {
    let isNight = day.nights[i]
    let mustWait = begun.with { begun in
      let mustWait = !isNight && begun.selected.count > Self.mostLeftOver
      if mustWait { begun.isAwaited = true }
      return mustWait
    }
    guard !mustWait, let work = work(on: i, of: day) else { return }
    let time = platform.clock.stopwatch()
    if dayTime == nil { dayTime = time }
    let attempt = attempt
    // More parts than threads: some have more terrain to look at than others.
    let count = isNight ? 1 : max(2 * compute.threads, work.partsForMemory)
    let parts = day.grid.parts(count).map { part in
      lastJob += 1
      return (id: lastJob, grid: part)
    }
    let returned = returned
    report(.started, i)
    let job = compute.runParts("overlay", for: need, .selected, parts) { [begun] part, flag in
      begun.with { _ = $0.selected.insert(part.id) }
      defer { returned(part.id) }
      return work.compute(part.grid, flag)
    } then: { [weak self] parts in
      guard let self else { return }
      running = nil
      finish(i, of: day, parts, work, attempt)
      stats.timings.overlay = time()
      advance()
    }
    running = Running(step: i, job: job)
  }

  /// What a job calls at its end, on its thread: a computation that waits for a thread goes on.
  private var returned: @Sendable (Int) -> Void {
    { [weak self, begun, tasks = platform.tasks] id in
      let isAwaited = begun.with { begun in
        begun.selected.remove(id)
        begun.background.remove(id)
        defer { begun.isAwaited = false }
        return begun.isAwaited
      }
      if isAwaited { tasks.main("overlay") { self?.advance() } }
    }
  }

  /// So many cancelled jobs may wait for their tiles beside a new computation: a thread waits with each,
  /// and there are not many more (`ThreadTasks`).
  private nonisolated static let mostLeftOver = 16

  private func computeInBackground(_ i: Int, of day: OverlayDay) {
    guard let work = work(on: i, of: day) else { return }
    if dayTime == nil { dayTime = platform.clock.stopwatch() }
    let (attempt, grid, returned) = (attempt, day.grid, returned)
    lastJob += 1
    let id = lastJob
    report(.started, i)
    let job = compute.run(
      "overlay day", for: need, .background, replacing: false,
      { [begun] flag in
        begun.with { _ = $0.background.insert(id) }
        defer { returned(id) }
        // In turn, so that a wide view does not hold the tiles of all its parts at once.
        var parts: [OverlayWork.Part?] = []
        for part in grid.parts(work.partsForMemory) where !flag.isCancelled { parts.append(work.compute(part, flag)) }
        return parts
      },
      then: { [weak self] parts in
        guard let self else { return }
        background[i] = nil
        finish(i, of: day, parts, work, attempt)
        advance()
      })
    background[i] = (id, job)
  }

  private func finish(
    _ i: Int, of day: OverlayDay, _ parts: [OverlayWork.Part?], _ work: OverlayWork, _ attempt: Int
  ) {
    let parts = parts.compactMap { $0 }
    lastVersion += 1
    day.store(
      ComputedStep(
        parts: parts.map(\.cells), version: lastVersion, sunShift: work.sunShift, attempt: attempt), at: i)
    if !day.nights[i] {
      day.allCells += day.grid.columns * day.grid.rows
      day.reusedCells += parts.reduce(0) { $0 + $1.reused }
    }
    report(.ended, i)
    showSelected()
    changes.tell()
  }

  /// What a computation of a step takes.
  private func work(on i: Int, of day: OverlayDay) -> OverlayWork? {
    guard let reader else { return nil }
    // Every step reads most of the tiles of the one before: they stay in memory while the day is shown.
    if !day.nights[i] { elevation.makeRoom(for: need, tiles: day.tiles) }
    let (grid, sun) = (day.grid, day.suns[i])
    if let own = day.computed[i] {
      // All but its unknown cells.
      return OverlayWork(grid: grid, sun: sun, reader: reader, known: own, isOwn: true, sunShift: own.sunShift)
    }
    let others = kept.filter { $0 !== day }.compactMap { $0.reusable(at: i, for: day) }
    let best = others.max { $0.cells < $1.cells }
    return OverlayWork(
      grid: grid, sun: sun, reader: reader, known: best?.step, isOwn: false, sunShift: best?.sunShift ?? 0)
  }

  private func report(_ phase: ComputationEvent.Phase, _ i: Int) {
    guard let hook = platform.hook, let day else { return }
    let (area, resolution) = (day.key.area, day.key.resolution)
    let step = OverlayStep(
      centre: area.centre, zoom: area.mapZoom, widthPt: area.widthPt, heightPt: area.heightPt, date: day.key.day.date,
      cellPt: resolution.cellPt, stepMinutes: resolution.stepMinutes, step: day.steps[i])
    hook.computation(ComputationEvent(kind: .overlay(step), phase: phase, at: platform.clock.now))
  }
}

/// The computation of one step, on a compute thread.
private struct OverlayWork: Sendable {
  struct Part: Sendable {
    let cells: PackedCells
    /// How many of them came from an earlier day.
    let reused: Int
  }

  let grid: OverlayGrid
  let sun: SunPosition
  let reader: any TerrainReader
  /// A step that has some of the cells already, and whether it is this step itself.
  let known: ComputedStep?
  let isOwn: Bool
  let sunShift: Double

  /// A tile takes 1 MiB while it is in use, also one that the store does not hold any more: a wide view is
  /// computed in parts of about so many tiles.
  private static let tilesAtOnce = 96

  /// In how many parts the grid is computed so that a part does not need too many tiles.
  var partsForMemory: Int { max(1, (overlayTiles(grid, sun: sun).count + Self.tilesAtOnce - 1) / Self.tilesAtOnce) }

  /// nil: cancelled.
  func compute(_ part: OverlayGrid, _ flag: CancelFlag) -> Part? {
    let known = known?.cells(on: part)
    guard let cells = computeOverlay(part, sun: sun, reader, reuse: known, cancel: flag) else { return nil }
    let unknown = SunState.unknown.rawValue
    let reused = isOwn ? 0 : known?.states.reduce(0) { $0 + ($1 == unknown ? 0 : 1) } ?? 0
    return Part(cells: PackedCells(cells), reused: reused)
  }
}

/// The `Day state` of the debug box (CFG-4).
public struct OverlayDayStats: Sendable, Hashable {
  public var steps = 0
  public var resolution: Resolution?
  public var area: OverlayArea?
  /// 0 to 1.
  public var reusedCells = 0.0
  public var keptDays = 0

  public init() {}
}
