import Foundation

/// The test report of docs/test-report.md: one part per run, written after every scenario, so that
/// an end of the driver loses one scenario at most. Trust-critical (QA-8).
public final class ReportWriter {
  public let path: String
  private let file: ReportFile
  /// Every entry as JSON: a write after each scenario must not encode all of them again.
  private var entries: [String] = []
  private var notes: [String] = []
  private var times: [String] = []

  public init(path: String, part: String, commit: String) {
    self.path = path
    file = ReportFile(commit: commit, parts: [part])
  }

  /// Adds a result. Its device and seed go into the entry's message. A journey that the model cannot run
  /// is not in the report: it counts from the simulator's (STEPS 4.8), which holds it.
  public func add(_ result: ScenarioResult, device: DeviceKind, seed: UInt64) throws {
    if case .notRun = result.outcome, device.isModel, result.scenario.isJourney { return }
    var entry = ReportFile.Scenario(
      capability: result.scenario.capability, name: result.scenario.name, result: "passed",
      durationMs: (result.durationMs * 10).rounded() / 10)
    entry.message = "\(device), seed \(seed)"
    switch result.outcome {
    case .passed: break
    case .failed(let step):
      entry.result = "failed"
      entry.failedStep = .init(index: step.index, text: step.text, message: step.message)
      entry.artifacts = result.screenshot.map { [$0] }
    case .notRun(let reason):
      entry.result = "skipped"
      entry.message = "not run: \(reason)"
    }
    entries.append(String(decoding: try Self.encoder.encode(entry), as: UTF8.self))
    notes += result.notes.map { "\(result.scenario.id): \($0)" }
    let parts = result.partsMs.map { String(Int($0.rounded())) }.joined(separator: " ")
    times.append(
      "\(Int(result.durationMs.rounded()))\t\(entry.result)\t\(result.scenario.id)\t\(parts)\t\(result.spent)")
    try write()
  }

  private static let noScenarios = #""scenarios":[]}"#
  /// One entry per line.
  private static var encoder: JSONEncoder {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    return encoder
  }

  /// Writes the report, and beside it `<report>.notes.txt` with what the teardowns found (D6.5) and
  /// `<report>.times.txt`: per scenario its ms, result and id, the ms of its begin and of each step, and
  /// what the device spent.
  public func write() throws {
    let url = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    // The keys are sorted, so `scenarios` is the file's last one.
    let head = String(decoding: try Self.encoder.encode(file), as: UTF8.self)
    guard head.hasSuffix(Self.noScenarios) else { throw StepError("the report's head does not end in its scenarios") }
    let text = head.dropLast(2) + "\n" + entries.joined(separator: ",\n") + "\n]}\n"
    try Data(text.utf8).write(to: url, options: .atomic)
    let name = path.replacing(/\.json$/, with: "")
    try Data((times.joined(separator: "\n") + "\n").utf8).write(
      to: URL(fileURLWithPath: name + ".times.txt"), options: .atomic)
    let beside = URL(fileURLWithPath: name + ".notes.txt")
    if notes.isEmpty {
      try? FileManager.default.removeItem(at: beside)
    } else {
      try Data((notes.joined(separator: "\n") + "\n").utf8).write(to: beside, options: .atomic)
    }
  }
}

/// The file as `tools/checks/lib/report.mjs` reads it: no other field.
struct ReportFile: Codable {
  struct FailedStep: Codable {
    var index: Int
    var text: String
    var message: String
  }
  struct Scenario: Codable {
    var capability: String
    var name: String
    var result: String
    var durationMs: Double
    var failedStep: FailedStep?
    var message: String?
    var artifacts: [String]?
  }
  /// The case runner writes the cases.
  struct Case: Codable {}

  var format = 1
  var platform = "ios"
  var commit: String
  var parts: [String]
  var scenarios: [Scenario] = []
  var cases: [Case] = []

  /// The ids of a report's scenarios that failed.
  static func notPassed(in path: String) throws -> Set<String> {
    struct Read: Decodable {
      struct Entry: Decodable { var capability, name, result: String }
      var scenarios: [Entry]
    }
    guard let data = FileManager.default.contents(atPath: path) else { throw StepError("no report \(path)") }
    let read = try JSONDecoder().decode(Read.self, from: data)
    return Set(read.scenarios.filter { $0.result == "failed" }.map { "\($0.capability): \($0.name)" })
  }

  /// `git rev-parse HEAD` where the tests run. A program in the simulator has no other program to
  /// start: there the command line gives the commit (`cases --commit`).
  static func currentCommit() throws -> String {
    #if os(Linux) || os(macOS)
      let git = Process()
      git.executableURL = URL(fileURLWithPath: "/usr/bin/env")
      git.arguments = ["git", "rev-parse", "HEAD"]
      let out = Pipe()
      git.standardOutput = out
      try git.run()
      let data = out.fileHandleForReading.readDataToEndOfFile()
      git.waitUntilExit()
      let commit = String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
      guard git.terminationStatus == 0, commit.count >= 40 else { throw StepError("git rev-parse HEAD failed") }
      return commit
    #else
      throw StepError("no git here: name the commit with --commit")
    #endif
  }
}
