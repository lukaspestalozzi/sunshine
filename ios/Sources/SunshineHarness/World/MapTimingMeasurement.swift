import Foundation
import SunshineAgent
import SunshineCore

// The measurements of STEPS 6.16: the app is built and not started, so that nothing else computes, and
// runs one work after another. Package 13. Trust-critical (QA-8).

/// Step 194.
struct TimedViewReading: Sendable {
  var window: WindowMetrics
  var centre: LatLon
  var zoom: Double
  var at: Instant
  var resolution: String
}

/// Step 195.
struct Measurement: Sendable, Equatable {
  /// Real milliseconds of each repetition.
  var runs: [Double]
  /// The elevation tiles that the cold run read.
  var tiles: [TileKey]

  var median: Double {
    let sorted = runs.sorted()
    let middle = sorted.count / 2
    return sorted.count % 2 == 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
  }

  /// How many different tiles, of some zooms or of all.
  func count(of zooms: ClosedRange<Int>?) -> Int {
    Set(tiles.filter { zooms?.contains($0.z) ?? true }).count
  }
}

extension World {
  /// The raw values of `SunshineEngine.Work`, in the order of `StepValues.works`.
  static let workNames = [
    "sunPosition", "altitude", "horizon", "sunPeriods", "overlay", "freshDay", "dayAfterPan", "freshDayAfterPan",
  ]
  /// Runs whose time does not count, and those whose median is the measurement (spike S6).
  static let warmUps = 2
  static let repetitions = 5

  var timedView: TimedViewReading? {
    get { extras["timed-view"] as? TimedViewReading }
    set { extras["timed-view"] = newValue }
  }
  private var measurements: [String: Measurement] {
    get { extras["measurements"] as? [String: Measurement] ?? [:] }
    set { extras["measurements"] = newValue }
  }

  func measurement(_ label: String) throws -> Measurement {
    guard let measurement = measurements[label] else { throw StepError("nothing is measured as `\(label)`") }
    return measurement
  }

  /// Step 195: a cold run, whose tiles come from the scenario's servers, then warm runs.
  func measure(_ written: String, as label: String) async throws {
    guard let i = StepValues.works.firstIndex(of: written) else { throw StepError("no work: \(written)") }
    guard let view = timedView else { throw StepError("no timed view is stated") }
    if !isRunning { try await buildApp() }
    // A whole day takes longer than a step usually may.
    stepLimitMs = max(stepLimitMs, StepLimits.wholeDay)
    let tiles = try await run(Self.workNames[i], on: view, isCold: true).tiles
    var runs: [Double] = []
    for n in 0..<(Self.warmUps + Self.repetitions) {
      let ms = try await run(Self.workNames[i], on: view, isCold: false).ms
      if n >= Self.warmUps { runs.append(ms) }
    }
    let measurement = Measurement(runs: runs, tiles: tiles)
    measurements[label] = measurement
    let written = runs.map { String(format: "%.3f", $0) }.joined(separator: " ")
    print(
      "measured  \(scenario.name): `\(label)` \(String(format: "%.3f", measurement.median)) ms (\(written)), "
        + "\(measurement.count(of: nil)) elevation tiles")
  }

  private func run(_ work: String, on view: TimedViewReading, isCold: Bool) async throws -> (
    ms: Double, tiles: [TileKey]
  ) {
    _ = try await device.side.run(
      WorkRequest(
        work: work, window: view.window, centre: view.centre, zoom: view.zoom, at: view.at,
        resolution: view.resolution, repetitions: isCold ? 0 : 1))
    // The tiles that it asks for are answered here.
    try await settle()
    guard case .texts(let result) = try await device.side.read(.other(name: "work", values: [])) else {
      throw StepError("the app does not say how the work went")
    }
    switch result.first {
    case "done":
      guard result.count > 1, let ms = Double(result[1]) else { throw StepError("the work has no duration: \(result)") }
      return (ms, result.dropFirst(2).compactMap { TileKey($0) })
    case "not built": throw StepError("the app's engine does not have the work `\(work)` yet")
    case "failed": throw StepError("the work `\(work)` failed: \(result.dropFirst().joined(separator: " "))")
    default: throw StepError("the work `\(work)` has not ended")
    }
  }

  /// The app's process with everything built and nothing started.
  private func buildApp() async throws {
    if await !device.process.isRunning { try await device.process.start() }
    state.now = now
    try await device.side.resume(state)
    appZone = state.zone
    life = .inFront
    try await device.side.launch(LaunchRequest(start: .built, window: window))
    for command in stubCommands { try await device.side.stub(command) }
    stubCommands = []
  }
}
