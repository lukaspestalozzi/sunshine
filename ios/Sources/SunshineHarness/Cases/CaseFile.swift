import Foundation
import SunshineCore

/// Why a case fails without a comparison of its own (`spec/cases/README.md` 2.8).
enum CaseFailure: Error, Equatable, CustomStringConvertible {
  /// The case cannot be read as the README says.
  case malformed(String)
  /// A function of `SunshineCore` that the case needs is still a stub.
  case noCalculation([String])

  var description: String {
    switch self {
    case .malformed(let what): "malformed case: \(what)"
    case .noCalculation(let functions): "no calculation: \(functions.joined(separator: ", "))"
    }
  }
}

/// A `case.toml`, with its tables still as they were written.
struct CaseFile: Sendable {
  /// The case's folder: its name in the test report.
  var name: String
  var rules: [String]
  var kind: String
  var dem: [String]
  /// The platforms, or nil: all three.
  var platforms: [String]?
  var input: TomlTable
  var expected: TomlTable
  var tolerance: TomlTable

  init(name: String, text: String) throws {
    let table: TomlTable
    do { table = try TomlReader.read(text) } catch { throw CaseFailure.malformed("\(error)") }
    var reader = FieldReader(table, "the case")
    self.name = name
    _ = try reader.text("ref")
    _ = try reader.text("description")
    rules = try reader.texts("rules")
    kind = try reader.text("kind")
    dem = try reader.texts("dem")
    platforms = try reader.has("platforms") ? reader.texts("platforms") : nil
    input = try reader.table("input")
    expected = try reader.table("expected")
    tolerance = try reader.table("tolerance")
    try reader.finish()
    if let platforms, platforms.isEmpty || !platforms.allSatisfy({ ["android", "ios", "web"].contains($0) }) {
      throw CaseFailure.malformed("platforms names something else than \"android\", \"ios\" and \"web\"")
    }
    if expected.fields.isEmpty { throw CaseFailure.malformed("[expected] is empty") }
  }
}

/// Reads the fields of a table one by one, each with its type, and then says which ones nobody
/// read: a field that the kind does not define fails the case (README 2.7, 2.8).
struct FieldReader {
  let table: TomlTable
  /// How messages name the table.
  let place: String
  private var read: Set<String> = []

  init(_ table: TomlTable, _ place: String) {
    self.table = table
    self.place = place
  }

  func has(_ name: String) -> Bool { table[name] != nil }

  /// Fails when the table holds a field that was not read.
  func finish() throws {
    let unknown = table.fields.map(\.name).filter { !read.contains($0) }
    if !unknown.isEmpty {
      throw CaseFailure.malformed("\(place) has the unknown field \(unknown.joined(separator: ", "))")
    }
  }

  private func wrong(_ name: String, _ wanted: String) -> CaseFailure {
    .malformed("\(place): \(name) must be \(wanted)")
  }

  mutating func value(_ name: String) throws -> TomlValue {
    read.insert(name)
    guard let value = table[name] else { throw CaseFailure.malformed("\(place) has no \(name)") }
    return value
  }

  mutating func text(_ name: String) throws -> String {
    guard case .text(let s) = try value(name) else { throw wrong(name, "a string") }
    return s
  }

  mutating func texts(_ name: String) throws -> [String] {
    try list(name, "strings") { if case .text(let s) = $0 { s } else { nil } }
  }

  mutating func number(_ name: String) throws -> Double {
    guard let x = try value(name).number else { throw wrong(name, "a number") }
    return x
  }

  mutating func numbers(_ name: String) throws -> [Double] { try list(name, "numbers", \.number) }

  mutating func integer(_ name: String) throws -> Int {
    guard case .integer(let n) = try value(name) else { throw wrong(name, "an integer") }
    return n
  }

  mutating func integers(_ name: String) throws -> [Int] {
    try list(name, "integers") { if case .integer(let n) = $0 { n } else { nil } }
  }

  mutating func flag(_ name: String) throws -> Bool {
    guard case .flag(let b) = try value(name) else { throw wrong(name, "true or false") }
    return b
  }

  mutating func table(_ name: String) throws -> TomlTable {
    guard case .table(let table) = try value(name) else { throw wrong(name, "a table") }
    return table
  }

  mutating func list<T>(_ name: String, _ what: String, _ element: (TomlValue) throws -> T?) throws -> [T] {
    guard case .list(let values) = try value(name) else { throw wrong(name, "an array of \(what)") }
    return try values.map {
      guard let x = try element($0) else { throw wrong(name, "an array of \(what)") }
      return x
    }
  }

  /// A field that may be missing.
  mutating func optional<T>(_ name: String, _ get: (inout FieldReader, String) throws -> T) throws -> T? {
    has(name) ? try get(&self, name) : nil
  }

  /// A position `[lat, lon]`.
  static func position(_ value: TomlValue) -> LatLon? {
    guard case .list(let values) = value, values.count == 2, let lat = values[0].number, let lon = values[1].number
    else { return nil }
    return LatLon(lat: lat, lon: lon)
  }
}

extension TomlValue {
  /// An integer or a float as a number.
  var number: Double? {
    switch self {
    case .integer(let n): Double(n)
    case .float(let x): x
    default: nil
    }
  }
}
