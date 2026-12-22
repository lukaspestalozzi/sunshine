import Foundation
import SunshineCore

/// The result of one case, as the test report holds it.
struct CaseResult: Sendable {
  var name: String
  var durationMs: Double
  /// The values that failed.
  var values: [ValueFailure] = []
  /// Why the case failed without a comparison, or beside one.
  var message: String?

  var passed: Bool { values.isEmpty && message == nil }
}

/// The case runner (QA-4): it finds the cases, runs each one with the app's own code and compares.
/// A case is never skipped: what cannot be read or computed fails.
struct CaseRunner: Sendable {
  let calculations: Calculations
  let stubs: Set<Calculation>
  /// The folders that hold cases, each case a folder with its `case.toml`.
  let folders: [URL]
  let pinned: PinnedTiles

  /// `root` is the repository's folder. The rest is for the harness's own proof: `more`, other
  /// folders of cases, calculations in place of the app's, and which of them count as stubs.
  init(root: URL, more: [URL] = [], calculations: Calculations = Calculations(), stubs: Set<Calculation>? = nil) throws
  {
    self.calculations = calculations
    self.stubs = stubs ?? calculations.stubs()
    folders = [root.appending(path: "spec/cases"), root.appending(path: "spec/extra-cases")] + more
    pinned = try PinnedTiles(testdata: root.appending(path: "spec/testdata"))
  }

  /// The case's folder, or nil: there is none, or there are two of the name.
  private func folder(of name: String) -> URL? {
    let found = folders.map { $0.appending(path: name) }
      .filter { FileManager.default.fileExists(atPath: $0.appending(path: "case.toml").path) }
    return found.count == 1 ? found[0] : nil
  }

  /// The names of the iPhone app's cases: every folder of a case whose `platforms` does not leave
  /// iOS out. A case that cannot be read is one of them, and fails.
  func names() throws -> [String] {
    var names: [String] = []
    for folder in folders where FileManager.default.fileExists(atPath: folder.path) {
      for entry in try FileManager.default.contentsOfDirectory(
        at: folder, includingPropertiesForKeys: [.isDirectoryKey])
      {
        guard try entry.resourceValues(forKeys: [.isDirectoryKey]).isDirectory == true else { continue }
        let name = entry.lastPathComponent
        let file = try? read(name)
        if file?.platforms?.contains("ios") ?? true { names.append(name) }
      }
    }
    let twice = Dictionary(grouping: names) { $0 }.filter { $0.value.count > 1 }.keys.sorted()
    if !twice.isEmpty { throw CaseFailure.malformed("two folders hold a case \(twice.joined(separator: ", "))") }
    return names.sorted { $0.compare($1, options: .numeric) == .orderedAscending }
  }

  func read(_ name: String) throws -> CaseFile {
    guard !name.isEmpty, !name.contains("/"), !name.hasPrefix("."), let folder = folder(of: name) else {
      throw CaseFailure.malformed("there is no case `\(name)`")
    }
    return try CaseFile(name: name, text: try String(contentsOf: folder.appending(path: "case.toml"), encoding: .utf8))
  }

  /// Runs one case, with empty caches.
  func run(_ name: String) -> CaseResult { run(name) { try read(name) } }

  /// Runs a case that is read already.
  func run(_ file: CaseFile) -> CaseResult { run(file.name) { file } }

  private func run(_ name: String, _ read: () throws -> CaseFile) -> CaseResult {
    let start = ContinuousClock.now
    var run = CaseRun(calculations: calculations, stubs: stubs, pinned: pinned)
    var messages: [String] = []
    do {
      let file = try read()
      guard let kind = caseKinds().first(where: { $0.name == file.kind }) else {
        throw CaseFailure.malformed("the kind `\(file.kind)` is unknown")
      }
      try Self.check(kind, file, &run)
    } catch {
      messages.append("\(error)")
    }
    // A read outside the case's terrain fails it, whatever the values are (README 2.4).
    messages += run.terrains.compactMap(\.record.finding)
    return CaseResult(
      name: name, durationMs: (ContinuousClock.now - start) / .milliseconds(1), values: run.findings.failures,
      message: messages.isEmpty ? nil : messages.joined(separator: "; "))
  }

  private static func check<Kind: CaseKind>(_ kind: Kind.Type, _ file: CaseFile, _ run: inout CaseRun) throws {
    var input = FieldReader(file.input, "[input]")
    let inputs = try Kind.input(&input, file)
    try input.finish()
    var expected = FieldReader(file.expected, "[expected]")
    var tolerance = FieldReader(file.tolerance, "[tolerance]")
    let wanted = try Kind.expected(&expected, &tolerance, inputs)
    try expected.finish()
    try tolerance.finish()
    try Kind.check(inputs, wanted, &run)
  }
}
