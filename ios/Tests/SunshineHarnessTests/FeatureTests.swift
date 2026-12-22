import Foundation
import SunshineCore
import Testing

@testable import SunshineHarness

@Suite("Gherkin")
struct GherkinTests {
  static let text = """
    # Generated. Do not edit.
    Feature: storage

    @ios @KEEP-1 @window-375x667
    Scenario: A tile is kept
    Given the stored settings are:
    | setting | value  |
    | A \\| B  | on     |
    When 1 s passes
    Then `#x` is shown

    @ios @expect
    Scenario: Another
    Given 1 s passes
    """

  @Test("reads tags, names, steps and tables")
  func reads() throws {
    let feature = try Gherkin.read(Self.text, file: "storage.feature")
    #expect(feature.capability == "storage")
    #expect(feature.scenarios.map(\.name) == ["A tile is kept", "Another"])
    let first = feature.scenarios[0]
    #expect(first.tags == ["ios", "KEEP-1", "window-375x667"])
    #expect(first.rules == ["KEEP-1"])
    #expect(first.steps.map(\.keyword) == ["Given", "When", "Then"])
    #expect(first.steps[0].table == [["setting", "value"], ["A | B", "on"]])
    #expect(first.window.width == 375)
  }

  @Test(
    "refuses what is not the format",
    arguments: [
      "Feature: a\nScenario: b\nGiven x\nBackground:",
      "Feature: a\nScenario: b\nThen x",
      "Feature: a\nScenario: b",
      "Feature: a\nScenario: b\nGiven x:\n| a |\n| b | c |",
      "Feature: a\nScenario: b\nGiven x\nScenario: b\nGiven x",
      "Feature: a\nScenario: b\nGiven x\n@ios",
      "Scenario: b\nGiven x",
      "Feature: a\nScenario Outline: b\nGiven x",
    ])
  func refuses(_ text: String) {
    #expect(throws: FeatureError.self) { try Gherkin.read(text, file: "a.feature") }
  }

  @Test("an expected failure takes the rest of its line", arguments: ["\n", " "])
  func expectedFailure(_ between: String) throws {
    let feature = try Gherkin.read(
      "Feature: a\n@ios\(between)@expect-fail: found `x y`\nScenario: b\nGiven x", file: "a.feature")
    #expect(feature.scenarios[0].expectedFailure == "found `x y`")
    #expect(feature.scenarios[0].tags == ["ios"])
  }
}

@Suite("Patterns and values of steps")
struct PatternTests {
  func arguments(_ pattern: String, _ text: String, table: [[String]] = []) throws -> Arguments {
    let readings = try Pattern(pattern).readings(of: text)
    try #require(readings.count == 1)
    return Arguments(reading: readings[0], table: table)
  }

  @Test("alternative words, optional parts and parameters")
  func parts() throws {
    let shown = "{target} is( not) shown"
    #expect(try arguments(shown, "`#a` is shown").hasPart(0) == false)
    #expect(try arguments(shown, "`#a` is not shown").hasPart(0) == true)
    let answered = "{requests} is/are answered with HTTP {n}( and the header {text})"
    let args = try arguments(
      answered, "every map tile of zoom 10 to 14 is answered with HTTP 503 and the header `Retry-After: 30`")
    #expect(args.word(0) == "is")
    #expect(try args.whole(1) == 503)
    #expect(try args.text(2) == "Retry-After: 30")
    #expect(try args.requests(0) == RequestFilter(what: .tiles(.map, zooms: 10...14)))
    #expect(try arguments(answered, "every search are answered with HTTP 429").has(2) == false)
    #expect(try Pattern(shown).readings(of: "`#a` is shown now").isEmpty)
  }

  @Test("positions, times and points")
  func values() throws {
    let args = try arguments(
      "{position} {zoom} {datetime} {point}",
      "33.9° S, 151.2° W 12.4 2025-03-09 02:30 UTC+5:30 (8, −8) pt from the crosshair")
    #expect(try args.position(0) == LatLon(lat: -33.9, lon: -151.2))
    #expect(try args.number(1) == 12.4)
    #expect(try args.datetime(2).1.offset == 19_800)
    #expect(try args.point(3) == .crosshair(dx: 8, dy: -8))
    #expect(try arguments("{point}", "20 pt left of the time tape's needle").point(0) == .needle(dx: -20))
    #expect(try arguments("{point}", "100 pt above the crosshair").point(0) == .crosshair(dx: 0, dy: -100))
    #expect(try arguments("{point}", "the centre of `Got it`").point(0) == .centre(of: .text("Got it")))
    #expect(
      try arguments("{instant}", "0.1 s after the first request for the search `eig`").instant(0)
        == .after(100, RequestReference(isFirst: true, what: .one(.search("eig")))))
    #expect(try arguments("{instant}", "3 s").instant(0) == .elapsed(3000))
  }

  @Test("lists, counts, tolerances, colours and kinds of requests")
  func more() throws {
    #expect(try arguments("{text-list}", "`a`, `b` and `c, d`").texts(0) == ["a", "b", "c, d"])
    #expect(try arguments("{count} x", "at most 4 x").count(0) == .atMost(4))
    #expect(try arguments("{count} x", "no x").count(0) == .exactly(0))
    #expect(
      try arguments("{tolerance}", "(±2 per channel)").tolerance(0) == StepTolerance(value: 2, unit: "per channel"))
    #expect(try arguments("{tolerance}", "(±0.0001°)").tolerance(0) == StepTolerance(value: 0.0001, unit: "°"))
    #expect(try arguments("{colour}", "#89A2C0").colour(0) == [0x89, 0xa2, 0xc0])
    #expect(
      try arguments("{request-kind}", "different elevation tiles of zoom 13 and 14").requestKind(0)
        == RequestKind(filter: .tiles(.elevation, zooms: 13...14), countsKeys: true))
    #expect(
      try arguments("{request-kind}", "requests for the map tile `1/0/1`").requestKind(0)
        == RequestKind(filter: .one(.tile(.map, TileKey(z: 1, x: 0, y: 1))), countsKeys: false))
    #expect(
      try arguments("{requests}", "the next 3 requests to `photon.komoot.io`").requests(0)
        == RequestFilter(what: .server(.search), next: 3))
  }

  @Test("a reader for every type of the vocabulary")
  func types() throws {
    let vocabulary = try Repository.vocabulary()
    let used = Set(vocabulary.steps.filter(\.isOnIOS).flatMap(\.parameters))
    #expect(used.subtracting(StepTypes.names) == [])
  }

  @Test("every step of every generated scenario has one reading")
  func scenarios() throws {
    let vocabulary = try Repository.vocabulary()
    let book = try StepBook(vocabulary: vocabulary, registry: Registry.all(), allowMissing: true)
    let features = try Repository.features()
    #expect(features.count > 15)
    var unread: [String] = []
    for step in Set(
      features.flatMap(\.scenarios).flatMap(\.steps).map {
        Scenario.Step(keyword: "", text: $0.text, table: $0.table, line: 0)
      })
    {
      do { _ = try book.call(step) } catch { unread.append("\(step.text): \(error)") }
    }
    #expect(unread == [])
  }
}

@Suite("The registry")
struct RegistryTests {
  let vocabulary = Vocabulary(steps: [
    .init(number: 1, pattern: "it is {n}", parameters: ["n"], isOnIOS: true, clock: "0", hasTable: false),
    .init(number: 2, pattern: "it was", parameters: [], isOnIOS: true, clock: "0", hasTable: false),
    .init(number: 3, pattern: "on the web", parameters: [], isOnIOS: false, clock: "0", hasTable: false),
  ])

  func findings(allowMissing: Bool = false, _ define: (inout Registry) -> Void) -> [String] {
    var registry = Registry()
    define(&registry)
    do {
      _ = try StepBook(vocabulary: vocabulary, registry: registry, allowMissing: allowMissing)
      return []
    } catch {
      return (error as? StepBook.Mismatch)?.findings ?? ["\(error)"]
    }
  }

  @Test("a missing, a double, a differently typed and an unknown definition stop the program")
  func mismatches() {
    #expect(
      findings {
        $0.define(1, "n") { _, _, _ in }
        $0.define(2) { _, _, _ in }
      } == [])
    #expect(findings { $0.define(1, "n") { _, _, _ in } } == ["step 2 has no definition: it was"])
    #expect(findings(allowMissing: true) { $0.define(1, "n") { _, _, _ in } } == [])
    #expect(findings(allowMissing: true) { $0.define(1, "text") { _, _, _ in } }.count == 1)
    #expect(
      findings(allowMissing: true) { $0.define(3) { _, _, _ in } } == ["step 3 is no step on iOS (STEPS section 6)"])
    #expect(
      findings(allowMissing: true) {
        $0.define(2) { _, _, _ in }
        $0.define(2) { _, _, _ in }
      } == ["step 2 has 2 definitions"])
  }

  @Test("every definition has its row in ios/harness/steps, and every row its definition")
  func modes() throws {
    let modes = try StepModes(folder: "\(Repository.root)/ios/harness/steps")
    #expect(modes.findings(for: Registry.all()) == [])
  }

  @Test("a text tolerance changes times or numbers only")
  func tolerance() throws {
    let time = try TextTolerance("with each time ±3 min")
    #expect(time.accepts("Sun 10:12", for: "Sun 10:09"))
    #expect(!time.accepts("Sun 10:13", for: "Sun 10:09"))
    #expect(time.accepts("23:59", for: "00:01"))
    #expect(!time.accepts("Sun  10:09", for: "Sun 10:09"))
    let number = try TextTolerance("with each number ±0.1")
    #expect(number.accepts("−0.4°", for: "-0.3°"))
    #expect(!number.accepts("0.5° N", for: "0.3° N"))
    #expect(try TextTolerance("with each number ±10 % of its value").accepts("110 m", for: "100 m"))
  }
}

/// The repository around the tests: the inputs are generated by the shared tools.
enum Repository {
  static let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent().path

  static func node(_ arguments: [String]) throws -> Data {
    let node = Process()
    node.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    node.arguments = ["node"] + arguments
    node.currentDirectoryURL = URL(fileURLWithPath: root)
    let out = Pipe()
    node.standardOutput = out
    try node.run()
    let data = out.fileHandleForReading.readDataToEndOfFile()
    node.waitUntilExit()
    try #require(node.terminationStatus == 0)
    return data
  }

  static func vocabulary() throws -> Vocabulary {
    try Vocabulary(json: node(["tools/spec/vocabulary.mjs", "--json"]))
  }

  static func features() throws -> [Feature] {
    let folder = NSTemporaryDirectory() + "sunshine-features-\(UUID().uuidString)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    _ = try node(["tools/spec/generate.mjs", "--platform", "ios", "--out", folder])
    return try Gherkin.readAll(in: folder)
  }
}
