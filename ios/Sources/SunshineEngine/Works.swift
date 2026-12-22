// The timed works of STEPS 6.16, run through the engine's own entry points (step 195).
// Package 27 adds the sun periods; until then they say `notBuilt`.
import SunshineCore
import SunshineData
import SunshinePlatform

public enum Work: String, Sendable, Codable, CaseIterable {
  case sunPosition
  case altitude
  case horizon
  case sunPeriods
  case overlay
  case freshDay
  case dayAfterPan
  case freshDayAfterPan
}

/// The timed view of step 194.
public struct TimedView: Sendable, Hashable {
  public var area: OverlayArea
  public var day: Day
  public var selected: Instant
  public var resolution: Resolution

  public init(area: OverlayArea, day: Day, selected: Instant, resolution: Resolution) {
    self.area = area
    self.day = day
    self.selected = selected
    self.resolution = resolution
  }
}

public enum WorkResult: Sendable, Hashable, Codable {
  /// Real milliseconds, and the tiles that were read from the storage rather than from memory.
  case done(milliseconds: Double, coldTiles: Int)
  /// Its engine is not there yet.
  case notBuilt
  case failed(String)
}

@MainActor public final class Works: Service {
  /// A run that has ended.
  public struct Run: Sendable, Hashable {
    public var result: WorkResult
    /// Every elevation tile that the run read or asked for, by its key, wherever it came from.
    public var tiles: [TileKey]
  }

  /// The need of the works' own tiles: no other computation holds or gives up any of them.
  private static let need = NeedID("works")

  /// The latest run; nil while one runs and before the first.
  public private(set) var last: Run?

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let point: PointEngine
  private let overlay: OverlayEngine
  private var reader: (any TerrainReader)?
  /// The engine whose overlay is timed.
  private var timed: OverlayEngine?

  public init(
    platform: Platform, compute: Compute, elevation: ElevationStore, point: PointEngine, overlay: OverlayEngine
  ) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.point = point
    self.overlay = overlay
  }

  /// Runs a work on a view. The tiles that it reads stay held for the next run; `forget` lets them go.
  public func run(_ work: Work, view: TimedView, _ done: @escaping @MainActor (WorkResult) -> Void) {
    last = nil
    let tiles = RecordingReader(tileReader())
    let before = tilesFetched
    let p = view.area.centre
    // Also a run that ends without a value has ended: offline it may be `unknown` (BUDGET-4).
    let end: @MainActor (Double) -> Void = { [weak self] ms in
      guard let self else { return }
      let run = Run(result: .done(milliseconds: ms, coldTiles: tilesFetched - before), tiles: tiles.read)
      last = run
      done(run.result)
    }
    switch work {
    case .sunPosition:
      let (selected, day) = (view.selected, view.day)
      // The day length is a part of the events.
      time(work, { _ in (sunPosition(at: selected, p), sunEvents(of: day, p)) }, then: { ms, _ in end(ms) })
    case .altitude:
      time(work, { _ in altitude(at: p, tiles) }, then: { ms, _ in end(ms) })
    case .horizon:
      let elapsed = platform.clock.stopwatch()
      _ = compute.traceHorizon(at: p, tiles, for: Self.need, .selected) { _ in end(elapsed()) }
    case .overlay: timeOverlay([view], tiles, wholeDay: false, then: end)
    case .freshDay: timeOverlay([view], tiles, wholeDay: true, then: end)
    case .dayAfterPan: timeOverlay([view, Self.panned(view)], tiles, wholeDay: true, then: end)
    case .freshDayAfterPan: timeOverlay([Self.panned(view)], tiles, wholeDay: true, then: end)
    case .sunPeriods:
      platform.tasks.main("work") { [weak self] in
        self?.last = Run(result: .notBuilt, tiles: [])
        done(.notBuilt)
      }
    }
  }

  /// The next run is a cold one: no elevation tile is held in memory, and none counts as failed.
  public func forget() {
    timed?.shutDown()
    timed = nil
    compute.drop(Self.need)
    elevation.needChanged(Self.need)
    elevation.memoryWarning()
    reader = nil
    last = nil
  }

  public func shutDown() {
    timed?.shutDown()
    timed = nil
    compute.drop(Self.need)
  }

  /// The time of the last one of several views that an overlay engine without a kept day shows one after
  /// another, from the camera's rest there to its overlay or to the last step of its day.
  private func timeOverlay(
    _ views: [TimedView], _ tiles: any TerrainReader, wholeDay: Bool, then: @escaping @MainActor (Double) -> Void
  ) {
    let engine = overlay.another(for: Self.need, reader: tiles)
    timed = engine
    var waiting = views[...]
    var elapsed: (@Sendable () -> Double)?
    let show = { @MainActor [platform] in
      guard let view = waiting.popFirst() else { return }
      elapsed = platform.clock.stopwatch()
      engine.show(area: view.area, day: view.day, resolution: view.resolution, selected: view.selected)
    }
    engine.observe { [weak self, weak engine] in
      guard let engine, let time = elapsed else { return }
      let isReady = wholeDay ? engine.readySteps == engine.dayStats.steps : engine.notice == nil && engine.shown != nil
      guard isReady else { return }
      elapsed = nil
      let ms = time()
      if waiting.isEmpty {
        engine.shutDown()
        self?.timed = nil
        then(ms)
      } else {
        show()
      }
    }
    show()
  }

  /// The view after the map has moved by half its width to the east (STEPS 6.16).
  private static func panned(_ view: TimedView) -> TimedView {
    var panned = view
    let middle = worldPt(view.area.centre, mapZoom: view.area.mapZoom)
    panned.area.centre = clampToMap(
      latLon(worldPtX: middle.x + view.area.widthPt / 2, y: middle.y, mapZoom: view.area.mapZoom))
    return panned
  }

  /// The time of the computation alone, without the way to the thread and back.
  private func time<T: Sendable>(
    _ work: Work, _ body: @escaping @Sendable (CancelFlag) -> T, then: @escaping @MainActor (Double, T) -> Void
  ) {
    let clock = platform.clock
    _ = compute.run(
      work.rawValue, for: Self.need, .selected,
      { flag in
        let elapsed = clock.stopwatch()
        let result = body(flag)
        return (elapsed(), result)
      }, then: { then($0.0, $0.1) })
  }

  private func tileReader() -> any TerrainReader {
    let current = reader ?? elevation.reader(for: Self.need)
    reader = current
    return current
  }

  /// How many tiles came from the network or the storage since the last `forget`.
  private var tilesFetched: Int {
    let counts = elevation.counts.byNeed[Self.need] ?? SourceCounts()
    return counts.network + counts.storage
  }
}

/// Writes down which tiles a computation reads.
private final class RecordingReader: TerrainReader {
  private let source: any TerrainReader
  private let keys = Guarded(Set<TileKey>())

  init(_ source: any TerrainReader) { self.source = source }

  var read: [TileKey] { keys.with { $0.sorted { ($0.z, $0.x, $0.y) < ($1.z, $1.x, $1.y) } } }

  func heights(_ key: TileKey) -> TileHeights {
    keys.with { _ = $0.insert(key) }
    return source.heights(key)
  }
  func want(_ wanted: [TileKey]) {
    keys.with { $0.formUnion(wanted) }
    source.want(wanted)
  }
}
