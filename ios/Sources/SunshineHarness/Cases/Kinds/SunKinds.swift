import SunshineCore

/// README 3.1: the sun position of SKY-1, the apparent elevation of SKY-2, the threshold of SKY-3.
enum SunPositionKind: CaseKind {
  static let name = "sun-position"

  struct Input: Sendable {
    var place: LatLon
    var clock: CaseClock
    var at: Instant
  }

  struct Expected: Sendable {
    /// The numeric fields that the case gives, by name.
    var numbers: [(field: String, value: Double, tolerance: Tolerance)]
    var belowZero: Bool?
    var aboveHorizon: Bool?
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let place = try Positions.one(&fields)
    let clock = try CaseClock.read(&fields)
    return Input(place: place, clock: clock, at: try clock.instant(try fields.text("time")))
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected {
    var out = Expected(numbers: [])
    for field in ["azimuth_deg", "elevation_deg", "geometric_elevation_deg", "refraction_deg"] {
      guard let value = try fields.optional(field, { try $0.number($1) }) else { continue }
      out.numbers.append((field, value, try tolerance.tolerance(of: field)))
    }
    out.belowZero = try fields.optional("elevation_below_zero") { try $0.flag($1) }
    out.aboveHorizon = try fields.optional("above_horizon") { try $0.flag($1) }
    return out
  }

  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws {
    let core = run.calculations
    try run.need(.sunPosition, .apparentElevation)
    let sun = core.sunPosition(input.at, input.place)
    let apparent = core.apparentElevation(sun.geometricElevation)
    for (field, value, tolerance) in expected.numbers {
      switch field {
      case "azimuth_deg": run.findings.azimuth(field, expected: value, actual: sun.azimuth, tolerance)
      case "elevation_deg": run.findings.number(field, expected: value, actual: apparent, tolerance)
      case "geometric_elevation_deg":
        run.findings.number(field, expected: value, actual: sun.geometricElevation, tolerance)
      default:
        run.findings.number(field, expected: value, actual: apparent - sun.geometricElevation, tolerance)
      }
    }
    if let below = expected.belowZero {
      run.findings.same("elevation_below_zero", expected: .flag(below), actual: .flag(apparent < 0))
    }
    if let above = expected.aboveHorizon {
      try run.need(.day, .sunEvents)
      let day = core.day(input.clock.date, input.clock.zone)
      run.findings.same(
        "above_horizon", expected: .flag(above),
        actual: .flag(isAbove(at: input.at, day, core.sunEvents(day, input.place))))
    }
  }

  /// Whether the app has the sun above the horizon of SKY-3 at an instant: by its own sunrise and
  /// sunset, the only place where the app uses that threshold.
  static func isAbove(at t: Instant, _ day: Day, _ events: SunEvents) -> Bool {
    let sunrise = events.sunrise.map { (at: $0, above: true) }
    let sunset = events.sunset.map { (at: $0, above: false) }
    let changes = [sunrise, sunset].compactMap { $0 }.sorted { $0.at < $1.at }
    if let last = changes.last(where: { $0.at <= t }) { return last.above }
    if let next = changes.first { return !next.above }
    return isAboveAllDay(day, events)
  }

  /// On a day without sunrise and sunset: whether the sun is above the horizon all day.
  static func isAboveAllDay(_ day: Day, _ events: SunEvents) -> Bool {
    events.dayLengthSeconds * 1000 > Double(day.end - day.start) / 2
  }
}

/// README 3.2: the sun events of a day, the day length and the whole-day class (SKY-3).
enum SunEventsKind: CaseKind {
  static let name = "sun-events"

  struct Input: Sendable {
    var place: LatLon
    var clock: CaseClock
  }

  enum Occurrence: Sendable {
    case at(Instant)
    case present, absent
    case between(Instant, Instant)
  }

  struct Expected: Sendable {
    var events: [(event: String, wanted: Occurrence)]
    var eventTolerance: Tolerance
    var dayLength: (minutes: Double, tolerance: Tolerance)?
    var wholeDay: String?
    var order: [String]?
  }

  static let events = ["civil_dawn", "sunrise", "sunset", "civil_dusk"]

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    Input(place: try Positions.one(&fields), clock: try CaseClock.read(&fields))
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected {
    var out = Expected(events: [], eventTolerance: .exact)
    for event in events {
      if let text = try fields.optional(event, { try $0.text($1) }) {
        let wanted: Occurrence =
          switch text {
          case "present": .present
          case "absent": .absent
          default: .at(try input.clock.instant(text))
          }
        out.events.append((event, wanted))
      }
      if let window = try fields.optional("\(event)_between", { try $0.texts($1) }) {
        guard window.count == 2 else { throw CaseFailure.malformed("\(event)_between must hold two times") }
        out.events.append((event, .between(try input.clock.instant(window[0]), try input.clock.instant(window[1]))))
      }
    }
    out.eventTolerance = try tolerance.tolerance(named: "event_minutes").map { .within($0) } ?? .exact
    if let minutes = try fields.optional("day_length_minutes", { try $0.number($1) }) {
      out.dayLength = (minutes, try tolerance.tolerance(of: "day_length_minutes"))
    }
    out.wholeDay = try fields.optional("whole_day") { try $0.text($1) }
    if let whole = out.wholeDay, !["above", "below", "neither"].contains(whole) {
      throw CaseFailure.malformed("whole_day is \"above\", \"below\" or \"neither\"")
    }
    out.order = try fields.optional("order") { try $0.texts($1) }
    if let order = out.order, !order.allSatisfy(events.contains) {
      throw CaseFailure.malformed("order names something else than \(events.joined(separator: ", "))")
    }
    return out
  }

  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws {
    let core = run.calculations
    let clock = input.clock
    try run.need(.day, .sunEvents)
    let day = core.day(clock.date, clock.zone)
    let found = core.sunEvents(day, input.place)
    let at = [
      "civil_dawn": found.civilDawn, "sunrise": found.sunrise, "sunset": found.sunset, "civil_dusk": found.civilDusk,
    ]
    .compactMapValues { $0 }
    let tolerance = expected.eventTolerance
    for (event, wanted) in expected.events {
      let actual = at[event]
      let shown = actual.map { CaseValue.text(clock.shown($0)) } ?? .text("absent")
      switch wanted {
      case .present:
        run.findings.same(event, expected: .text("present"), actual: .text(actual == nil ? "absent" : "present"))
      case .absent: if actual != nil { run.findings.add(event, expected: .text("absent"), actual: shown) }
      case .at(let time):
        if let actual, tolerance.accepts(minutes(actual - time), expected: 0) { continue }
        run.findings.add(event, expected: .text(clock.shown(time)), actual: shown, tolerance: tolerance.shown)
      case .between(let first, let last):
        // To the nearest minute, as the app shows it (SPEC 0.2); an exact half goes up.
        if let actual {
          let rounded = Instant(ms: Int64((Double(actual.ms) / 60_000 + 0.5).rounded(.down)) * 60_000)
          let early = minutes(first - rounded)
          let late = minutes(rounded - last)
          if tolerance.accepts(max(0, early, late), expected: 0) { continue }
        }
        run.findings.add(
          "\(event)_between", expected: .list([.text(clock.shown(first)), .text(clock.shown(last))]), actual: shown,
          tolerance: tolerance.shown)
      }
    }
    if let (minutes, tolerance) = expected.dayLength {
      run.findings.number("day_length_minutes", expected: minutes, actual: found.dayLengthSeconds / 60, tolerance)
    }
    if let whole = expected.wholeDay {
      let actual =
        found.sunrise != nil || found.sunset != nil
        ? "neither" : SunPositionKind.isAboveAllDay(day, found) ? "above" : "below"
      run.findings.same("whole_day", expected: .text(whole), actual: .text(actual))
    }
    if let order = expected.order {
      let times = order.compactMap { at[$0] }
      if times.count != order.count || !zip(times, times.dropFirst()).allSatisfy({ $0 < $1 }) {
        let actual = at.sorted { $0.value < $1.value }.map { CaseValue.text("\($0.key) \(clock.shown($0.value))") }
        run.findings.add("order", expected: .list(order.map(CaseValue.text)), actual: .list(actual))
      }
    }
  }

  static func minutes(_ ms: Int64) -> Double { Double(ms) / 60_000 }
}

/// README 3.3: the selected day and its steps (CLOCK-3, CLOCK-4).
enum DayStepsKind: CaseKind {
  static let name = "day-steps"

  struct Input: Sendable {
    var clock: CaseClock
    var stepMinutes: [Int]
  }

  struct Expected: Sendable {
    var hours: (value: Double, tolerance: Tolerance)?
    var counts: [Int]?
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let input = Input(clock: try CaseClock.read(&fields), stepMinutes: try fields.integers("step_minutes"))
    guard input.stepMinutes.allSatisfy([5, 10, 15, 20, 30].contains) else {
      throw CaseFailure.malformed("step_minutes holds a step size that CLOCK-4 does not have")
    }
    return input
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected {
    var out = Expected()
    if let hours = try fields.optional("day_length_hours", { try $0.number($1) }) {
      out.hours = (hours, try tolerance.tolerance(of: "day_length_hours"))
    }
    out.counts = try fields.optional("step_counts") { try $0.integers($1) }
    if let counts = out.counts, counts.count != input.stepMinutes.count {
      throw CaseFailure.malformed("step_counts has not one entry per step size")
    }
    return out
  }

  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws {
    try run.need(.day)
    let day = run.calculations.day(input.clock.date, input.clock.zone)
    if let (hours, tolerance) = expected.hours {
      run.findings.number(
        "day_length_hours", expected: hours, actual: Double(day.end - day.start) / 3_600_000, tolerance)
    }
    guard let counts = expected.counts else { return }
    try run.need(.steps)
    for (i, count) in counts.enumerated() {
      let steps = run.calculations.steps(day, input.stepMinutes[i])
      run.findings.same("step_counts[\(i)]", expected: .number(Double(count)), actual: .number(Double(steps.count)))
    }
  }
}
