// The computations on the compute threads (design D4.3): selected work before background work
// (OVL-7, overview A20), and nothing for a need that is gone.
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class Compute: Service {
  /// The jobs of a need in a lane: of these, a newer job replaces the older ones.
  private struct Place: Hashable {
    var need: NeedID
    var lane: Lane
  }

  /// How many jobs can run at once: into so many parts a computation is worth dividing.
  public var threads: Int { max(1, tasks.computeThreads) }

  private let tasks: any Tasks
  private var jobs: [Place: [Int: Cancel]] = [:]
  private var lastJob = 0
  private var hasEnded = false

  public init(platform: Platform) {
    tasks = platform.tasks
  }

  /// Runs `work` for a need. A newer job of the same need and lane cancels the one before when
  /// `replacing` is set; `then` is called only for a job that nobody cancelled.
  public func run<T: Sendable>(
    _ label: String, for need: NeedID, _ lane: Lane, replacing: Bool = true,
    _ work: @escaping @Sendable (CancelFlag) -> T, then: @escaping @MainActor (T) -> Void
  ) -> Cancel {
    guard !hasEnded else { return .ended() }
    let place = Place(need: need, lane: lane)
    if replacing { cancel(place) }
    lastJob += 1
    let job = lastJob
    let running = tasks.compute(
      label, lane, work,
      then: { [weak self] result in
        // One that was cancelled between its end and this turn is not there any more.
        guard let self, jobs[place]?.removeValue(forKey: job) != nil else { return }
        then(result)
      })
    jobs[place, default: [:]][job] = running
    return running
  }

  /// Runs the parts of one computation beside each other and gives their results in the parts' order,
  /// once all are there. A newer computation of the same need and lane cancels them all.
  public func runParts<Part: Sendable, T: Sendable>(
    _ label: String, for need: NeedID, _ lane: Lane, _ parts: [Part],
    _ work: @escaping @Sendable (Part, CancelFlag) -> T, then: @escaping @MainActor ([T]) -> Void
  ) -> Cancel {
    let results = Results<T>(count: parts.count)
    let running = parts.enumerated().map { i, part in
      run(
        label, for: need, lane, replacing: i == 0, { work(part, $0) },
        then: { if let all = results.add($0, at: i) { then(all) } })
    }
    return Cancel { for one in running { one.cancel() } }
  }

  /// Cancels every job of a need: nobody waits for it any more.
  public func drop(_ need: NeedID) {
    for lane in Lane.allCases { cancel(Place(need: need, lane: lane)) }
  }

  public func shutDown() {
    hasEnded = true
    for place in Array(jobs.keys) { cancel(place) }
  }

  private func cancel(_ place: Place) {
    for job in (jobs.removeValue(forKey: place) ?? [:]).values { job.cancel() }
  }
}

extension Compute {
  /// The horizon of a position in every direction (TERR-4), its azimuths divided among the compute
  /// threads. nil: the ground height is unknown.
  public func traceHorizon(
    at p: LatLon, _ reader: any TerrainReader, for need: NeedID, _ lane: Lane,
    then: @escaping @MainActor (Horizon?) -> Void
  ) -> Cancel {
    let step = 360 / Double(Horizon.azimuths)
    let count = threads
    let ranges = (0..<count).map { i -> ClosedRange<Double>? in
      guard count > 1 else { return nil }
      let (first, end) = (i * Horizon.azimuths / count, (i + 1) * Horizon.azimuths / count)
      return Double(first) * step...Double(end - 1) * step
    }
    return runParts(
      "horizon", for: need, lane, ranges,
      { SunshineCore.traceHorizon(at: p, reader, towards: $0, cancel: $1) },
      then: { parts in then(Self.joined(parts)) })
  }

  /// One horizon of those of several ranges: outside its range each has the bounds −90° and 90°.
  static func joined(_ parts: [Horizon?]) -> Horizon? {
    let known = parts.compactMap { $0 }
    guard known.count == parts.count, var whole = known.first else { return nil }
    guard known.count > 1 else { return whole }
    var upper = whole.upper ?? whole.lower
    for part in known.dropFirst() {
      let above = part.upper ?? part.lower
      for i in upper.indices {
        whole.lower[i] = max(whole.lower[i], part.lower[i])
        upper[i] = min(upper[i], above[i])
      }
    }
    whole.upper = upper == whole.lower ? nil : upper
    return whole
  }
}

/// The results of parts, until all are there.
@MainActor private final class Results<T> {
  private var results: [T?]
  private var missing: Int

  init(count: Int) {
    results = Array(repeating: nil, count: count)
    missing = count
  }

  func add(_ result: T, at i: Int) -> [T]? {
    results[i] = result
    missing -= 1
    return missing == 0 ? results.compactMap { $0 } : nil
  }
}
