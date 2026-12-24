import Foundation
import SunshineAgent

/// `sunshine-test scenarios`: the scenarios on a device (design D6.8).
///
///     sunshine-test scenarios [--device model|simulator] [--only rule=|scenario=|capability=]
///       [--failed-in <report>] [--shard i/n] [--seed n] [--fresh-process] [--allow-missing]
///       [--list] [--list-missing] [--scenarios <file> --part <name>]
///       [--features <folder> --pictures <folder>] [--minutes n]
///
/// It runs in the repository's root and reads `ios/build/features/` and `ios/build/vocabulary.json`,
/// which `run.mjs` writes. The report is `ios/reports/<part>.json`: `model` or `shard-<i>` for a
/// whole run, `targeted` for a choice, or the name of `--part`. Exit codes: 0 every scenario that the device can run passed;
/// 1 one failed; 2 nothing could run.
public enum ScenariosCommand {
  /// Runs with the options after the command's name and gives the exit code of the program.
  public static func run(_ options: [String]) async -> Int32 {
    await guarded("scenarios") { try await run(try RunOptions(options)) }
  }

  @MainActor
  private static func run(_ options: RunOptions) async throws -> Int32 {
    let book = try DriverFiles.book(options)
    if options.listMissing {
      for step in book.missing { print("\(step.number)\t\(step.pattern)") }
      print("\(book.missing.count) steps on iOS have no definition")
      return 0
    }
    let features = try Gherkin.readAll(in: options.features ?? DriverFiles.features)
    let chosen = try Selection.scenarios(of: features, options, weights: try DriverFiles.weights())
    if options.list {
      for scenario in chosen { print(scenario.id) }
      return 0
    }
    guard !chosen.isEmpty else { throw StepError("no scenario matches") }
    let seed = options.seed ?? UInt64.random(in: 1...999_999)
    let part = options.isWhole ? (options.device == "model" ? "model" : "") : "targeted"
    let shard = options.shard.map { "shard-\($0.index)" }
    let name =
      options.part
      ?? [part, options.isWhole ? shard ?? (part.isEmpty ? "shard-1" : "") : ""].filter { !$0.isEmpty }
      .joined(separator: "-")
    print("\(chosen.count) scenarios on the \(options.device), seed \(seed)")

    let folder = NSTemporaryDirectory() + "sunshine-model-\(ProcessInfo.processInfo.processIdentifier)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let device: any Device =
      options.device == "model"
      ? ModelDevice(factory: .sunshine(licences: try DriverFiles.data(DriverFiles.licences)), folder: folder)
      : try SimulatorDevice.connect()
    var runnerOptions = Runner.Options()
    runnerOptions.freshProcess = options.freshProcess
    runnerOptions.pictures = options.pictures
    if !device.kind.isModel { runnerOptions.artifacts = "ios/reports/\(name)" }
    let runner = Runner(device: device, book: book, modes: try DriverFiles.modes(), options: runnerOptions)
    let report = ReportWriter(path: "ios/reports/\(name).json", part: name, commit: try ReportFile.currentCommit())
    var tally = Tally()
    var deadline = Deadline(minutes: options.minutes)
    for scenario in Selection.shuffled(chosen, seed: seed) where deadline.allowsAnother() {
      let result = await runner.run(scenario)
      try report.add(result, device: device.kind, seed: seed)
      tally.add(result)
    }
    do { try await device.system.putBack() } catch {
      print("note  the device stays as the last scenario left it: \(error)")
    }
    print(tally.summary)
    if deadline.missed > 0 { print(deadline.summary) }
    print("report: \(report.path)")
    return tally.failed == 0 && deadline.missed == 0 ? 0 : 1
  }
}

/// Runs a command and turns what stops it into exit code 2.
func guarded(_ command: String, _ run: () async throws -> Int32) async -> Int32 {
  do {
    return try await run()
  } catch {
    FileHandle.standardError.write(Data("sunshine-test \(command): \(error)\n".utf8))
    return 2
  }
}

/// The files that the driver reads, from the repository's root.
enum DriverFiles {
  static let features = "ios/build/features"
  static let vocabulary = "ios/build/vocabulary.json"
  static let harness = "ios/harness"
  /// The delivered app's own file, which the model's app has no bundle for.
  static let licences = "ios/App/Resources/licences.json"

  static func data(_ path: String) throws -> Data {
    guard let data = FileManager.default.contents(atPath: path) else {
      throw StepError("no file \(path): node ios/scripts/run.mjs writes the inputs and starts this program")
    }
    return data
  }

  /// The definitions joined with the vocabulary; the program ends here when they do not fit.
  static func book(_ options: RunOptions) throws -> StepBook {
    let registry = Registry.all()
    let vocabulary = try Vocabulary(json: try data(vocabulary))
    let findings = try modes().findings(for: registry)
    guard findings.isEmpty else { throw StepBook.Mismatch(findings: findings) }
    return try StepBook(
      vocabulary: vocabulary, registry: registry, allowMissing: options.allowMissing || options.listMissing)
  }

  static func modes() throws -> StepModes { try StepModes(folder: "\(harness)/steps") }

  static func weights() throws -> Weights {
    try JSONDecoder().decode(Weights.self, from: try data("\(harness)/weights.json"))
  }
}

/// Counts results and prints each that did not pass.
struct Tally {
  private(set) var passed = 0
  private(set) var failed = 0
  private(set) var notRun = 0

  mutating func add(_ r: ScenarioResult) {
    for note in r.notes { print("note  \(r.scenario.id)\n      \(note)") }
    switch r.outcome {
    case .passed: passed += 1
    case .notRun(let reason):
      notRun += 1
      print("not run  \(r.scenario.id)\n      \(reason)")
    case .failed(let step):
      failed += 1
      print("FAILED  \(r.scenario.id)\n      step \(step.index), `\(step.text)`:\n      \(step.message)")
    }
    // Into a file or a pipe, too, at once: a job's log then says when each came, and a run that is stopped has said it.
    fflush(nil)
  }

  var summary: String { "\(passed) passed, \(failed) failed, \(notRun) not run" }
}
