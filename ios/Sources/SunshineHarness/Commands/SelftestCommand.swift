import Foundation
import SunshineAgent

/// `sunshine-test selftest`: the harness's self-test against the stub (design D6.7). Every scenario
/// of `ios/harness/selftest/*.feature` must have the outcome that it states: to pass, or with
/// `@expect-fail: <part of the message>` to fail with that part in the message (QA-2).
///
/// `--complete` also asks that every step on iOS has a scenario that passes and one that fails. The
/// report is `ios/reports/selftest.json`, where a scenario with its expected outcome is `passed`.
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
    let weights = Weights(standard: 1, scenarios: [:])
    let chosen = try Selection.scenarios(of: features, options, weights: weights)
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
    let report = ReportWriter(
      path: "ios/reports/selftest.json", part: "selftest", commit: try ReportFile.currentCommit())

    // The pairs of `isolation.feature` need their order; a seed shuffles them on purpose.
    let ordered = options.seed.map { Selection.shuffled(chosen, seed: $0) } ?? chosen
    var asExpected = (passing: 0, failing: 0)
    var tally = Tally()
    for scenario in ordered {
      let result = Self.judged(await runner.run(scenario))
      try report.add(result, device: device.kind, seed: options.seed ?? 0)
      tally.add(result)
      if result.outcome == .passed {
        if scenario.expectedFailure == nil { asExpected.passing += 1 } else { asExpected.failing += 1 }
      }
    }
    print(
      "selftest: \(asExpected.passing) passed and \(asExpected.failing) failed as they must; "
        + "\(tally.failed) with another outcome, \(tally.notRun) not run")
    let gaps = options.complete ? Self.gaps(in: features.flatMap(\.scenarios), book) : []
    for gap in gaps { print("selftest: \(gap)") }
    return tally.failed == 0 && gaps.isEmpty ? 0 : 1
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

  /// The steps without a scenario that passes, or without one that fails at that step's kind.
  private static func gaps(in scenarios: [Scenario], _ book: StepBook) -> [String] {
    var passing: Set<Int> = []
    var failing: Set<Int> = []
    for scenario in scenarios {
      let numbers = scenario.steps.compactMap { try? book.call($0).number }
      if scenario.expectedFailure == nil { passing.formUnion(numbers) } else { failing.formUnion(numbers) }
    }
    var gaps: [String] = []
    for step in book.entries.map(\.step).sorted(by: { $0.number < $1.number }) where step.number < 9000 {
      if !passing.contains(step.number) { gaps.append("no scenario passes with step \(step.number): \(step.pattern)") }
      if !failing.contains(step.number) { gaps.append("no scenario fails with step \(step.number): \(step.pattern)") }
    }
    return gaps
  }
}
