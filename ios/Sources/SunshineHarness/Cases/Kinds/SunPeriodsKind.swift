import SunshineCore

/// README 3.4: the sun periods of a day (LIGHT-2), on the tiles of `dem` or a synthetic horizon.
enum SunPeriodsKind: CaseKind {
  static let name = "sun-periods"

  struct Input: Sendable {
    var place: LatLon
    var clock: CaseClock
    var horizon: Double?
    var dem: [String]
  }

  struct Expected: Sendable {
    var periods: [Period]?
    var minCount: Int?
    /// In milliseconds.
    var boundary: Tolerance
    var sliver: Double?
    /// The entries of `[tolerance]`, for the report.
    var tolerance: CaseValue
  }

  struct Period: Hashable, Sendable {
    var start: Instant
    var end: Instant
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let input = Input(
      place: try Positions.one(&fields), clock: try CaseClock.read(&fields),
      horizon: try fields.optional("horizon_deg") { try $0.number($1) }, dem: file.dem)
    guard (input.horizon == nil) != file.dem.isEmpty else {
      throw CaseFailure.malformed("a case of sun periods has either dem or horizon_deg")
    }
    return input
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected {
    let periods = try fields.optional("periods") {
      try $0.list($1, "[start, end] pairs") { pair -> Period? in
        guard case .list(let ends) = pair, ends.count == 2, case .text(let start) = ends[0],
          case .text(let end) = ends[1]
        else { return nil }
        return Period(start: try input.clock.instant(start), end: try input.clock.instant(end))
      }
    }
    let minutes = try tolerance.tolerance(named: "boundary_minutes")
    let seconds = try tolerance.tolerance(named: "boundary_seconds")
    if minutes != nil && seconds != nil { throw CaseFailure.malformed("[tolerance] gives the boundary twice") }
    let boundary = minutes.map { $0 * 60_000 } ?? seconds.map { $0 * 1000 }
    let sliver = try tolerance.tolerance(named: "sliver_minutes")
    return Expected(
      periods: periods, minCount: try fields.optional("min_period_count") { try $0.integer($1) },
      boundary: boundary.map(Tolerance.within) ?? .exact, sliver: sliver.map { $0 * 60_000 },
      tolerance: tolerance.table.fields.isEmpty ? .text("exact") : CaseValue(.table(tolerance.table)))
  }

  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws {
    let core = run.calculations
    let horizon: Horizon?
    if let angle = input.horizon {
      try run.need(.day, .sunPeriods)
      horizon = Horizon(lower: [Float](repeating: Float(angle), count: 1440), upper: nil, groundHeight: 0)
    } else {
      try run.need(.day, .traceHorizon, .sunPeriods)
      horizon = core.traceHorizon(input.place, try run.serve(.pinned(input.dem)), nil)
    }
    let day = core.day(input.clock.date, input.clock.zone)
    let found = core.sunPeriods(day, input.place, horizon)?.periods.map { Period(start: $0.start, end: $0.end) }
    let shown = found.map { show($0, input.clock) } ?? .text("unknown")
    if let wanted = expected.periods {
      if let found, matches(found, wanted, boundary: expected.boundary, sliver: expected.sliver) {
      } else {
        run.findings.add("periods", expected: show(wanted, input.clock), actual: shown, tolerance: expected.tolerance)
      }
    }
    if let least = expected.minCount, (found?.count ?? -1) < least {
      run.findings.add(
        "min_period_count", expected: .number(Double(least)),
        actual: found.map { .number(Double($0.count)) } ?? .text("unknown"))
    }
  }

  static func show(_ periods: [Period], _ clock: CaseClock) -> CaseValue {
    .list(periods.map { .list([.text(clock.shown($0.start)), .text(clock.shown($0.end))]) })
  }

  /// README 3.4: the lists match as they are, or after removing short periods and joining periods
  /// over short gaps in either of them, any number of times.
  static func matches(_ found: [Period], _ wanted: [Period], boundary: Tolerance, sliver: Double?) -> Bool {
    let near = { (a: Instant, b: Instant) in boundary.accepts(Double(a - b), expected: 0) }
    let same = { (a: [Period], b: [Period]) in
      a.count == b.count && zip(a, b).allSatisfy { near($0.start, $1.start) && near($0.end, $1.end) }
    }
    guard let sliver else { return same(found, wanted) }
    let choices = variants(wanted, sliver: sliver)
    return variants(found, sliver: sliver).contains { a in choices.contains { same(a, $0) } }
  }

  /// Every list that the two steps make of one, itself included. The lists are short; a wrong result
  /// with very many short periods stops at a limit, and what is not found then does not match.
  static func variants(_ periods: [Period], sliver: Double, limit: Int = 20_000) -> Set<[Period]> {
    var all: Set<[Period]> = [periods]
    var open = [periods]
    while let list = open.popLast() {
      for i in list.indices {
        if all.count >= limit { return all }
        if Double(list[i].end - list[i].start) < sliver {
          var shorter = list
          shorter.remove(at: i)
          if all.insert(shorter).inserted { open.append(shorter) }
        }
        if i + 1 < list.count, Double(list[i + 1].start - list[i].end) < sliver {
          var joined = list
          joined[i].end = joined.remove(at: i + 1).end
          if all.insert(joined).inserted { open.append(joined) }
        }
      }
    }
    return all
  }
}
