import SunshineCore

/// README 3.11: the scale of the map at the centre of a view (EARTH-4).
enum MapScaleKind: CaseKind {
  static let name = "map-scale"

  struct Input: Sendable {
    var centre: LatLon
    var zoom: Double
    var width: Double
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let input = Input(
      centre: try Positions.one(&fields), zoom: try fields.number("zoom"), width: try fields.number("width_pt"))
    _ = try fields.number("height_pt")
    return input
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> [Wanted] {
    try Wanted.read(["m_per_pt", "width_km"], .one, &fields, &tolerance)
  }

  static func check(_ input: Input, _ expected: [Wanted], _ run: inout CaseRun) throws {
    try run.need(.groundMetresPerPt)
    let scale = run.calculations.groundMetresPerPt(input.centre.lat, input.zoom)
    for wanted in expected {
      let actual = wanted.field == "m_per_pt" ? scale : input.width * scale / 1000
      run.findings.number(wanted.field, expected: wanted.values[0], actual: actual, wanted.tolerance)
    }
  }
}

/// A numeric field of `[expected]` with its values, one per point, and its tolerance.
struct Wanted: Sendable {
  var field: String
  var values: [Double]
  var tolerance: Tolerance

  /// Those of the fields that the case gives.
  static func read(_ names: [String], _ shape: Shape, _ fields: inout FieldReader, _ tolerance: inout FieldReader)
    throws
    -> [Wanted]
  {
    var out: [Wanted] = []
    for name in names {
      guard let values = try fields.eachNumber(name, shape) else { continue }
      out.append(Wanted(field: name, values: values, tolerance: try tolerance.tolerance(of: name)))
    }
    return out
  }
}

/// README 3.12: WGS84 to the Swiss grid, and its area of use (EARTH-5).
enum WGS84ToLV95Kind: CaseKind {
  static let name = "wgs84-to-lv95"

  struct Expected: Sendable {
    var numbers: [Wanted]
    var defined: [Bool]?
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Positions { try .read(&fields) }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Positions) throws
    -> Expected
  {
    Expected(
      numbers: try Wanted.read(["e_m", "n_m"], input.shape, &fields, &tolerance),
      defined: try fields.eachFlag("defined", input.shape))
  }

  static func check(_ input: Positions, _ expected: Expected, _ run: inout CaseRun) throws {
    let core = run.calculations
    if !expected.numbers.isEmpty { try run.need(.wgs84ToLV95) }
    if expected.defined != nil { try run.need(.isInLV95Area) }
    for wanted in expected.numbers {
      for (i, value) in wanted.values.enumerated() {
        let grid = core.wgs84ToLV95(input.points[i])
        let actual = wanted.field == "e_m" ? grid.east : grid.north
        run.findings.number(input.shape.label(wanted.field, i), expected: value, actual: actual, wanted.tolerance)
      }
    }
    for (i, defined) in (expected.defined ?? []).enumerated() {
      let actual = core.isInLV95Area(input.points[i])
      run.findings.same(input.shape.label("defined", i), expected: .flag(defined), actual: .flag(actual))
    }
  }
}

/// README 3.13: the Swiss grid to WGS84 (EARTH-5, FIND-6).
enum LV95ToWGS84Kind: CaseKind {
  static let name = "lv95-to-wgs84"

  struct Input: Sendable {
    var east: Double
    var north: Double
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    Input(east: try fields.number("e_m"), north: try fields.number("n_m"))
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> [Wanted] {
    try Wanted.read(["lat", "lon"], .one, &fields, &tolerance)
  }

  static func check(_ input: Input, _ expected: [Wanted], _ run: inout CaseRun) throws {
    try run.need(.lv95ToWGS84)
    let p = run.calculations.lv95ToWGS84(input.east, input.north)
    for wanted in expected {
      let actual = wanted.field == "lat" ? p.lat : p.lon
      run.findings.number(wanted.field, expected: wanted.values[0], actual: actual, wanted.tolerance)
    }
  }
}

/// README 3.14: a position as the app writes it in one of the formats of EARTH-5.
enum CoordinateTextKind: CaseKind {
  static let name = "coordinate-text"

  struct Input: Sendable {
    var place: LatLon
    var format: CoordinateFormat
  }

  /// The names of the setting `Coordinates` in the cases.
  static let formats: [String: CoordinateFormat] = [
    "Decimal": .decimal, "Degrees, minutes, seconds": .dms, "Swiss grid LV95": .lv95,
  ]

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let place = try Positions.one(&fields)
    let name = try fields.text("format")
    guard let format = formats[name] else { throw CaseFailure.malformed("`\(name)` is no coordinate format") }
    return Input(place: place, format: format)
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> String {
    try fields.text("text")
  }

  static func check(_ input: Input, _ expected: String, _ run: inout CaseRun) throws {
    try run.need(.coordinatesText)
    let actual = run.calculations.coordinatesText(input.place, input.format)
    run.findings.same("text", expected: .text(expected), actual: .text(actual))
  }
}

/// README 3.15: search texts that are coordinates (FIND-6).
enum CoordinateSearchKind: CaseKind {
  static let name = "coordinate-search"

  struct Expected: Sendable {
    var positions: [LatLon]?
    var tolerance: Tolerance
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> [String] { try fields.texts("texts") }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: [String]) throws
    -> Expected
  {
    Expected(
      positions: try fields.each("positions", .many(input.count), "[lat, lon]", FieldReader.position),
      tolerance: try tolerance.tolerance(of: "positions"))
  }

  static func check(_ input: [String], _ expected: Expected, _ run: inout CaseRun) throws {
    try run.need(.parseCoordinates)
    for (i, wanted) in (expected.positions ?? []).enumerated() {
      let found = run.calculations.parseCoordinates(input[i])?.position
      let near =
        found.map {
          expected.tolerance.accepts($0.lat, expected: wanted.lat)
            && expected.tolerance.accepts($0.lon, expected: wanted.lon)
        } ?? false
      if !near {
        run.findings.add(
          "positions[\(i)]", expected: .list([.number(wanted.lat), .number(wanted.lon)]),
          actual: found.map { .list([.number($0.lat), .number($0.lon)]) } ?? .text("no coordinates"),
          tolerance: expected.tolerance.shown)
      }
    }
  }
}

/// README 3.16: the great-circle distance of EARTH-6.
enum DistanceKind: CaseKind {
  static let name = "distance"

  struct Input: Sendable {
    var from: LatLon
    var to: [LatLon]
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    guard let from = FieldReader.position(try fields.value("from")) else {
      throw CaseFailure.malformed("from must be [lat, lon]")
    }
    return Input(from: from, to: try fields.list("to", "[lat, lon]", FieldReader.position))
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> [Wanted] {
    try Wanted.read(["distances_m"], .many(input.to.count), &fields, &tolerance)
  }

  static func check(_ input: Input, _ expected: [Wanted], _ run: inout CaseRun) throws {
    try run.need(.distanceMetres)
    for wanted in expected {
      for (i, value) in wanted.values.enumerated() {
        let actual = run.calculations.distanceMetres(input.from, input.to[i])
        run.findings.number("distances_m[\(i)]", expected: value, actual: actual, wanted.tolerance)
      }
    }
  }
}
