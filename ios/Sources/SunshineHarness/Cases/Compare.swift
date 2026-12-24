import SunshineCore

/// How far a computed value may be from the expected one: what `[tolerance]` says for its field and
/// nothing else (README 2.7).
enum Tolerance: Sendable, Equatable {
  case exact
  case within(Double)
  case between(below: Double, above: Double)
  case percent(Double)

  /// README 2.7: "Every numeric comparison allows a further 10⁻⁹ of the field's unit, for binary
  /// floating point only".
  static let floatingPoint = 1e-9

  /// Whether a value passes. A value that is no number passes nowhere.
  func accepts(_ computed: Double, expected: Double) -> Bool {
    let difference = computed - expected
    switch self {
    case .exact: return abs(difference) <= Self.floatingPoint
    case .within(let t): return abs(difference) <= t + Self.floatingPoint
    case .between(let below, let above):
      return difference >= -below - Self.floatingPoint && difference <= above + Self.floatingPoint
    case .percent(let p): return abs(difference) <= abs(expected) * p / 100 + Self.floatingPoint
    }
  }

  var shown: CaseValue {
    switch self {
    case .exact: .text("exact")
    case .within(let t): .number(t)
    case .between(let below, let above): .fields([("below", .number(below)), ("above", .number(above))])
    case .percent(let p): .fields([("percent", .number(p))])
    }
  }
}

extension FieldReader {
  /// The tolerance that a case gives for a numeric field.
  mutating func tolerance(of field: String) throws -> Tolerance {
    let within = try tolerance(named: field)
    let below = try tolerance(named: "\(field)_below")
    let above = try tolerance(named: "\(field)_above")
    let percent = try tolerance(named: "\(field)_percent")
    guard [within != nil, below != nil || above != nil, percent != nil].filter({ $0 }).count <= 1 else {
      throw CaseFailure.malformed("\(place) gives \(field) two kinds of tolerance")
    }
    if let within { return .within(within) }
    if below != nil || above != nil { return .between(below: below ?? 0, above: above ?? 0) }
    if let percent { return .percent(percent) }
    return .exact
  }

  /// One entry of `[tolerance]`, or nil.
  mutating func tolerance(named name: String) throws -> Double? {
    guard let t = try optional(name, { try $0.number($1) }) else { return nil }
    guard t >= 0 else { throw CaseFailure.malformed("\(place): \(name) is below 0") }
    return t
  }
}

/// A value of `[expected]` that failed, as the test report lists it.
struct ValueFailure: Sendable, Equatable {
  var field: String
  var expected: CaseValue
  var actual: CaseValue
  var tolerance: CaseValue
}

/// What the comparison of one case found.
struct Findings: Sendable, Equatable {
  private(set) var failures: [ValueFailure] = []

  mutating func add(_ field: String, expected: CaseValue, actual: CaseValue, tolerance: CaseValue = .text("exact")) {
    failures.append(ValueFailure(field: field, expected: expected, actual: actual, tolerance: tolerance))
  }

  /// A number; nil where there is none.
  mutating func number(_ field: String, expected: Double, actual: Double?, _ tolerance: Tolerance) {
    if let actual, tolerance.accepts(actual, expected: expected) { return }
    add(field, expected: .number(expected), actual: actual.map(CaseValue.number) ?? .none, tolerance: tolerance.shown)
  }

  /// An azimuth: the difference is taken around the circle.
  mutating func azimuth(_ field: String, expected: Double, actual: Double?, _ tolerance: Tolerance) {
    guard let actual, actual.isFinite else { return number(field, expected: expected, actual: actual, tolerance) }
    let turns = ((actual - expected) / 360).rounded()
    if tolerance.accepts(actual - turns * 360, expected: expected) { return }
    add(field, expected: .number(expected), actual: .number(actual), tolerance: tolerance.shown)
  }

  /// A string, a boolean or an integer: exactly equal; strings code point by code point.
  mutating func same(_ field: String, expected: CaseValue, actual: CaseValue) {
    if expected != actual { add(field, expected: expected, actual: actual) }
  }
}

/// How many values each field of `[expected]` holds: one, or one per point, azimuth or time.
enum Shape: Sendable, Equatable {
  case one
  case many(Int)

  var count: Int {
    switch self {
    case .one: 1
    case .many(let n): n
    }
  }

  /// The name of the i-th value in the report.
  func label(_ field: String, _ i: Int) -> String { self == .one ? field : "\(field)[\(i)]" }
}

extension FieldReader {
  /// The values of a field of `[expected]`, one per point; nil when the case does not give it.
  mutating func each<T>(_ name: String, _ shape: Shape, _ what: String, _ element: (TomlValue) throws -> T?) throws
    -> [T]?
  {
    guard has(name) else { return nil }
    if shape == .one {
      guard let x = try element(try value(name)) else {
        throw CaseFailure.malformed("\(place): \(name) must be \(what)")
      }
      return [x]
    }
    let values = try list(name, what, element)
    guard values.count == shape.count else {
      throw CaseFailure.malformed("\(place): \(name) has \(values.count) values for \(shape.count) inputs")
    }
    return values
  }

  mutating func eachNumber(_ name: String, _ shape: Shape) throws -> [Double]? {
    try each(name, shape, "a number", \.number)
  }

  mutating func eachFlag(_ name: String, _ shape: Shape) throws -> [Bool]? {
    try each(name, shape, "true or false") { if case .flag(let b) = $0 { b } else { nil } }
  }

  mutating func eachText(_ name: String, _ shape: Shape) throws -> [String]? {
    try each(name, shape, "a string") { if case .text(let s) = $0 { s } else { nil } }
  }
}

/// The positions of a case (README 2.2): `lat` and `lon`, `lat_dms` and `lon_dms`, or `points`.
struct Positions: Sendable, Equatable {
  var points: [LatLon]
  var shape: Shape

  static func read(_ input: inout FieldReader) throws -> Positions {
    if input.has("points") {
      let points = try input.list("points", "[lat, lon]", FieldReader.position)
      return Positions(points: points, shape: .many(points.count))
    }
    return Positions(points: [try one(&input)], shape: .one)
  }

  static func one(_ input: inout FieldReader) throws -> LatLon {
    if input.has("lat_dms") || input.has("lon_dms") {
      return LatLon(lat: try degrees(&input, "lat_dms"), lon: try degrees(&input, "lon_dms"))
    }
    return LatLon(lat: try input.number("lat"), lon: try input.number("lon"))
  }

  private static func degrees(_ input: inout FieldReader, _ name: String) throws -> Double {
    let parts = try input.numbers(name)
    guard parts.count == 3, parts.allSatisfy({ $0 >= 0 }) else {
      throw CaseFailure.malformed("\(name) must be [degrees, minutes, seconds], none below 0")
    }
    return parts[0] + parts[1] / 60 + parts[2] / 3600
  }
}
