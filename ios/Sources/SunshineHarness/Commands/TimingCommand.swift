import Foundation
import SunshineAgent

/// `sunshine-test timing`: the timing scenarios (BUDGET-2, design D10), one after another in their
/// order, so that nothing but the work under measurement runs. It takes the options of `scenarios`.
///
/// The report is `ios/reports/timing.json`, or `targeted.json` for a choice. The model device measures
/// on this machine, as a reading; the verdict of BUDGET-2 is the simulator's in CI.
public enum TimingCommand {
  /// Runs with the options after the command's name and gives the exit code of the program.
  public static func run(_ options: [String]) async -> Int32 {
    await guarded("timing") { try await run(try RunOptions(options)) }
  }

  @MainActor
  private static func run(_ options: RunOptions) async throws -> Int32 {
    let book = try DriverFiles.book(options)
    let features = try Gherkin.readAll(in: options.features ?? DriverFiles.features)
    let chosen = try Selection.scenarios(of: features, options, weights: try DriverFiles.weights(), timing: true)
    if options.list {
      for scenario in chosen { print(scenario.id) }
      return 0
    }
    guard !chosen.isEmpty else { throw StepError("no timing scenario matches") }
    let shard = options.shard.map { "timing-\($0.index)" }
    let name = options.part ?? (options.isWhole ? shard ?? "timing" : "targeted")
    print("\(chosen.count) timing scenarios on the \(options.device)")

    let folder = NSTemporaryDirectory() + "sunshine-timing-\(ProcessInfo.processInfo.processIdentifier)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let device: any Device =
      options.device == "model"
      ? ModelDevice(factory: .sunshine(licences: try DriverFiles.data(DriverFiles.licences)), folder: folder)
      : try SimulatorDevice.connect()
    var runnerOptions = Runner.Options()
    runnerOptions.freshProcess = options.freshProcess
    if !device.kind.isModel { runnerOptions.artifacts = "ios/reports/\(name)" }
    let runner = Runner(device: device, book: book, modes: try DriverFiles.modes(), options: runnerOptions)
    let report = ReportWriter(path: "ios/reports/\(name).json", part: name, commit: try ReportFile.currentCommit())
    var tally = Tally()
    var deadline = Deadline(minutes: options.minutes)
    for scenario in options.seed.map({ Selection.shuffled(chosen, seed: $0) }) ?? chosen where deadline.allowsAnother()
    {
      let result = await runner.run(scenario)
      try report.add(result, device: device.kind, seed: options.seed ?? 0)
      tally.add(result)
    }
    print(tally.summary)
    if deadline.missed > 0 { print(deadline.summary) }
    print("report: \(report.path)")
    return tally.failed == 0 && deadline.missed == 0 ? 0 : 1
  }
}
