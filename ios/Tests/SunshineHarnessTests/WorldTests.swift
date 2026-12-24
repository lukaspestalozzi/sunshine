import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineHarness

@Suite("Zones and written times")
struct ZoneTests {
  @Test("a time of a date in a zone, on the days of the change too")
  func instants() throws {
    let zone = try Zones.table("Europe/Zurich")
    let day = CivilDate(year: 2025, month: 12, day: 21)
    #expect(Zones.instants(day, try WrittenTime("12:00"), in: zone) == [Instant(ms: 1_766_314_800_000)])
    let spring = CivilDate(year: 2025, month: 3, day: 30)
    let autumn = CivilDate(year: 2025, month: 10, day: 26)
    #expect(Zones.instants(spring, try WrittenTime("02:30"), in: zone).isEmpty)
    let twice = Zones.instants(autumn, try WrittenTime("02:30"), in: zone)
    #expect(twice.count == 2 && twice[1] - twice[0] == 3_600_000)
    #expect(Zones.instants(autumn, try WrittenTime("02:30 UTC+1"), in: zone) == [twice[1]])
  }

  @Test(
    "the wall clock is the inverse", arguments: ["Europe/Zurich", "Asia/Kolkata", "Pacific/Apia", "America/St_Johns"])
  func wallClock(_ id: String) throws {
    let zone = try Zones.table(id)
    for ms in stride(from: Int64(1_735_689_600_000), to: 1_798_761_600_000, by: 86_400_000 * 9 + 12_345_000) {
      let (date, seconds) = Zones.wallClock(Instant(ms: ms), in: zone)
      let time = String(format: "%02d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
      #expect(Zones.instants(date, try WrittenTime(time), in: zone).contains(Instant(ms: ms / 1000 * 1000)))
    }
  }

  @Test("no zone, no table")
  func unknown() { #expect(throws: StepError.self) { try Zones.table("Europe/Atlantis") } }
}

@Suite("The servers' images")
struct ImageTests {
  /// Reads the PNG as far as this format goes: the chunks and their lengths.
  @Test("a map tile is a small PNG of the stated size")
  func png() {
    let tile = TileImages.map(red: 0x12, green: 0x34, blue: 0x56)
    #expect(tile.prefix(8) == Data([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    #expect(Array(tile[16..<26]) == [0, 0, 1, 0, 0, 0, 1, 0, 8, 2])
    #expect(tile.count < 4000)
  }

  /// `python3` and `node` are no part of the toolchain of the tests but the shared tools' Node is:
  /// its zlib checks the stream, the checksum included.
  @Test("Node's zlib reads the pixels of a tile", arguments: [256, 40])
  func inflates(_ side: Int) throws {
    var rgb = [UInt8](repeating: 200, count: side * side * 3)
    for i in stride(from: 0, to: rgb.count, by: 997) { rgb[i] = UInt8(i % 251) }
    let file = NSTemporaryDirectory() + "sunshine-tile-\(UUID().uuidString).png"
    defer { try? FileManager.default.removeItem(atPath: file) }
    try TileImages.png(rgb, width: side, height: side).write(to: URL(fileURLWithPath: file))
    let script = """
      const f = require('fs').readFileSync(process.argv[1]); let at = 8, data = [];
      while (at < f.length) { const n = f.readUInt32BE(at), type = f.toString('latin1', at + 4, at + 8);
        if (require('zlib').crc32(f.subarray(at + 4, at + 8 + n)) !== f.readUInt32BE(at + 8 + n)) process.exit(1);
        if (type === 'IDAT') data.push(f.subarray(at + 8, at + 8 + n)); at += n + 12; }
      const rows = require('zlib').inflateSync(Buffer.concat(data)), side = Number(process.argv[2]);
      const out = []; for (let y = 0; y < side; y++) out.push(rows.subarray(y * (side * 3 + 1) + 1, (y + 1) * (side * 3 + 1)));
      process.stdout.write(Buffer.concat(out));
      """
    #expect(try Array(Repository.node(["-e", script, file, "\(side)"])) == rgb)
  }

  @Test("an elevation tile is a lossless WebP")
  func webp() {
    let tile = TileImages.elevation { x, y in Double(x + y) }
    #expect(tile.prefix(4) == Data("RIFF".utf8) && tile[8..<16] == Data("WEBPVP8L".utf8))
  }
}

@Suite("Which scenarios run")
struct SelectionTests {
  func scenarios(_ count: Int) throws -> [Scenario] {
    let written = (0..<count).map { "@ios @R-\($0 % 5)\nScenario: s\($0)\nGiven x" }.joined(separator: "\n")
    return try Gherkin.read("Feature: a\n" + written, file: "a.feature").scenarios
  }

  @Test("the shards take every scenario once and balance the time", arguments: [1, 3, 8])
  func shards(_ count: Int) throws {
    let all = try scenarios(60)
    var weights = Weights(standard: 100, scenarios: [:])
    for i in 0..<20 { weights.scenarios["a: s\(i)"] = Double(i * 100) }
    let shards = (1...count).map { weights.shard(all, $0, of: count) }
    #expect(shards.flatMap { $0 }.map(\.id).sorted() == all.map(\.id).sorted())
    let loads = shards.map { $0.reduce(0) { $0 + (weights.scenarios[$1.id] ?? 100) } }
    #expect(loads.max()! - loads.min()! <= 200)
    #expect(weights.shard(all.reversed(), 1, of: count).map(\.id) == shards[0].map(\.id))
  }

  @Test("the self-test's parts take every scenario once, and the isolation's stay together in their order")
  func selftestParts() throws {
    let isolation = try Gherkin.read(
      "Feature: isolation\n" + (0..<4).map { "@ios\nScenario: i\($0)\nGiven x" }.joined(separator: "\n"),
      file: "isolation.feature")
    let all = try scenarios(30) + isolation.scenarios + scenarios(60).suffix(30)
    let cost = { (scenario: Scenario) in scenario.name == "s7" ? 200.0 : 5 }
    let parts = (1...3).map { SelftestCommand.shard(all, $0, of: 3, cost: cost) }
    #expect(parts.flatMap { $0 }.map(\.id).sorted() == all.map(\.id).sorted())
    #expect(parts.filter { $0.contains { $0.capability == "isolation" } }.count == 1)
    for part in parts {
      let places = part.map { scenario in all.firstIndex(of: scenario)! }
      #expect(places == places.sorted())
    }
    let loads = parts.map { $0.reduce(0) { $0 + cost($1) } }
    #expect(loads.max()! == 200 && loads.min()! >= 145)
  }

  @Test("a seed gives one order")
  func seeds() throws {
    let all = try scenarios(20)
    let order = Selection.shuffled(all, seed: 7).map(\.id)
    #expect(Selection.shuffled(all.reversed(), seed: 7).map(\.id) == order)
    #expect(Selection.shuffled(all, seed: 8).map(\.id) != order && order.sorted() == all.map(\.id).sorted())
  }

  @Test("cases and timing scenarios are other commands'")
  func others() throws {
    let features = [
      try Gherkin.read(
        "Feature: a\n@ios @case\nScenario: b\nGiven x\n@ios @timing\nScenario: c\nGiven x\n@ios @R-1\nScenario: d\nGiven x",
        file: "a.feature")
    ]
    let weights = Weights(standard: 1, scenarios: [:])
    let chosen = { (options: [String]) in
      try Selection.scenarios(of: features, try RunOptions(options), weights: weights).map(\.name)
    }
    #expect(try chosen([]) == ["d"])
    #expect(try chosen(["--only", "rule=R-1"]) == ["d"])
    #expect(try chosen(["--only", "scenario=b"]) == [])
    #expect(try chosen(["--only", "capability=a", "--shard", "1/1"]) == ["d"])
  }

  @Test(
    "options that do not fit are refused",
    arguments: [
      ["--shard", "3/2"], ["--shard", "0/2"], ["--only", "x"], ["--seed"], ["--devise"], ["--device", "ipad"],
    ])
  func options(_ options: [String]) { #expect(throws: StepError.self) { try RunOptions(options) } }
}

@Suite("The report")
struct ReportTests {
  @Test("the shared tool reads what the writer writes")
  func format() throws {
    let path = NSTemporaryDirectory() + "sunshine-report-\(UUID().uuidString).json"
    let notes = path.replacing(".json", with: ".notes.txt")
    defer {
      try? FileManager.default.removeItem(atPath: path)
      try? FileManager.default.removeItem(atPath: notes)
    }
    let writer = ReportWriter(path: path, part: "model", commit: String(repeating: "a", count: 40))
    let all = try Gherkin.read(
      "Feature: a\n@ios\nScenario: b\nGiven x\n@ios\nScenario: c\nGiven x\n@ios\nScenario: d\nGiven x",
      file: "a.feature"
    ).scenarios
    let outcomes: [ScenarioResult.Outcome] = [
      .passed, .failed(.init(index: 1, text: "x", message: "found `y`")), .notRun("needs the simulator for step 219"),
    ]
    for (scenario, outcome) in zip(all, outcomes) {
      try writer.add(
        ScenarioResult(
          scenario: scenario, outcome: outcome, durationMs: 1.26, notes: outcome == .passed ? ["a note"] : []),
        device: .model, seed: 3)
    }
    #expect(try ReportFile.notPassed(in: path) == ["a: c"])
    #expect(FileManager.default.contents(atPath: notes) == Data("a: b: a note\n".utf8))
    let script = """
      import('\(Repository.root)/tools/checks/lib/report.mjs').then((m) => {
        const r = m.readReport(require('fs').readFileSync(process.argv[1], 'utf8'));
        process.stdout.write(JSON.stringify(r)); })
      """
    let answer = String(decoding: try Repository.node(["-e", script, path]), as: UTF8.self)
    #expect(answer.contains(#""problems":[]"#), "\(answer)")
  }

  @Test("a journey that the model cannot run is not in its report, but in the simulator's")
  @MainActor func journeyNotRun() throws {
    let path = NSTemporaryDirectory() + "sunshine-report-\(UUID().uuidString).json"
    defer { try? FileManager.default.removeItem(atPath: path) }
    let journey = try Rig.scenario("Given x", name: "Journey: b", tags: "@ios @journey")
    let other = try Rig.scenario("Given x", name: "c")
    func names(_ device: DeviceKind) throws -> [String] {
      let writer = ReportWriter(path: path, part: "p", commit: String(repeating: "a", count: 40))
      for scenario in [journey, other] {
        try writer.add(
          ScenarioResult(scenario: scenario, outcome: .notRun("x"), durationMs: 1, notes: []), device: device, seed: 3)
      }
      let text = String(decoding: FileManager.default.contents(atPath: path) ?? Data(), as: UTF8.self)
      return text.matches(of: /"name":"([^"]*)"/).map { String($0.1) }
    }
    #expect(try names(.model) == ["c"])
    #expect(try names(.simulator(runtime: "iOS 27.0", type: "iPhone 17")) == ["Journey: b", "c"])
  }

  /// Only the check that fails is shown to fail; the checks that pass before it are not.
  @Test("a step has a failing scenario only where it is the one that fails, or leads to it")
  @MainActor func gapsOfTheSelftest() throws {
    let book = try StepBook(vocabulary: Repository.vocabulary(), registry: Registry.all(), allowMissing: true)
    let steps = "Given the app is launched\nThen no dialog is shown\nAnd the map is north-up and flat"
    let failing = try Rig.scenario(steps, tags: "@ios\n@expect-fail: x")
    func withoutFailure(_ failedAt: [String: Int]) -> [Int] {
      let gaps = SelftestCommand.gaps(in: [failing], book, failedAt: failedAt)
      return [51, 118, 143].filter { n in gaps.contains { $0.hasPrefix("no scenario fails with step \(n):") } }
    }
    #expect(withoutFailure([failing.id: 2]) == [143])
    // The device could not run it: it is meant for its last step.
    #expect(withoutFailure([:]) == [118])
  }
}
