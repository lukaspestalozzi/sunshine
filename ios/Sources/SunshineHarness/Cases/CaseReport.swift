import Foundation

/// A scenario that names a case (STEPS 2.5), as the generator wrote it for iOS.
struct CaseScenario: Sendable, Equatable {
  static let steps = ["the case runs", "the result of the case is as expected"]

  var capability: String
  var name: String
  var caseName: String

  /// Reads the case scenarios of a generated feature file: those with the tag `@case`. They have
  /// exactly the three steps of STEPS 2.5; anything else is no case scenario and fails.
  static func read(feature text: String, file: String) throws -> [CaseScenario] {
    var out: [CaseScenario] = []
    var capability = ""
    var tags: [Substring] = []
    var name: String?
    var steps: [String] = []
    func finish() throws {
      guard let name else { return }
      guard steps.count == 3, let match = steps[0].wholeMatch(of: /the case `([^`]+)`/),
        Array(steps[1...]) == Self.steps
      else { throw CaseFailure.malformed("\(file): the case scenario `\(name)` has not the three steps of a case") }
      out.append(CaseScenario(capability: capability, name: name, caseName: String(match.1)))
    }
    for line in text.split(whereSeparator: \.isNewline).map({ $0.trimmingCharacters(in: .whitespaces) }) {
      if line.hasPrefix("Feature: ") {
        capability = String(line.dropFirst("Feature: ".count))
      } else if line.hasPrefix("@") {
        try finish()
        name = nil
        tags = line.split(separator: " ")
      } else if line.hasPrefix("Scenario: ") {
        if tags.contains("@case") { name = String(line.dropFirst("Scenario: ".count)) }
        tags = []
        steps = []
      } else if name != nil, let match = line.wholeMatch(of: /(?:Given|When|Then|And|But) (.+)/) {
        steps.append(String(match.1))
      }
    }
    try finish()
    return out
  }

  /// The case scenarios of a folder of feature files.
  static func read(folder: URL) throws -> [CaseScenario] {
    try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
      .filter { $0.pathExtension == "feature" }.sorted { $0.path < $1.path }
      .flatMap { try read(feature: String(contentsOf: $0, encoding: .utf8), file: $0.lastPathComponent) }
  }
}

/// The part of the test report that the case runner writes (`docs/test-report.md`): every case and,
/// with the same result, every scenario that names it.
struct CaseReport {
  var part: String
  var commit: String
  var results: [CaseResult]
  var scenarios: [CaseScenario]

  func json() throws -> Data {
    let byName = Dictionary(uniqueKeysWithValues: results.map { ($0.name, $0) })
    let object: [String: Any] = [
      "format": 1, "platform": "ios", "commit": commit, "parts": [part],
      "scenarios": scenarios.compactMap { scenario in byName[scenario.caseName].map { entry(scenario, $0) } },
      "cases": results.map(entry),
    ]
    return try JSONSerialization.data(
      withJSONObject: object, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])
  }

  private func duration(_ result: CaseResult) -> Any { (result.durationMs * 10).rounded() / 10 }

  private func entry(_ result: CaseResult) -> [String: Any] {
    var out: [String: Any] = [
      "name": result.name, "result": result.passed ? "passed" : "failed", "durationMs": duration(result),
    ]
    if !result.values.isEmpty {
      out["values"] = result.values.map {
        ["field": $0.field, "expected": $0.expected.json, "actual": $0.actual.json, "tolerance": $0.tolerance.json]
      }
    }
    if let message = result.message { out["message"] = message }
    return out
  }

  private func entry(_ scenario: CaseScenario, _ result: CaseResult) -> [String: Any] {
    var out: [String: Any] = [
      "capability": scenario.capability, "name": scenario.name, "result": result.passed ? "passed" : "failed",
      "durationMs": duration(result),
    ]
    if let failure = result.failure {
      out["failedStep"] = ["index": 3, "text": CaseScenario.steps[1], "message": failure]
    }
    return out
  }
}
