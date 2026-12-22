/// A value of a case file.
enum TomlValue: Sendable, Equatable {
  case text(String)
  case integer(Int)
  case float(Double)
  case flag(Bool)
  case list([TomlValue])
  case table(TomlTable)
}

/// A table of a case file: its fields in the order written.
struct TomlTable: Sendable, Equatable {
  var fields: [(name: String, value: TomlValue)] = []

  subscript(_ name: String) -> TomlValue? { fields.first { $0.name == name }?.value }

  static func == (a: TomlTable, b: TomlTable) -> Bool {
    a.fields.elementsEqual(b.fields) { $0.name == $1.name && $0.value == $1.value }
  }
}

struct TomlFailure: Error, Equatable, CustomStringConvertible {
  var line: Int
  var what: String

  var description: String { "line \(line): \(what)" }
}

/// Reads the part of TOML 1.0 that `spec/cases/README.md` uses: comments, `[table]` and
/// `[table.sub]` headers, bare keys, basic strings, decimal integers and floats, booleans, arrays
/// (over several lines, with a comma after the last element) and inline tables on one line.
/// Anything else fails: a case that is read wrongly would prove nothing.
struct TomlReader {
  private let text: [Unicode.Scalar]
  private var at = 0
  private var line = 1

  static func read(_ text: String) throws(TomlFailure) -> TomlTable {
    var reader = TomlReader(text: Array(text.unicodeScalars))
    return try reader.document()
  }

  private init(text: [Unicode.Scalar]) {
    self.text = text
  }

  private func failure(_ what: String) -> TomlFailure { TomlFailure(line: line, what: what) }
  private var next: Unicode.Scalar? { at < text.count ? text[at] : nil }

  private mutating func skip(_ scalar: Unicode.Scalar) -> Bool {
    guard next == scalar else { return false }
    if scalar == "\n" { line += 1 }
    at += 1
    return true
  }

  private mutating func expect(_ scalar: Unicode.Scalar) throws(TomlFailure) {
    guard skip(scalar) else { throw failure("expected \(shown(scalar)), found \(shown(next))") }
  }

  private func shown(_ scalar: Unicode.Scalar?) -> String {
    guard let scalar else { return "the end of the file" }
    return scalar == "\n" ? "the end of the line" : "`\(scalar)`"
  }

  private mutating func skipSpaces() {
    while let c = next, c == " " || c == "\t" { at += 1 }
  }

  /// A comment up to the end of its line, which stays.
  private mutating func skipComment() throws(TomlFailure) {
    guard skip("#") else { return }
    while let c = next, c != "\n" {
      if (c.value < 0x20 && c != "\t") || c.value == 0x7F { throw failure("a control character in a comment") }
      at += 1
    }
  }

  /// Spaces, comments and line ends, as they may stand between the elements of an array.
  private mutating func skipLines() throws(TomlFailure) {
    repeat {
      skipSpaces()
      try skipComment()
    } while skip("\n")
  }

  private mutating func endOfLine() throws(TomlFailure) {
    skipSpaces()
    try skipComment()
    if next != nil { try expect("\n") }
  }

  private mutating func document() throws(TomlFailure) -> TomlTable {
    var root = TomlTable()
    var path: [String] = []
    var headers: Set<[String]> = []
    while true {
      try skipLines()
      guard next != nil else { return root }
      if skip("[") {
        if next == "[" { throw failure("an array of tables is not part of a case file") }
        path = []
        repeat {
          skipSpaces()
          path.append(try key())
          skipSpaces()
        } while skip(".")
        try expect("]")
        guard headers.insert(path).inserted else { throw failure("[\(path.joined(separator: "."))] stands twice") }
        if value(in: root, at: path[...]) == nil { try set(.table(TomlTable()), in: &root, at: path[...]) }
      } else {
        let name = try key()
        skipSpaces()
        if next == "." { throw failure("a dotted key is not part of a case file") }
        try expect("=")
        skipSpaces()
        try set(try value(), in: &root, at: path + [name])
      }
      try endOfLine()
    }
  }

  private func value(in table: TomlTable, at path: ArraySlice<String>) -> TomlValue? {
    guard let first = path.first, let found = table[first] else { return nil }
    if path.count == 1 { return found }
    guard case .table(let inner) = found else { return nil }
    return value(in: inner, at: path.dropFirst())
  }

  private func set<Path: Collection>(_ value: TomlValue, in table: inout TomlTable, at path: Path) throws(TomlFailure)
  where Path.Element == String {
    guard let name = path.first else { return }
    let index = table.fields.firstIndex { $0.name == name }
    if path.count == 1 {
      guard index == nil else { throw failure("`\(name)` stands twice") }
      table.fields.append((name, value))
      return
    }
    var inner = TomlTable()
    if let index {
      guard case .table(let found) = table.fields[index].value else { throw failure("`\(name)` is no table") }
      inner = found
    }
    try set(value, in: &inner, at: Array(path.dropFirst()))
    if let index { table.fields[index].value = .table(inner) } else { table.fields.append((name, .table(inner))) }
  }

  private mutating func key() throws(TomlFailure) -> String {
    let start = at
    while let c = next, c.isASCII, c.properties.isAlphabetic || ("0"..."9").contains(c) || c == "_" || c == "-" {
      at += 1
    }
    guard at > start else { throw failure("expected a key, found \(shown(next))") }
    return string(start..<at)
  }

  private func string(_ range: Range<Int>) -> String {
    String(String.UnicodeScalarView(text[range]))
  }

  private mutating func value() throws(TomlFailure) -> TomlValue {
    switch next {
    case "\"": return .text(try basicString())
    case "[": return .list(try list())
    case "{": return .table(try inlineTable())
    default: return try bareValue()
    }
  }

  private mutating func basicString() throws(TomlFailure) -> String {
    try expect("\"")
    var out = String.UnicodeScalarView()
    while true {
      guard let c = next, c != "\n" else { throw failure("a string does not end on its line") }
      at += 1
      switch c {
      case "\"":
        // `""` followed by `"` would be a string over several lines.
        if out.isEmpty && next == "\"" { throw failure("a string over several lines is not part of a case file") }
        return String(out)
      case "\\": out.append(try escape())
      default:
        if (c.value < 0x20 && c != "\t") || c.value == 0x7F { throw failure("a control character in a string") }
        out.append(c)
      }
    }
  }

  private mutating func escape() throws(TomlFailure) -> Unicode.Scalar {
    guard let c = next else { throw failure("a string does not end") }
    at += 1
    switch c {
    case "\"", "\\": return c
    case "n": return "\n"
    case "t": return "\t"
    case "r": return "\r"
    case "b": return "\u{8}"
    case "f": return "\u{C}"
    case "u", "U":
      let length = c == "u" ? 4 : 8
      let digits = at + length <= text.count ? string(at..<at + length) : ""
      guard digits.unicodeScalars.count == length, digits.allSatisfy(\.isHexDigit),
        let code = UInt32(digits, radix: 16),
        let scalar = Unicode.Scalar(code)
      else { throw failure("a `\\\(c)` without its \(length) hexadecimal digits") }
      at += length
      return scalar
    default: throw failure("`\\\(c)` is no escape")
    }
  }

  private mutating func list() throws(TomlFailure) -> [TomlValue] {
    try expect("[")
    var out: [TomlValue] = []
    while true {
      try skipLines()
      if skip("]") { return out }
      out.append(try value())
      try skipLines()
      if skip("]") { return out }
      try expect(",")
    }
  }

  private mutating func inlineTable() throws(TomlFailure) -> TomlTable {
    try expect("{")
    var out = TomlTable()
    skipSpaces()
    if skip("}") { return out }
    while true {
      skipSpaces()
      let name = try key()
      skipSpaces()
      try expect("=")
      skipSpaces()
      try set(try value(), in: &out, at: [name])
      skipSpaces()
      if skip("}") { return out }
      try expect(",")
    }
  }

  /// `true`, `false`, an integer or a float. Dates, other bases, `inf` and `nan` fail.
  private mutating func bareValue() throws(TomlFailure) -> TomlValue {
    let start = at
    while let c = next, c != ",", c != "]", c != "}", c != "#", c != "\n", c != " ", c != "\t" { at += 1 }
    let word = string(start..<at)
    if word == "true" { return .flag(true) }
    if word == "false" { return .flag(false) }
    if word.wholeMatch(of: /[+-]?(0|[1-9][0-9]*)/) != nil, let number = Int(word) { return .integer(number) }
    if word.wholeMatch(of: /[+-]?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/) != nil, let number = Double(word),
      number.isFinite
    {
      return .float(number)
    }
    throw failure(word.isEmpty ? "expected a value, found \(shown(next))" : "`\(word)` is no value of a case file")
  }
}
