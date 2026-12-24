import Foundation

/// One generated feature file: a capability with its scenarios (STEPS 2.7).
public struct Feature: Sendable {
  public var capability: String
  public var scenarios: [Scenario]
}

/// A scenario as the generator writes it: tags, name and steps, nothing else.
public struct Scenario: Sendable, Hashable {
  public var capability: String
  public var name: String
  /// Without their `@`, such as `ios`, `APPLE-1`, `window-375x667`.
  public var tags: [String]
  public var steps: [Step]
  /// The self-test's `@expect-fail: <part of the message>`: the scenario must fail with it (D6.7).
  public var expectedFailure: String?

  public struct Step: Sendable, Hashable {
    public var keyword: String
    /// The step's text, exactly as written.
    public var text: String
    /// The data table's rows, the header first.
    public var table: [[String]]
    public var line: Int
  }

  /// The rules whose requirement the scenario proves, such as `TERR-5`.
  public var rules: [String] { tags.filter { $0.wholeMatch(of: /[A-Z][A-Z0-9]*-\d+/) != nil } }
  public var isCase: Bool { tags.contains("case") }
  public var isTiming: Bool { tags.contains("timing") }
  /// A journey (STEPS 2.3): its result counts from the simulator (4.8).
  public var isJourney: Bool { tags.contains("journey") }
  /// The scenario in one word for file names and messages.
  public var id: String { "\(capability): \(name)" }
}

/// What is wrong in a file, with its place.
public struct FeatureError: Error, CustomStringConvertible, Hashable {
  public var description: String
  init(_ file: String, _ line: Int, _ what: String) { description = "\(file):\(line): \(what)" }
}

/// Reads exactly the format of STEPS section 2 as the generator writes it, and refuses the rest: a
/// construct that it does not know must not look like a scenario without steps.
public enum Gherkin {
  public static func read(_ text: String, file: String) throws -> Feature {
    var capability: String?
    var scenarios: [Scenario] = []
    var tags: (tags: [String], expectedFailure: String?, line: Int)?
    var isOpen = false

    for (index, raw) in text.split(separator: "\n", omittingEmptySubsequences: false).enumerated() {
      let number = index + 1
      let line = raw.trimmingCharacters(in: .whitespaces)
      let fail = { (what: String) in FeatureError(file, number, what) }
      if line.isEmpty || line.hasPrefix("#") { continue }
      if line.hasPrefix("@") {
        // An expected failure takes the rest of its line, on the tags' line or on one of its own.
        let expected = line.firstRange(of: "@expect-fail:")
        let words = line[..<(expected?.lowerBound ?? line.endIndex)].split(separator: " ")
        guard words.allSatisfy({ $0.hasPrefix("@") && $0.count > 1 }) else { throw fail("a tag line holds tags only") }
        guard words.isEmpty || tags == nil else { throw fail("two tag lines") }
        let part = expected.map { line[$0.upperBound...].trimmingCharacters(in: .whitespaces) }
        guard part != "" else { throw fail("@expect-fail: needs a part of the message") }
        guard part == nil || tags?.expectedFailure == nil else { throw fail("two expected failures") }
        tags = ((tags?.tags ?? []) + words.map { String($0.dropFirst()) }, part, number)
      } else if let name = line.after("Feature: ") {
        guard capability == nil else { throw fail("a second feature") }
        capability = name
      } else if line.after("Rule: ") != nil {
        isOpen = false
      } else if let name = line.after("Scenario: ") {
        guard let capability else { throw fail("a scenario before the feature") }
        guard !scenarios.contains(where: { $0.name == name }) else { throw fail("the scenario \(name) is there twice") }
        scenarios.append(
          Scenario(
            capability: capability, name: name, tags: tags?.tags ?? [], steps: [],
            expectedFailure: tags?.expectedFailure))
        tags = nil
        isOpen = true
      } else if let (keyword, step) = step(line) {
        guard isOpen, !scenarios.isEmpty else { throw fail("a step outside a scenario") }
        guard tags == nil else { throw fail("tags inside a scenario") }
        let isFirst = scenarios[scenarios.count - 1].steps.isEmpty
        guard !isFirst || keyword == "Given" || keyword == "When" else {
          throw fail("a scenario begins with Given or When")
        }
        scenarios[scenarios.count - 1].steps.append(.init(keyword: keyword, text: step, table: [], line: number))
      } else if line.hasPrefix("|") {
        guard isOpen, let scenario = scenarios.last, let step = scenario.steps.last else {
          throw fail("a table without a step")
        }
        guard let cells = cells(line) else { throw fail("a table row begins and ends with |") }
        guard step.table.isEmpty || step.table[0].count == cells.count else {
          throw fail("the row has \(cells.count) cells, its header \(step.table[0].count)")
        }
        scenarios[scenarios.count - 1].steps[scenario.steps.count - 1].table.append(cells)
      } else {
        throw fail("not in the format of STEPS section 2: \(line)")
      }
    }
    guard let capability else { throw FeatureError(file, 1, "no feature") }
    if let empty = scenarios.first(where: { $0.steps.isEmpty }) {
      throw FeatureError(file, 1, "the scenario \(empty.name) has no steps")
    }
    if let tags { throw FeatureError(file, tags.line, "tags without a scenario") }
    return Feature(capability: capability, scenarios: scenarios)
  }

  /// Every feature of a folder, sorted by file name.
  public static func readAll(in folder: String) throws -> [Feature] {
    let names = try FileManager.default.contentsOfDirectory(atPath: folder).filter { $0.hasSuffix(".feature") }.sorted()
    return try names.map { name in
      guard let data = FileManager.default.contents(atPath: "\(folder)/\(name)") else {
        throw FeatureError(name, 1, "cannot be read")
      }
      return try read(String(decoding: data, as: UTF8.self), file: name)
    }
  }

  private static func step(_ line: String) -> (String, String)? {
    for keyword in ["Given", "When", "Then", "And"] {
      if let text = line.after("\(keyword) ") { return (keyword, text) }
    }
    return nil
  }

  /// The cells of a row; a `|` inside a cell is written `\|`.
  private static func cells(_ line: String) -> [String]? {
    guard line.count >= 2, line.hasSuffix("|"), !line.hasSuffix("\\|") else { return nil }
    var cells: [String] = []
    var cell = ""
    var isEscaped = false
    for c in line.dropFirst() {
      if isEscaped {
        cell += c == "|" ? "|" : "\\\(c)"
        isEscaped = false
      } else if c == "\\" {
        isEscaped = true
      } else if c == "|" {
        cells.append(cell.trimmingCharacters(in: .whitespaces))
        cell = ""
      } else {
        cell.append(c)
      }
    }
    return cells
  }
}

extension String {
  /// What follows the prefix; nil without it.
  func after(_ prefix: String) -> String? { hasPrefix(prefix) ? String(dropFirst(prefix.count)) : nil }
}
