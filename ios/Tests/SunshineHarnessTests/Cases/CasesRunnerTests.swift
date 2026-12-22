import Foundation
import SunshineCore
import Testing

@testable import SunshineHarness

/// The runner around the kinds: which cases there are, stubs, the comparison, the report, the
/// options of the command and the three steps of a case scenario.
struct CasesRunnerTests {
  // MARK: which cases run

  /// A repository of its own with some cases, removed after `body`.
  private func repository(_ cases: [String: String], _ body: (URL) throws -> Void) throws {
    let root = FileManager.default.temporaryDirectory.appending(path: "cases-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: root) }
    let write = { (path: String, text: String) in
      let file = root.appending(path: path)
      try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
      try Data(text.utf8).write(to: file)
    }
    try write("spec/testdata/manifest.csv", "z,x,y,status,bytes,sha256,sets\n")
    for (path, text) in cases { try write("\(path)/case.toml", text) }
    try body(root)
  }

  private func decode(_ height: String, platforms: String = "") -> String {
    """
    ref = ""
    description = "made"
    rules = ["TERR-1"]
    kind = "terrarium-decode"
    dem = []
    \(platforms)
    [input]
    rgb = ["#823800"]
    [expected]
    heights_m = [\(height)]
    [tolerance]
    """
  }

  @Test func bothFoldersAndThePlatformsDecideWhichCasesRun() throws {
    try repository([
      "spec/cases/ref-10": decode("568.0"), "spec/cases/ref-9": decode("569.0"),
      "spec/cases/web-only": decode("1.0", platforms: "platforms = [\"web\"]"),
      "spec/extra-cases/more": decode("568.0", platforms: "platforms = [\"ios\", \"web\"]"),
      "spec/extra-cases/broken": "kind = ",
    ]) { root in
      let runner = try CaseRunner(root: root)
      #expect(try runner.names() == ["broken", "more", "ref-9", "ref-10"])
      #expect(try runner.names().map { runner.run($0).passed } == [false, true, false, true])
      // A case that cannot be read fails; it is never left out.
      #expect(runner.run("broken").message?.hasPrefix("malformed case: line 1") == true)
      #expect(runner.run("ref-0").message == "malformed case: there is no case `ref-0`")
      #expect(runner.run("../cases/ref-10").message == "malformed case: there is no case `../cases/ref-10`")
    }
    try repository(["spec/cases/a": decode("568.0"), "spec/extra-cases/a": decode("568.0")]) { root in
      #expect(throws: CaseFailure.self) { try CaseRunner(root: root).names() }
    }
  }

  // MARK: stubs

  @Test func aFunctionThatCalculatesIsNoStub() {
    var c = Reference.calculations()
    c.distanceMetres = { SyntheticTerrain.path(from: $0, to: $1).distance }
    let still = Set(Calculations().stubs()).intersection([
      .wgs84ToLV95, .lv95ToWGS84, .isInLV95Area, .coordinatesText, .parseCoordinates, .sunPosition, .sunEvents,
      .sunPeriods,
      .computeOverlay, .overlayGrid,
    ])
    // The reference has every function but these; what the app has of them does not matter here.
    #expect(c.stubs() == still)
  }

  @Test func emptyAnswersAreStubs() {
    var c = Calculations()
    c.groundMetresPerPt = { _, _ in 0 }
    c.day = { date, _ in Day(date: date, start: Instant(ms: 0), end: Instant(ms: 0)) }
    c.sunState = { _, _ in .unknown }
    c.altitude = { _, _ in nil }
    c.altitudeTiles = { _ in [] }
    c.upperEdge = { _ in 0 }
    c.horizonBounds = { _, _ in (0, 0) }
    #expect(
      c.stubs().isSuperset(of: [
        .groundMetresPerPt, .day, .sunState, .altitude, .altitudeTiles, .upperEdge, .horizonBounds,
      ])
    )
    #expect(!c.stubs().contains(.terrariumHeight))
  }

  @Test func aStubFailsItsCasesByName() throws {
    let runner = try CaseRunner(
      root: Reference.root, calculations: Reference.calculations(), stubs: [.altitudeTiles, .distanceMetres])
    #expect(runner.run("ref-80").failure == "no calculation: distanceMetres")
    // Without the check a stub's empty list would pass for "requests none".
    #expect(runner.run("ref-27-beyond-limit").failure == "no calculation: altitudeTiles")
    #expect(runner.run("ref-41").passed)
  }

  // MARK: the comparison

  @Test func theFloatingPointAllowanceIsTheOneOfTheReadme() {
    #expect(Tolerance.exact.accepts(0.1 + 0.2, expected: 0.3))
    #expect(Tolerance.exact.accepts(1e-9, expected: 0) && !Tolerance.exact.accepts(1.1e-9, expected: 0))
    #expect(Tolerance.within(0.5).accepts(1.5, expected: 1) && !Tolerance.within(0.5).accepts(1.500001, expected: 1))
    #expect(Tolerance.between(below: 2, above: 0).accepts(-2, expected: 0))
    #expect(!Tolerance.between(below: 2, above: 0).accepts(0.000001, expected: 0))
    #expect(Tolerance.percent(1).accepts(-101, expected: -100) && !Tolerance.percent(1).accepts(-101.1, expected: -100))
    for t in [Tolerance.exact, .within(1), .between(below: 1, above: 1), .percent(1)] {
      #expect(!t.accepts(.nan, expected: 0) && !t.accepts(.infinity, expected: 0))
    }
  }

  @Test func stringsAreComparedCodePointByCodePoint() {
    #expect(CaseValue.text("\u{E9}") != .text("e\u{301}"))
    #expect(CaseValue.text("é") == .text("é"))
  }

  @Test func shortPeriodsAndGapsMayGoInAnyCombination() {
    let period = { (a: Int64, b: Int64) in SunPeriodsKind.Period(start: Instant(ms: a), end: Instant(ms: b)) }
    let all = SunPeriodsKind.variants([period(0, 1), period(2, 30), period(31, 60)], sliver: 5)
    #expect(
      all.contains([period(0, 60)]) && all.contains([period(2, 60)]) && all.contains([period(2, 30), period(31, 60)]))
    #expect(all.contains([period(0, 30), period(31, 60)]) && all.count == 6)
    // A result with thousands of short periods ends at the limit.
    let noise = (0..<3000).map { period(Int64($0) * 2, Int64($0) * 2 + 1) }
    #expect(SunPeriodsKind.variants(noise, sliver: 5, limit: 200).count <= 201)
  }

  // MARK: the report

  private static let feature = """
    # generated
    Feature: terrain

    @android @ios @web @TERR-1
    Scenario: Not a case
    Given the current time is `12:00`
    When the case runs

    @android @ios @web @TERR-1 @case
    Scenario: The Terrarium decoding of three colours
    Given the case `ref-25`
    When the case runs
    Then the result of the case is as expected

    @ios @TERR-1 @case
    Scenario: A distance
    Given the case `ref-80`
    When the case runs
    Then the result of the case is as expected
    """

  @Test func readsTheCaseScenariosOfAFeature() throws {
    #expect(
      try CaseScenario.read(feature: Self.feature, file: "terrain.feature") == [
        CaseScenario(
          capability: "terrain", name: "The Terrarium decoding of three colours", caseName: "ref-25"),
        CaseScenario(capability: "terrain", name: "A distance", caseName: "ref-80"),
      ])
    let short = Self.feature.replacing("When the case runs\n", with: "")
    #expect(throws: CaseFailure.self) { try CaseScenario.read(feature: short, file: "terrain.feature") }
  }

  @Test func theReportHoldsEveryCaseAndItsScenariosWithTheSameResult() throws {
    let runner = try CaseRunner(root: Reference.root, calculations: Reference.calculations(), stubs: [.day])
    var wrong = Reference.calculations()
    wrong.distanceMetres = { _, _ in .nan }
    let results = [
      runner.run("ref-25"), try Reference.run("ref-80", wrong), runner.run("ref-22-winter"),
    ]
    let report = CaseReport(
      part: "cases", commit: String(repeating: "a", count: 40), results: results,
      scenarios: try CaseScenario.read(feature: Self.feature, file: "terrain.feature"))
    let object = try #require(JSONSerialization.jsonObject(with: report.json()) as? [String: Any])
    #expect(Set(object.keys) == ["format", "platform", "commit", "parts", "scenarios", "cases"])
    #expect(object["platform"] as? String == "ios" && object["parts"] as? [String] == ["cases"])
    let cases = try #require(object["cases"] as? [[String: Any]])
    #expect(cases.map { $0["result"] as? String } == ["passed", "failed", "failed"])
    #expect(cases[0]["values"] == nil && cases[0]["message"] == nil)
    let value = try #require((cases[1]["values"] as? [[String: Any]])?.first)
    #expect(value["field"] as? String == "distances_m[0]" && value["expected"] as? Double == 16249)
    #expect(value["actual"] as? String == "nan" && value["tolerance"] as? Double == 1)
    #expect(cases[2]["message"] as? String == "no calculation: day")
    let scenarios = try #require(object["scenarios"] as? [[String: Any]])
    #expect(scenarios.map { $0["result"] as? String } == ["passed", "failed"])
    #expect(scenarios[0]["failedStep"] == nil)
    let step = try #require(scenarios[1]["failedStep"] as? [String: Any])
    #expect(step["index"] as? Int == 3 && step["text"] as? String == "the result of the case is as expected")
    #expect((step["message"] as? String)?.hasPrefix("distances_m[0]: expected 16249, found nan, tolerance 1") == true)
  }

  // MARK: the command

  @Test func theOptionsOfTheCommand() throws {
    let options = try CasesCommand.Options([
      "--only", "case=ref-25", "--root", "/r", "--part", "cases-simulator", "--commit", "abc", "--seed", "4",
      "--allow-missing", "--fresh-process", "--list",
    ])
    #expect(options.only?.key == "case" && options.only?.value == "ref-25" && options.list && !options.listMissing)
    #expect(options.root == "/r" && options.part == "cases-simulator" && options.commit == "abc")
    #expect(try CasesCommand.Options(["--only", "rule=TERR-1"]).only?.key == "rule")
    for wrong in [["--only"], ["--only", "scenario=x"], ["--skip"], ["ref-25"]] {
      #expect(throws: CasesCommand.UsageFailure.self) { try CasesCommand.Options(wrong) }
    }
  }

  @Test func theCommandSaysHowItWent() async throws {
    let folder = FileManager.default.temporaryDirectory.appending(path: "cases-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    try Data(Self.feature.utf8).write(to: folder.appending(path: "terrain.feature"))
    let out = folder.appending(path: "part.json")
    let common = [
      "--root", Reference.root.path, "--features", folder.path, "--out", out.path, "--commit",
      String(repeating: "b", count: 40),
    ]
    #expect(await CasesCommand.run(common + ["--only", "case=ref-25"]) == 0)
    let report = try #require(JSONSerialization.jsonObject(with: Data(contentsOf: out)) as? [String: Any])
    #expect((report["cases"] as? [Any])?.count == 1 && (report["scenarios"] as? [Any])?.count == 1)
    #expect(await CasesCommand.run(common + ["--only", "case=ref-0"]) == 2)
    #expect(await CasesCommand.run(["--root", folder.path]) == 2)
  }

  // MARK: the steps of a case scenario

  @Test func theThreeStepsOfACaseScenario() throws {
    let made = Reference.root.appending(path: "ios/harness/selftest/cases")
    var steps = CaseSteps(try CaseRunner(root: Reference.root, more: [made]))
    #expect(throws: CaseSteps.Failure.self) { try steps.runs() }
    #expect(throws: CaseSteps.Failure.self) { try steps.theCase("ref-0") }
    try steps.theCase("ref-25")
    #expect(throws: CaseSteps.Failure.self) { try steps.isAsExpected() }
    try steps.runs()
    #expect(throws: Never.self) { try steps.isAsExpected() }
    // The self-test's case that must fail: its expected height is wrong on purpose.
    try steps.theCase("selftest-wrong-height")
    try steps.runs()
    #expect(throws: CaseSteps.Failure(description: "heights_m[0]: expected 567, found 568, tolerance `exact`")) {
      try steps.isAsExpected()
    }
  }
}
