import Foundation
import SunshineCore
import Testing

@testable import SunshineHarness

/// What the case runner reads: TOML, the tables of a case, dates, times and zones.
struct CasesReadingTests {
  // MARK: TOML

  @Test func readsWhatTheCasesUse() throws {
    let table = try TomlReader.read(
      """
      # a comment
      a = "x \\"y\\" \\\\ \\u00B0 ′"  # another
      n = -3
      x = 0.5e1
      yes = true
      list = [
        [1, 2.0], # a pair
        ["#", "]"],
      ]
      none = []

      [t]
      in = { p = 1, q = [ { r = "s" } ] }
      [t.u]
      v = +1_
      """.replacing("+1_", with: "+1"))
    #expect(table["a"] == .text("x \"y\" \\ ° ′"))
    #expect(table["n"] == .integer(-3) && table["x"] == .float(5) && table["yes"] == .flag(true))
    #expect(table["list"] == .list([.list([.integer(1), .float(2)]), .list([.text("#"), .text("]")])]))
    #expect(table["none"] == .list([]))
    guard case .table(let t) = table["t"], case .table(let u) = t["u"] else {
      Issue.record("no table")
      return
    }
    #expect(u["v"] == .integer(1))
    let inner = TomlTable(fields: [("r", .text("s"))])
    #expect(t["in"] == .table(TomlTable(fields: [("p", .integer(1)), ("q", .list([.table(inner)]))])))
  }

  @Test(arguments: [
    "a", "a =", "a = 1 2", "a = 1\na = 2", "[t]\n[t]", "a = 1\n[a]", "a = {}\n[a]", "a = 1\n[a.b]", "[[t]]", "a.b = 1",
    "a = 'x'", "a = \"\"\"x\"\"\"",
    "a = \"x", "a = \"\\q\"", "a = \"\\u12\"", "a = 2025-12-21", "a = 01", "a = 1_000", "a = 0x10", "a = inf",
    "a = nan",
    "a = .5", "a = 1.", "a = [1", "a = [1 2]", "a = [,]", "a = { b = 1", "a = { b = 1, }", "a = { b = 1\n}",
    "\"a\" = 1",
    "a = yes", "= 1", "[]", "[a", "[t] a = 1", "a = \"tab\u{1}\"",
  ])
  func refusesEverythingElse(_ text: String) {
    #expect(throws: TomlFailure.self) { try TomlReader.read(text) }
  }

  @Test func aTableMayFollowItsSubtable() throws {
    let table = try TomlReader.read("[t.u]\na = 1\n[t]\nb = 2")
    let inner = TomlTable(fields: [("a", .integer(1))])
    #expect(table["t"] == .table(TomlTable(fields: [("u", .table(inner)), ("b", .integer(2))])))
  }

  @Test func aFailureNamesItsLine() {
    #expect(throws: TomlFailure(line: 3, what: "`x` is no value of a case file")) {
      try TomlReader.read("a = [\n  1,\n  x]")
    }
  }

  // MARK: cases

  @Test func readsEveryApprovedCase() throws {
    let runner = try CaseRunner(root: Reference.root, stubs: Set(Calculation.allCases))
    let names = try runner.names()
    #expect(names.count == 96)
    for name in names {
      // Every field of every case is read; with only stubs nothing else can fail.
      let result = runner.run(name)
      #expect(result.message?.hasPrefix("no calculation: ") == true, "\(name): \(result.failure ?? "passed")")
      #expect(result.values.isEmpty)
    }
  }

  private func message(_ text: String) throws -> String {
    let head = "ref = \"\"\ndescription = \"\"\nrules = []\n"
    do {
      let file = try CaseFile(name: "made", text: head + text)
      return try CaseRunner(root: Reference.root, calculations: Reference.calculations(), stubs: []).run(file).message
        ?? "none"
    } catch { return "\(error)" }
  }

  @Test func aMalformedCaseFails() throws {
    let decode = { (input: String, expected: String, tolerance: String) in
      try message(
        "kind = \"terrarium-decode\"\ndem = []\n[input]\n\(input)\n[expected]\n\(expected)\n[tolerance]\n\(tolerance)")
    }
    let rgb = "rgb = [\"#800000\"]"
    #expect(try decode(rgb, "heights_m = [0.0]", "") == "none")
    #expect(try decode(rgb + "\nmore = 1", "heights_m = [0.0]", "").contains("[input] has the unknown field more"))
    #expect(try decode(rgb, "heights_m = [0.0]\ndepth_m = 1", "").contains("[expected] has the unknown field depth_m"))
    #expect(try decode(rgb, "heights_m = [0.0]", "depth_m = 1").contains("[tolerance] has the unknown field depth_m"))
    #expect(try decode(rgb, "heights_m = [0.0, 1.0]", "").contains("2 values for 1 inputs"))
    #expect(try decode(rgb, "heights_m = 0.0", "").contains("must be an array"))
    #expect(try decode(rgb, "", "").contains("[expected] is empty"))
    #expect(try decode("rgb = [\"800000\"]", "heights_m = [0.0]", "").contains("rgb must be"))
    #expect(try decode(rgb, "heights_m = [0.0]", "heights_m = -1.0").contains("below 0"))
    #expect(try decode(rgb, "heights_m = [0.0]", "heights_m = 1.0\nheights_m_percent = 1").contains("two kinds"))
    let kind = "kind = \"tides\"\ndem = []\n[input]\n[expected]\na = 1\n[tolerance]"
    #expect(try message(kind) == "malformed case: the kind `tides` is unknown")
    #expect(try message("extra = 1\n" + kind).contains("the case has the unknown field extra"))
  }

  // MARK: times and zones

  private func clock(_ date: String, _ zone: String = "Europe/Zurich") throws -> CaseClock {
    try CaseClock(date: date, zone: zone)
  }

  @Test func aTimeIsAnInstantOfTheZone() throws {
    let winter = try clock("2025-12-21")
    #expect(try winter.instant("12:00") == Instant(ms: 1_766_314_800_000))
    #expect(try winter.instant("12:00 UTC+1") == Instant(ms: 1_766_314_800_000))
    #expect(try winter.instant("12:00:01") - winter.instant("12:00") == 1000)
    #expect(try winter.instant("24:00") - winter.instant("00:00") == 24 * Reference.hour)
    #expect(try clock("2025-06-21", "Asia/Kolkata").instant("05:30 UTC+5:30") == Instant(ms: 1_750_464_000_000))
    #expect(try clock("2025-06-21", "America/St_Johns").instant("00:00 UTC-2:30") == Instant(ms: 1_750_473_000_000))
    #expect(try clock("2025-06-21", "UTC").instant("00:00 UTC") == Instant(ms: 1_750_464_000_000))
  }

  @Test func theDaysOfAClockChange() throws {
    let back = try clock("2025-10-26")
    #expect(try back.instant("24:00") - back.instant("00:00") == 25 * Reference.hour)
    #expect(try back.instant("02:30 UTC+1") - back.instant("02:30 UTC+2") == Reference.hour)
    #expect(throws: CaseFailure.self) { try back.instant("02:30") }
    let forward = try clock("2025-03-30")
    #expect(try forward.instant("24:00") - forward.instant("00:00") == 23 * Reference.hour)
    #expect(throws: CaseFailure.self) { try forward.instant("02:30") }
    #expect(throws: CaseFailure.self) { try forward.instant("02:30 UTC+1") }
    #expect(throws: CaseFailure.self) { try forward.instant("12:00 UTC+1") }
    // Beirut's clocks skip 00:00 on 30 March 2025: the day before ends at the first instant after.
    let skipped = try clock("2025-03-29", "Asia/Beirut")
    #expect(try skipped.instant("24:00") - skipped.instant("00:00") == 24 * Reference.hour)
    #expect(try skipped.shown(skipped.instant("24:00")) == "2025-03-30 01:00:00 UTC+3")
  }

  @Test(arguments: ["9:00", "24:01", "25:00", "12:60", "12:00:60", "12:00 +1", "12:00 UTC+3", "12:00UTC+1", "noon", ""])
  func refusesWhatIsNoTimeOfTheDay(_ text: String) throws {
    let clock = try clock("2025-12-21")
    #expect(throws: CaseFailure.self) { try clock.instant(text) }
  }

  @Test func refusesUnknownDatesAndZones() {
    for date in ["2025-02-29", "2025-13-01", "2025-00-10", "21.12.2025", "2025-6-1"] {
      #expect(throws: CaseFailure.self) { try clock(date) }
    }
    #expect(throws: CaseFailure.self) { try clock("2025-12-21", "Europe/Bern") }
    #expect(throws: Never.self) { try clock("2024-02-29") }
  }

  @Test func theTableOfAZoneAgreesWithTheSystem() throws {
    for id in ["Europe/Zurich", "Australia/Lord_Howe", "America/St_Johns", "Asia/Tokyo", "Africa/Casablanca"] {
      let zone = try #require(TimeZone(identifier: id))
      let table = try clock("2025-12-21", id).zone
      for day in stride(from: Int64(-390), to: 390, by: 1) {
        for hour in [0, 5, 13] as [Int64] {
          let ms = 1_766_314_800_000 + (day * 24 + hour) * Reference.hour
          let offset = zone.secondsFromGMT(for: Date(timeIntervalSince1970: Double(ms) / 1000))
          #expect(table.offsetSeconds(at: Instant(ms: ms)) == offset)
        }
      }
    }
  }

  @Test func daysAreNumberedByTheGregorianCalendar() {
    #expect(CaseClock.dayNumber(CivilDate(year: 1970, month: 1, day: 1)) == 0)
    #expect(CaseClock.dayNumber(CivilDate(year: 2000, month: 3, day: 1)) == 11_017)
    for number in stride(from: Int64(-40_000), to: 80_000, by: 17) {
      #expect(CaseClock.dayNumber(CaseClock.date(ofDay: number)) == number)
    }
  }
}
