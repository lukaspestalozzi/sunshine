import Foundation
import SunshineAgent

/// `sunshine-test selftest`: the harness's self-test against the stub (design D6.7). Every scenario
/// of `ios/harness/selftest/*.feature` must have the outcome that it states: to pass, or with
/// `@expect-fail: <part of the message>` to fail with that part in the message (QA-2).
///
/// `--complete` also asks that every step on iOS has a scenario that passes and one that fails at that
/// step. The report is `ios/reports/selftest.json`, where a scenario with its expected outcome is `passed`; with
/// `--shard i/n`, which CI's simulators take, it is the part `selftest-i`.
public enum SelftestCommand {
  /// Runs with the options after the command's name and gives the exit code of the program.
  public static func run(_ options: [String]) async -> Int32 {
    await guarded("selftest") { try await run(try RunOptions(options)) }
  }

  @MainActor
  private static func run(_ options: RunOptions) async throws -> Int32 {
    var options = options
    // The gate of wave 3 asks for every definition by `--complete`.
    options.allowMissing = options.allowMissing || !options.complete
    let book = try DriverFiles.book(options)
    let modes = try DriverFiles.modes()
    let features = try Gherkin.readAll(in: "\(DriverFiles.harness)/selftest")
    var chosen = try selected(features, options)
    if let shard = options.shard { chosen = Self.shard(chosen, shard.index, of: shard.of) { Self.cost($0, book) } }
    if options.list {
      for scenario in chosen { print(scenario.id) }
      return 0
    }
    guard !chosen.isEmpty else { throw StepError("no scenario matches") }

    let folder = NSTemporaryDirectory() + "sunshine-selftest-\(ProcessInfo.processInfo.processIdentifier)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let device: any Device =
      options.device == "model" ? ModelDevice.stub(folder: folder) : try SimulatorDevice.connect()
    var runnerOptions = Runner.Options()
    runnerOptions.freshProcess = options.freshProcess
    let runner = Runner(device: device, book: book, modes: modes, options: runnerOptions)
    let part = options.shard.map { "selftest-\($0.index)" } ?? "selftest"
    // What the screen showed at a failure that nobody expected; the others need no picture.
    runnerOptions.artifacts = device.kind.isModel ? nil : "ios/reports/\(part)"
    let watched = Runner(device: device, book: book, modes: modes, options: runnerOptions)
    let report = ReportWriter(path: "ios/reports/\(part).json", part: part, commit: try ReportFile.currentCommit())

    // The pairs of `isolation.feature` need their order; a seed shuffles them on purpose.
    let ordered = options.seed.map { Selection.shuffled(chosen, seed: $0) } ?? chosen
    var asExpected = (passing: 0, failing: 0)
    var tally = Tally()
    var deadline = Deadline(minutes: options.minutes)
    /// The place of the step at which a scenario has failed, by the scenario's id.
    var failedAt: [String: Int] = [:]
    for scenario in ordered where deadline.allowsAnother() {
      let outcome = await (scenario.expectedFailure == nil ? watched : runner).run(scenario)
      if case .failed(let step) = outcome.outcome { failedAt[scenario.id] = step.index }
      let result = Self.judged(outcome)
      try report.add(result, device: device.kind, seed: options.seed ?? 0)
      tally.add(result)
      if result.outcome == .passed {
        if scenario.expectedFailure == nil { asExpected.passing += 1 } else { asExpected.failing += 1 }
      }
    }
    print(
      "selftest: \(asExpected.passing) passed and \(asExpected.failing) failed as they must; "
        + "\(tally.failed) with another outcome, \(tally.notRun) not run")
    let gaps = options.complete ? Self.gaps(in: features.flatMap(\.scenarios), book, failedAt: failedAt) : []
    for gap in gaps { print("selftest: \(gap)") }
    if options.complete {
      for (number, reason) in Self.shownElsewhere {
        print("selftest: no scenario fails with step \(number): \(reason)")
      }
    }
    if deadline.missed > 0 { print("selftest: \(deadline.summary)") }
    return tally.failed == 0 && gaps.isEmpty && deadline.missed == 0 ? 0 : 1
  }

  /// The scenarios of the other options; the parts are the self-test's own.
  private static func selected(_ features: [Feature], _ options: RunOptions) throws -> [Scenario] {
    var options = options
    options.shard = nil
    return try Selection.scenarios(of: features, options, weights: Weights(standard: 1, scenarios: [:]))
  }

  /// The i-th of n parts: the dearest first, each to the part with the least so far, and in every part
  /// the scenarios in the order of the files. The pairs of `isolation.feature` prove something only one
  /// after the other, so that file is in one part.
  static func shard(_ all: [Scenario], _ index: Int, of count: Int, cost: (Scenario) -> Double) -> [Scenario] {
    let groups = Dictionary(grouping: all.indices) { all[$0].capability == "isolation" ? -1 : $0 }.values
    let weighed = groups.map { (members: $0, cost: $0.reduce(0) { $0 + cost(all[$1]) }) }
      .sorted { $0.cost != $1.cost ? $0.cost > $1.cost : $0.members[0] < $1.members[0] }
    var loads = [Double](repeating: 0, count: count)
    var mine: [Int] = []
    for group in weighed {
      let least = loads.indices.min { loads[$0] < loads[$1] }!
      loads[least] += group.cost
      if least == index - 1 { mine += group.members }
    }
    return mine.sorted().map { all[$0] }
  }

  /// About how many seconds a scenario takes on the simulator: its steps, a start of the process, a
  /// restart of the device.
  private static func cost(_ scenario: Scenario, _ book: StepBook) -> Double {
    let numbers = scenario.steps.compactMap { try? book.call($0).number }
    let starts = numbers.filter { [42, 49, 54, 58, 59, 61, 209].contains($0) }.count
    return Double(numbers.count + 10 * starts + 240 * numbers.filter(Runner.restarts.contains).count)
  }

  /// Turns a scenario's outcome into that of the self-test: passed when it is the expected one.
  static func judged(_ result: ScenarioResult) -> ScenarioResult {
    guard let expected = result.scenario.expectedFailure else { return result }
    var judged = result
    let steps = result.scenario.steps
    switch result.outcome {
    case .notRun: return result
    case .passed:
      judged.outcome = .failed(
        .init(index: steps.count, text: steps.last?.text ?? "", message: "it passed; it must fail with: \(expected)"))
    case .failed(let step):
      if step.message.contains(expected) {
        judged.outcome = .passed
      } else {
        judged.outcome = .failed(
          .init(index: step.index, text: step.text, message: "\(step.message)\n      it must fail with: \(expected)"))
      }
    }
    return judged
  }

  /// The checks that no scenario can make fail, with where it is shown that they can.
  static let shownElsewhere = [
    182: "nothing in the stub can show a notification; the unit tests of LocationStorageChecks show that it fails"
  ]

  /// The steps without a scenario that passes, or without one that fails for them. A check fails itself: it is
  /// the step where the scenario has failed (`failedAt`, counted from 1), or the last one of a scenario that
  /// this device cannot run. A step under Given or When is seen by the check after it that fails.
  static func gaps(in scenarios: [Scenario], _ book: StepBook, failedAt: [String: Int]) -> [String] {
    var passing: Set<Int> = []
    var failing: Set<Int> = []
    for scenario in scenarios {
      guard scenario.expectedFailure != nil else {
        passing.formUnion(scenario.steps.compactMap { try? book.call($0).number })
        continue
      }
      let place = (failedAt[scenario.id] ?? scenario.steps.count) - 1
      var isCheck = false
      for (i, step) in scenario.steps.enumerated().prefix(place + 1) {
        if step.keyword != "And" { isCheck = step.keyword == "Then" }
        if i == place || !isCheck, let number = try? book.call(step).number { failing.insert(number) }
      }
    }
    var gaps: [String] = []
    for step in book.entries.map(\.step).sorted(by: { $0.number < $1.number }) where step.number < 9000 {
      if !passing.contains(step.number) { gaps.append("no scenario passes with step \(step.number): \(step.pattern)") }
      if !failing.contains(step.number), shownElsewhere[step.number] == nil {
        gaps.append("no scenario fails with step \(step.number): \(step.pattern)")
      }
    }
    return gaps
  }
}
