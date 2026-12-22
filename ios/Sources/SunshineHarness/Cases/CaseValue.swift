import Foundation

/// A value as the test report shows it (`docs/test-report.md`): any JSON value.
enum CaseValue: Sendable, Equatable {
  /// A value that could not be computed.
  case none
  case number(Double)
  case text(String)
  case flag(Bool)
  case list([CaseValue])
  case fields([(name: String, value: CaseValue)])

  static func == (a: CaseValue, b: CaseValue) -> Bool {
    switch (a, b) {
    case (.none, .none): true
    case (.number(let x), .number(let y)): x == y
    case (.text(let x), .text(let y)): x.unicodeScalars.elementsEqual(y.unicodeScalars)
    case (.flag(let x), .flag(let y)): x == y
    case (.list(let x), .list(let y)): x == y
    case (.fields(let x), .fields(let y)): x.elementsEqual(y) { $0.name == $1.name && $0.value == $1.value }
    default: false
    }
  }

  init(_ toml: TomlValue) {
    switch toml {
    case .text(let s): self = .text(s)
    case .integer(let n): self = .number(Double(n))
    case .float(let x): self = .number(x)
    case .flag(let b): self = .flag(b)
    case .list(let values): self = .list(values.map(CaseValue.init))
    case .table(let table): self = .fields(table.fields.map { ($0.name, CaseValue($0.value)) })
    }
  }

  /// The value for `JSONSerialization`. JSON has no infinity and no NaN: they are written as text.
  var json: Any {
    switch self {
    case .none: NSNull()
    case .number(let x):
      if !x.isFinite {
        "\(x)"
      } else if x == x.rounded(), abs(x) < 1e15 {
        NSNumber(value: Int64(x))
      } else {
        NSNumber(value: x)
      }
    case .text(let s): s
    case .flag(let b): NSNumber(value: b)
    case .list(let values): values.map(\.json)
    case .fields(let fields): Dictionary(uniqueKeysWithValues: fields.map { ($0.name, $0.value.json) })
    }
  }

  /// One line for a person.
  var shown: String {
    switch self {
    case .none: return "nothing"
    case .number(let x): return x == x.rounded() && abs(x) < 1e15 ? "\(Int64(x))" : "\(x)"
    case .text(let s): return "`\(s)`"
    case .flag(let b): return "\(b)"
    case .list(let values): return "[\(values.map(\.shown).joined(separator: ", "))]"
    case .fields(let fields): return "{\(fields.map { "\($0.name) = \($0.value.shown)" }.joined(separator: ", "))}"
    }
  }
}
