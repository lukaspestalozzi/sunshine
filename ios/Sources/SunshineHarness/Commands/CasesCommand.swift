import Foundation

/// `sunshine-test cases`: the case runner (QA-4), on every device the same.
///
///   --only case=<name> | rule=<id>   one case, or those that prove a rule
///   --list                           the names of the cases, nothing runs
///   --list-missing                   the functions of SunshineCore that are still stubs
///   --root <folder>                  the repository, by default the current folder
///   --features <folder>              the generated scenarios, by default ios/build/features
///   --out <file>                     the report, by default ios/reports/<part>.json
///   --part <name>                    the part's name in the report, by default `cases`
///   --commit <id>                    the commit that is tested, by default what git says
///
/// `--seed <n>`, `--allow-missing` and `--fresh-process` belong to the scenarios and change nothing:
/// a case has no seed, is never left out and starts with empty caches.
///
/// Exit codes: 0 every case passed, 1 a case failed, 2 the runner could not run.
public enum CasesCommand {
  struct Options: Equatable {
    var only: (key: String, value: String)?
    var list = false
    var listMissing = false
    var root = "."
    var features: String?
    var out: String?
    var part = "cases"
    var commit: String?

    static func == (a: Options, b: Options) -> Bool {
      a.only?.key == b.only?.key && a.only?.value == b.only?.value && a.list == b.list && a.listMissing == b.listMissing
        && a.root == b.root && a.features == b.features && a.out == b.out && a.part == b.part && a.commit == b.commit
    }

    init(_ arguments: [String]) throws {
      var rest = arguments[...]
      while let name = rest.popFirst() {
        switch name {
        case "--list": list = true
        case "--list-missing": listMissing = true
        case "--allow-missing", "--fresh-process": break
        case "--only", "--root", "--features", "--out", "--part", "--commit", "--seed":
          guard let value = rest.popFirst() else { throw UsageFailure("\(name) needs a value") }
          try set(name, value)
        default: throw UsageFailure("cases takes no option \(name)")
        }
      }
    }

    private mutating func set(_ name: String, _ value: String) throws {
      switch name {
      case "--only":
        guard let match = value.wholeMatch(of: /(case|rule)=(.+)/) else {
          throw UsageFailure("--only \(value): cases takes case=<name> or rule=<id>")
        }
        only = (String(match.1), String(match.2))
      case "--root": root = value
      case "--features": features = value
      case "--out": out = value
      case "--part": part = value
      case "--commit": commit = value
      default: break
      }
    }
  }

  struct UsageFailure: Error, CustomStringConvertible {
    var description: String
    init(_ description: String) { self.description = description }
  }

  /// Runs with the options after the command's name and gives the exit code of the program.
  public static func run(_ options: [String]) async -> Int32 {
    do {
      return try run(Options(options))
    } catch {
      print("cases: \(error)")
      return 2
    }
  }

  private static func run(_ options: Options) throws -> Int32 {
    let start = ContinuousClock.now
    let root = URL(filePath: options.root, directoryHint: .isDirectory).standardizedFileURL
    let runner = try CaseRunner(root: root)
    if options.listMissing {
      for name in runner.stubs.map(\.rawValue).sorted() { print(name) }
      return 0
    }
    var names = try runner.names()
    if let (key, value) = options.only {
      names = names.filter { key == "case" ? $0 == value : (try? runner.read($0))?.rules.contains(value) ?? false }
    }
    if names.isEmpty { throw UsageFailure("no case matches") }
    if options.list {
      for name in names { print(name) }
      return 0
    }

    let features = options.features.map { URL(filePath: $0) } ?? root.appending(path: "ios/build/features")
    let scenarios = try CaseScenario.read(folder: features)
    let commit = try options.commit ?? head(of: root)
    var results: [CaseResult] = []
    for name in names {
      let result = runner.run(name)
      results.append(result)
      if !result.passed { print("FAILED \(name): \(result.failure ?? "")") }
    }
    let out = options.out.map { URL(filePath: $0) } ?? root.appending(path: "ios/reports/\(options.part).json")
    try FileManager.default.createDirectory(at: out.deletingLastPathComponent(), withIntermediateDirectories: true)
    try CaseReport(part: options.part, commit: commit, results: results, scenarios: scenarios).json()
      .write(to: out, options: .atomic)

    let passed = results.count(where: \.passed)
    let stubbed = results.count { $0.message?.hasPrefix("no calculation: ") ?? false }
    let seconds = ((ContinuousClock.now - start) / .milliseconds(10)).rounded() / 100
    print(
      "cases: \(passed) of \(results.count) passed, \(results.count - passed) failed"
        + (stubbed > 0 ? " (\(stubbed) for want of a calculation)" : "") + ", \(seconds) s; report: \(out.path)")
    return passed == results.count ? 0 : 1
  }

  /// The commit that is checked out. The simulator has no git: there `--commit` names it.
  private static func head(of root: URL) throws -> String {
    #if os(Linux) || os(macOS)
      let git = Process()
      git.executableURL = URL(filePath: "/usr/bin/env")
      git.arguments = ["git", "-C", root.path, "rev-parse", "HEAD"]
      let output = Pipe()
      git.standardOutput = output
      try git.run()
      let text = String(decoding: output.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
      git.waitUntilExit()
      let commit = text.trimmingCharacters(in: .whitespacesAndNewlines)
      if git.terminationStatus == 0, !commit.isEmpty { return commit }
    #endif
    throw UsageFailure("the tested commit is not known: name it with --commit")
  }
}
