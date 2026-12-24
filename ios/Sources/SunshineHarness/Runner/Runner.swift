import Foundation
import SunshineAgent
import SunshineCore

/// What a scenario gave (docs/test-report.md section 3).
public struct ScenarioResult: Sendable {
  public struct FailedStep: Sendable, Hashable {
    /// From 1.
    public var index: Int
    public var text: String
    public var message: String
  }
  public enum Outcome: Sendable, Hashable {
    case passed
    case failed(FailedStep)
    /// The device cannot run it; the reason. Written as `skipped`, never as passed (QA-3).
    case notRun(String)
  }
  public var scenario: Scenario
  public var outcome: Outcome
  public var durationMs: Double
  /// What the teardown before it found of the scenario before (D6.5), and what else is worth a line.
  public var notes: [String]
  /// The file of the screenshot of a failed step, if the device has a screen.
  public var screenshot: String?
  /// Where the time went: the begin (teardown, device, process) and then each step that ran, in ms.
  public var partsMs: [Double] = []
  /// What the device took of it, by command (`Device.spent`).
  public var spent = ""
}

/// Runs scenarios one after another on one device: each with a new world and a fresh app (D6.5,
/// D6.8). Trust-critical (QA-8).
@MainActor
public final class Runner {
  public struct Options: Sendable {
    /// A process per scenario (D6.5 point 5).
    public var freshProcess = false
    /// Real-time limits; a unit test shortens them.
    public var stepMs = StepLimits.step
    /// The first step of a scenario that `stepMs` holds for; those before it have the usual limit. For a
    /// unit test that brings one step to its limit on a machine of any speed.
    public var stepMsFrom = 1
    public var scenarioMs = StepLimits.scenario
    /// Where screenshots of failed steps go.
    public var artifacts: String?
    /// Where a picture of the end of each scenario goes that passed: the gallery (D7.5).
    public var pictures: String?
    public init() {}
  }

  let device: any Device
  let book: StepBook
  let modes: StepModes
  let options: Options
  private var previous: String?

  init(device: any Device, book: StepBook, modes: StepModes, options: Options = Options()) {
    self.device = device
    self.book = book
    self.modes = modes
    self.options = options
  }

  public func run(_ scenario: Scenario) async -> ScenarioResult {
    let clock = ContinuousClock.now
    var notes: [String] = []
    var screenshot: String?
    var partsMs: [Double] = []
    _ = device.spent()
    let outcome = await outcome(of: scenario, &notes, &screenshot, &partsMs)
    let durationMs = Self.ms(since: clock)
    previous = scenario.id
    return ScenarioResult(
      scenario: scenario, outcome: outcome, durationMs: durationMs, notes: notes, screenshot: screenshot,
      partsMs: partsMs, spent: device.spent())
  }

  private static func ms(since clock: ContinuousClock.Instant) -> Double {
    let d = clock.duration(to: .now).components
    return Double(d.seconds) * 1000 + Double(d.attoseconds) / 1e15
  }

  private func outcome(
    of scenario: Scenario, _ notes: inout [String], _ screenshot: inout String?, _ partsMs: inout [Double]
  ) async -> ScenarioResult.Outcome {
    func failed(_ i: Int, _ message: String) -> ScenarioResult.Outcome {
      .failed(.init(index: i + 1, text: scenario.steps[i].text, message: message))
    }

    var calls: [StepBook.Call] = []
    for (i, step) in scenario.steps.enumerated() {
      do { calls.append(try book.call(step)) } catch { return failed(i, "\(error)") }
    }
    if device.kind.isModel, let call = calls.first(where: { modes.needsSimulator($0.number) }) {
      return .notRun("needs the simulator for step \(call.number) (D6.6: \(modes.reason(call.number)))")
    }

    let world: World
    let before = ContinuousClock.now
    defer { if partsMs.isEmpty { partsMs = [Self.ms(since: before)] } }
    do {
      world = try World(device: device, scenario: scenario, window: scenario.window)
      try await device.system.prepare(window: scenario.window)
      try await prepareProcess(for: scenario, world, &notes)
    } catch let error as SideError where error.kind == .notOnThisDevice {
      return .notRun(error.description)
    } catch {
      screenshot = await saveScreenshot(of: scenario.id, in: options.artifacts)
      return failed(0, "the scenario could not begin: \(error)")
    }

    let begin = ContinuousClock.now
    partsMs.append(Self.ms(since: before))
    var watch = MapWatch(calls.map(\.number))
    let isLong = scenario.isJourney || calls.contains { Self.restarts.contains($0.number) }
    let limit = scenario.isTiming ? StepLimits.timingScenario : isLong ? StepLimits.longScenario : options.scenarioMs
    for (i, call) in calls.enumerated() {
      guard let body = call.body else { return failed(i, "step \(call.number) has no definition yet: \(call.pattern)") }
      guard begin.duration(to: .now) < .milliseconds(limit) else {
        await discardProcess()
        return failed(i, "the scenario took longer than \(limit / 1000) s")
      }
      world.beginStep(limitMs: i + 1 < options.stepMsFrom ? StepLimits.step : options.stepMs)
      let stepBegan = ContinuousClock.now
      defer { partsMs.append(Self.ms(since: stepBegan)) }
      do {
        try await watch.before(world)
        try await body(world, device, call.arguments)
        try await world.settle()
        try await watch.after(call.number, world)
        if let violation = world.violations.first { throw StepError(violation) }
      } catch let error as SideError where error.kind == .notOnThisDevice {
        return .notRun("\(error.description) (step \(call.number))")
      } catch {
        screenshot = await saveScreenshot(of: scenario.id, in: options.artifacts)
        // An app that did not come to rest would hold up the next scenario's teardown.
        if world.isAtLimit { await discardProcess() }
        return failed(i, Self.message(error, isAlive: error is LinkError ? await device.process.isAlive : nil))
      }
    }
    if let folder = options.pictures { _ = await saveScreenshot(of: scenario.name, in: folder) }
    return .passed
  }

  /// The steps that restart the device: 60 and 219.
  nonisolated static let restarts: Set<Int> = [60, 219]

  /// `isAlive`: whether the app's process is still there after a fault of its link.
  nonisolated static func message(_ error: any Error, isAlive: Bool?) -> String {
    switch error {
    case let error as LinkError where isAlive == false: "the app ended unexpectedly (\(error))"
    case let error as LinkError: "the driver lost the app\(isAlive == true ? ", which still runs" : ""): \(error)"
    case let error as SideError: error.description
    default: "\(error)"
    }
  }

  /// A clean process with the new scenario's world, and the last scenario torn down (D6.5). What the
  /// teardown finds goes into the notes, and the process is then started anew.
  private func prepareProcess(for scenario: Scenario, _ world: World, _ notes: inout [String]) async throws {
    if options.freshProcess { try await device.process.end(.discarded) }
    if await !device.process.isRunning { try await device.process.start() }
    let seed = ScenarioSeed(name: scenario.id, state: world.state)
    let report = try await device.side.newScenario(seed)
    guard !report.isClean else { return }
    notes.append("left behind by \(previous ?? "an earlier run"): \(report.leaks.joined(separator: "; "))")
    try await device.process.end(.discarded)
    try await device.process.start()
    let second = try await device.side.newScenario(seed)
    guard second.isClean else {
      throw StepError("a new process is not clean: \(second.leaks.joined(separator: "; "))")
    }
  }

  private func discardProcess() async {
    try? await device.process.end(.discarded)
  }

  private func saveScreenshot(of title: String, in folder: String?) async -> String? {
    guard let folder, let image = try? await device.screen.screenshot() else { return nil }
    let name = title.map { $0.isLetter || $0.isNumber ? $0 : "-" }
    let file = "\(folder)/\(String(name)).png"
    try? FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
    return (try? image.write(to: URL(fileURLWithPath: file))) == nil ? nil : file
  }
}

extension Scenario {
  /// The window of its device tag, such as `window-820x1180` (STEPS 2.7), else the default one.
  var window: WindowMetrics {
    for tag in tags {
      guard let m = tag.wholeMatch(of: /window-(\d+)x(\d+)/), let w = Double(m.1), let h = Double(m.2) else { continue }
      return WindowMetrics.device(width: w, height: h)
    }
    return .standard
  }
}

extension WindowMetrics {
  /// The full-screen window of the iPhone or iPad with that size (STEPS 7.6), with its insets. A size
  /// of no such device has none: the device then refuses it.
  static func device(width: Double, height: Double) -> WindowMetrics {
    devices.first { $0.width == width && $0.height == height } ?? WindowMetrics(width: width, height: height)
  }

  static let devices: [WindowMetrics] = [
    .standard, WindowMetrics(width: 402, height: 874, top: 62, bottom: 34),
    // In landscape an iPhone hides its status bar.
    WindowMetrics(width: 375, height: 667, top: 20, scale: 2), WindowMetrics(width: 667, height: 375, scale: 2),
    WindowMetrics(width: 440, height: 956, top: 62, bottom: 34),
    WindowMetrics(width: 820, height: 1180, top: 24, bottom: 20, scale: 2),
  ]
}

/// Which steps the model device can perform (D6.4): the rows of `ios/harness/steps/*.json`, one file
/// per package, each a map from a step's number to its row.
///
///     { "1": { "model": true, "row": "1 to 4 time: seam" } }
///
/// `row`: the row of the design's D6.6 that the step follows, or null where D6.6 has none; for
/// `"model": false` it is the reason that the report gives.
struct StepModes: Sendable {
  struct Row: Sendable, Decodable {
    var model: Bool
    var row: String?
  }
  private(set) var rows: [Int: Row] = [:]

  init(rows: [Int: Row] = [:]) { self.rows = rows }

  /// Reads the folder; throws when a file is no such table or two files have one step.
  init(folder: String) throws {
    for name in try FileManager.default.contentsOfDirectory(atPath: folder).filter({ $0.hasSuffix(".json") }).sorted() {
      guard let data = FileManager.default.contents(atPath: "\(folder)/\(name)") else { continue }
      for (key, row) in try JSONDecoder().decode([String: Row].self, from: data) {
        guard let number = Int(key) else { throw StepError("\(name): \(key) is no step's number") }
        guard rows.updateValue(row, forKey: number) == nil else {
          throw StepError("\(name): step \(number) has two rows")
        }
      }
    }
  }

  func needsSimulator(_ number: Int) -> Bool { rows[number]?.model == false }
  func reason(_ number: Int) -> String { rows[number]?.row ?? "no row" }

  /// Where the table and the definitions differ: every defined step has a row, and no other.
  func findings(for registry: Registry) -> [String] {
    let defined = registry.numbers.filter { $0 < 9000 }
    let rowed = Set(rows.keys)
    // Steps 199 to 201 are the case runner's: their rows come without definitions until its merge.
    let undefined = rowed.subtracting(defined).subtracting(199...201)
    return defined.subtracting(rowed).sorted().map { "step \($0) has a definition and no row in ios/harness/steps/" }
      + undefined.sorted().map { "step \($0) has a row in ios/harness/steps/ and no definition" }
  }
}
