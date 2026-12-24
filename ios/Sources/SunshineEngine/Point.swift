// What is computed for the crosshair: altitude, horizon and the day's sun periods (INFO-1, INFO-2,
// INFO-6 to INFO-8). Everything but the altitude belongs to the place where the camera rests: while
// the crosshair is elsewhere it is `loading`, never the place's before (PRIN-2).
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class PointEngine: Service {
  public var altitude: Loadable<Double> { point.altitude }
  public var horizon: Loadable<Horizon> { isAway ? .loading : horizonAtRest }
  public var periods: Loadable<SunPeriods> { isAway ? .loading : periodsAtRest }
  /// Another number whenever `stepState` may give something else for an instant.
  public private(set) var version = 0

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let overrides: Overrides
  private let point: PointAltitude
  private let stats: Stats
  private let changes = Observers<Void>()

  /// Where the camera rested last: what is computed is this place's.
  private var place: LatLon?
  /// Whether the crosshair is somewhere else than that.
  private var isAway = false
  private var day: Day?
  private var selected: Instant?

  /// `loading` also while no horizon is needed, on a day without daylight (SKY-4, decision 18).
  private var horizonAtRest = Loadable<Horizon>.loading
  private var periodsAtRest = Loadable<SunPeriods>.loading
  /// What is known of a horizon that is loading: its direction to the sun, or what an incomplete one
  /// gave. What it leaves open is not computed yet, and not unknown.
  private var part: Horizon?
  private var isComputing = false
  /// The network has returned since the running computation began.
  private var mayBeOutdated = false

  public init(
    platform: Platform, compute: Compute, elevation: ElevationStore, overrides: Overrides, altitude: PointAltitude,
    stats: Stats
  ) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.overrides = overrides
    point = altitude
    self.stats = stats
    altitude.observe { [weak self] in self?.changes.tell() }
  }

  /// The camera moves: the altitude follows, the horizon and the periods are loading.
  public func moved(to p: LatLon) {
    point.moved(to: p)
    let isAway = !isPlace(p)
    guard isAway != self.isAway else { return }
    self.isAway = isAway
    if isAway { giveUp() }
    changes.tell()
  }

  /// The camera is at rest: the horizon is computed when the location is a new one.
  public func rested(at p: LatLon) {
    point.rested(at: p)
    let isNew = !isPlace(p)
    guard isNew || isAway || isMissing else { return }
    isAway = false
    if isNew {
      giveUp()
      place = p
      part = nil
      horizonAtRest = .loading
    }
    computeWhatIsMissing()
  }

  /// The selected day and instant. Only the periods are computed again (INFO-2, INFO-8); the instant
  /// says which direction of a horizon is traced first (decision 17).
  public func select(day: Day, at selected: Instant? = nil) {
    self.selected = selected
    guard day != self.day else { return }
    self.day = day
    guard place != nil else { return }
    computeWhatIsMissing()
  }

  /// Computes the horizon again if it was incomplete or the ground height was unknown.
  public func networkReturned() {
    point.networkReturned()
    guard !isComputing else {
      mayBeOutdated = true
      return
    }
    switch horizonAtRest {
    case .loading: return
    case .known(let horizon):
      guard horizon.upper != nil else { return }
      part = horizon
    case .unknown: break
    }
    horizonAtRest = .loading
    computeWhatIsMissing()
  }

  /// The state at the place of the last rest at an instant (LIGHT-1, SKY-4): what the strip shows
  /// without an overlay, also while the camera moves (INFO-6).
  public func stepState(at t: Instant) -> StepState {
    guard let place else { return .notComputed }
    return stateAtRest(of: sunPosition(at: t, place))
  }

  /// The crosshair's own state with the sun at a position (INFO-7).
  public func state(of sun: SunPosition) -> StepState {
    isAway && !isNight(sun) ? .notComputed : stateAtRest(of: sun)
  }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() {
    giveUp()
    changes.removeAll()
  }

  // MARK: States

  /// Without a horizon only the night is shade.
  private func isNight(_ sun: SunPosition) -> Bool { sunState(sun: sun, horizon: nil) == .shade }

  private func stateAtRest(of sun: SunPosition) -> StepState {
    if isNight(sun) { return .night }
    let isLoading = horizonAtRest == .loading
    switch sunState(sun: sun, horizon: isLoading ? part : horizonAtRest.value) {
    case .sun: return .sun
    case .shade: return .shade
    case .unknown: return isLoading ? .notComputed : .unknown
    }
  }

  // MARK: The horizon

  /// Whether a location is the place of the last rest: a zoom moves the centre by rounding alone, and
  /// 1e-7° are 1 cm.
  private func isPlace(_ p: LatLon) -> Bool {
    guard let place else { return false }
    return abs(p.lat - place.lat) < 1e-7 && abs((p.lon - place.lon).remainder(dividingBy: 360)) < 1e-7
  }

  /// Whether a horizon is needed that nobody computes: its computation was given up when the crosshair
  /// moved, or it waits for a day with daylight.
  private var isMissing: Bool { horizonAtRest == .loading && !isComputing }

  /// The periods of the day, and the horizon if it is needed.
  private func computeWhatIsMissing() {
    if let place, isMissing, !isAway {
      if let stated = overrides.horizon(at: place) {
        // It reads no terrain (STEPS 4.3).
        horizonAtRest = .known(
          Horizon(lower: stated.lower, upper: stated.upper, groundHeight: point.altitude.value ?? 0))
      } else if !isDarkAllDay {
        trace(at: place)
      }
    }
    show()
  }

  /// The tests' sun, which stands where it is stated whatever the day (STEPS 4.3).
  private var statedSun: SunPosition? {
    overrides.sun.map { SunPosition(azimuth: $0.azimuth, geometricElevation: $0.geometricElevation) }
  }

  /// At night no terrain is read (SKY-4).
  private var isDarkAllDay: Bool {
    guard let place, let day, statedSun.map(isNight) ?? true else { return false }
    return sunPeriods(of: day, at: place, horizon: nil) != nil
  }

  /// Computes the periods of the day and says that there is something new. A day takes about 2 ms, so
  /// another date never shows `…`, nor the date's before (INFO-8).
  private func show() {
    if let place, let day {
      let elapsed = platform.clock.stopwatch()
      let found = sunPeriods(of: day, at: place, horizon: horizonAtRest.value)
      if horizonAtRest.value != nil { stats.timings.sunPeriods = elapsed() }
      periodsAtRest = found.map { .known($0) } ?? (horizonAtRest == .loading ? .loading : .unknown)
    }
    version += 1
    changes.tell()
  }

  /// The direction to the selected sun first, so that the badge need not wait for the rest (INFO-7,
  /// decision 17), then the whole horizon.
  private func trace(at place: LatLon) {
    isComputing = true
    mayBeOutdated = false
    elevation.needChanged(.horizon)
    let reader = TimedReader(elevation.reader(for: .horizon), platform.clock.stopwatch())
    report(.started)
    guard let selected else { return traceAll(at: place, reader) }
    let towards = statedSun ?? sunPosition(at: selected, place)
    guard stateAtRest(of: towards) == .notComputed else { return traceAll(at: place, reader) }
    let azimuth = towards.azimuth
    _ = compute.run(
      "horizon towards the sun", for: .horizon, .selected,
      { SunshineCore.traceHorizon(at: place, reader, towards: azimuth...azimuth, cancel: $0) },
      then: { [weak self] found in
        guard let self else { return }
        // Without a ground height there is none in any direction.
        guard let found else { return traced(nil, reader) }
        part = part.map { Compute.joined([$0, found]) } ?? found
        version += 1
        changes.tell()
        traceAll(at: place, reader)
      })
  }

  private func traceAll(at place: LatLon, _ reader: TimedReader) {
    _ = compute.traceHorizon(at: place, reader, for: .horizon, .selected) { [weak self] in self?.traced($0, reader) }
  }

  private func traced(_ horizon: Horizon?, _ reader: TimedReader) {
    isComputing = false
    report(.ended)
    let times = reader.milliseconds
    stats.timings.horizon = times.all
    stats.timings.horizonTiles = times.tiles
    let isIncomplete = horizon.map { $0.upper != nil } ?? true
    if isIncomplete, mayBeOutdated {
      // Some of its tiles failed before the network returned.
      part = horizon
    } else {
      part = nil
      horizonAtRest = horizon.map { .known($0) } ?? .unknown
    }
    computeWhatIsMissing()
  }

  /// Nobody waits for the running computation any more, nor for its tiles.
  private func giveUp() {
    guard isComputing else { return }
    isComputing = false
    compute.drop(.horizon)
    elevation.needChanged(.horizon)
    report(.abandoned)
  }

  private func report(_ phase: ComputationEvent.Phase) {
    platform.hook?.computation(ComputationEvent(kind: .horizon, phase: phase, at: platform.clock.now))
  }
}

/// Measures how much of a computation goes into its tiles (CFG-4): the time in which any of its
/// threads waits for one.
private final class TimedReader: TerrainReader {
  private struct Waiting {
    var threads = 0
    var since = 0.0
    var sum = 0.0
  }

  private let source: any TerrainReader
  private let elapsed: @Sendable () -> Double
  private let waiting = Guarded(Waiting())

  init(_ source: any TerrainReader, _ elapsed: @escaping @Sendable () -> Double) {
    self.source = source
    self.elapsed = elapsed
  }

  /// Since the reader was made, and the part of it that its tiles took.
  var milliseconds: (all: Double, tiles: Double) { (elapsed(), waiting.with { $0.sum }) }

  func heights(_ key: TileKey) -> TileHeights {
    waiting.with {
      if $0.threads == 0 { $0.since = elapsed() }
      $0.threads += 1
    }
    defer {
      waiting.with {
        $0.threads -= 1
        if $0.threads == 0 { $0.sum += elapsed() - $0.since }
      }
    }
    return source.heights(key)
  }

  func want(_ keys: [TileKey]) { source.want(keys) }
}
