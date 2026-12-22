import Foundation

// What the text checks of STEPS 6.10 compare: a text with placeholders (103, 104), and addresses as
// the URL standard writes them (111). Package 11. Trust-critical (QA-8).

/// A text whose placeholders `<name>` stand for values.
struct TextPattern: Sendable {
  enum Part: Hashable, Sendable {
    case literal([Character])
    case placeholder(String)
  }
  let parts: [Part]

  init(_ written: String) {
    var parts: [Part] = []
    var rest = written[...]
    while let m = rest.firstMatch(of: /<([^<>]+)>/) {
      let before = rest[..<m.range.lowerBound]
      if !before.isEmpty { parts.append(.literal(Array(before))) }
      parts.append(.placeholder(String(m.1)))
      rest = rest[m.range.upperBound...]
    }
    if !rest.isEmpty { parts.append(.literal(Array(rest))) }
    self.parts = parts
  }

  var names: Set<String> {
    Set(parts.compactMap { if case .placeholder(let name) = $0 { name } else { nil } })
  }

  /// The placeholders' texts in order, in the first reading of the whole text in which `accepts`
  /// takes every one of them; nil when there is no such reading. No placeholder is empty. The literal
  /// parts are compared code point by code point (STEPS 3.8).
  func reading(of text: String, accepts: (String, String) -> Bool = { _, _ in true }) -> [(name: String, text: String)]?
  {
    let text = Array(text)
    /// From where the parts from the i-th one on have no reading.
    var failed: Set<[Int]> = []
    func read(_ i: Int, _ at: Int) -> [(name: String, text: String)]? {
      guard i < parts.count else { return at == text.count ? [] : nil }
      guard !failed.contains([i, at]) else { return nil }
      switch parts[i] {
      case .literal(let literal):
        let end = at + literal.count
        if end <= text.count, text[at..<end].elementsEqual(literal, by: { $0.isExactly($1) }),
          let rest = read(i + 1, end)
        {
          return rest
        }
      case .placeholder(let name):
        for end in stride(from: at + 1, through: text.count, by: 1) {
          let found = String(text[at..<end])
          if accepts(name, found), let rest = read(i + 1, end) { return [(name, found)] + rest }
        }
      }
      failed.insert([i, at])
      return nil
    }
    return read(0, 0)
  }
}

extension Character {
  fileprivate func isExactly(_ other: Character) -> Bool { unicodeScalars.elementsEqual(other.unicodeScalars) }
}

/// Texts are equal code point by code point (STEPS 3.8); Swift's own `==` takes two ways to write one
/// letter for the same.
func isSameText(_ a: String, _ b: String) -> Bool { a.unicodeScalars.elementsEqual(b.unicodeScalars) }

/// What a row of step 103's table asks of its placeholder.
struct PlaceholderCheck: Sendable {
  private enum Value: Sendable {
    case anyTime, anyNumber, anyWhole, anyDuration, anyText
    case atLeast(Double)
    case atMost(Double)
    /// Minutes after midnight, and how many the text may differ.
    case time(Double, Double)
    case number(Double, Double)
    case exactly(String)
  }
  private let value: Value

  init(value: String, tolerance: String) throws {
    let named: [String: Value] = [
      "any time": .anyTime, "any number": .anyNumber, "any whole number": .anyWhole, "any duration": .anyDuration,
      "any text": .anyText,
    ]
    if tolerance.isEmpty {
      if let m = value.wholeMatch(of: /at (least|most) (\S+)/) {
        let bound = try StepValues.number(m.2)
        self.value = m.1 == "least" ? .atLeast(bound) : .atMost(bound)
      } else {
        self.value = named[value] ?? .exactly(value)
      }
      return
    }
    guard let m = tolerance.wholeMatch(of: /±([\d.]+)( min| %)?/) else {
      throw StepError("no tolerance of step 103: \(tolerance)")
    }
    let by = try StepValues.number(m.1)
    if let minutes = Self.minutes(value) {
      guard m.2 == " min" else { throw StepError("the time \(value) has a tolerance in min, not \(tolerance)") }
      self.value = .time(minutes, by)
    } else {
      guard named[value] == nil, m.2 != " min" else { throw StepError("`\(value)` takes no tolerance \(tolerance)") }
      let expected = try StepValues.number(value)
      self.value = .number(expected, m.2 == nil ? by : abs(expected) * by / 100)
    }
  }

  func accepts(_ found: String) -> Bool {
    switch value {
    case .anyTime: return Self.minutes(found) != nil
    case .anyNumber: return Self.number(found) != nil
    case .anyWhole: return found.wholeMatch(of: /[-−]?\d+/) != nil
    // As the app writes them: `8 h 25 min`, `36 min`, `0.4 ms`, `7 days`.
    case .anyDuration:
      let unit = "[0-9]+(\\.[0-9]+)? ?(ms|s|min|h|days?)"
      return (try? Regex("\(unit)( \(unit))*").wholeMatch(in: found)) != nil
    case .anyText: return true
    case .atLeast(let bound): return Self.number(found).map { $0 >= bound } ?? false
    case .atMost(let bound): return Self.number(found).map { $0 <= bound } ?? false
    case .time(let expected, let by):
      guard let minutes = Self.minutes(found) else { return false }
      let apart = abs(minutes - expected)
      // Around midnight, 23:59 and 00:01 are 2 min apart.
      return min(apart, 1440 - apart) <= by
    // The tolerance's end is included, also where a decimal has no exact binary form.
    case .number(let expected, let by): return Self.number(found).map { abs($0 - expected) <= by + 1e-9 } ?? false
    case .exactly(let text): return isSameText(found, text)
    }
  }

  /// Whether the text has the form of such a value, whatever its size: for the message.
  func hasForm(_ found: String) -> Bool {
    switch value {
    case .time: Self.minutes(found) != nil
    case .number, .atLeast, .atMost: Self.number(found) != nil
    case .exactly(let text):
      if Self.minutes(text) != nil {
        Self.minutes(found) != nil
      } else {
        Self.number(text) == nil || Self.number(found) != nil
      }
    default: accepts(found)
    }
  }

  private static func minutes(_ s: String) -> Double? {
    guard s.wholeMatch(of: /(?:[01]\d|2[0-3]):[0-5]\d/) != nil else { return nil }
    let parts = s.split(separator: ":").compactMap { Double($0) }
    return parts[0] * 60 + parts[1]
  }

  private static func number(_ s: String) -> Double? {
    s.wholeMatch(of: /[-−]?\d+(?:\.\d+)?/) == nil ? nil : try? StepValues.number(s)
  }
}

/// An address as the URL standard (WHATWG) writes it out after parsing, for `http` and `https`: scheme
/// and host in lower case, no default port, a path without `.` and `..` and never empty, and what an
/// address cannot hold percent-encoded. An address of another scheme stays as it is.
enum WebAddress {
  static func isSame(_ a: String, _ b: String) -> Bool { isSameText(written(a), written(b)) }

  static func written(_ address: String) -> String {
    let text = address.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let m = text.wholeMatch(of: /([A-Za-z]+):[\/\\]{2}([^\/\\?#]*)([^?#]*)(\?[^#]*)?(#.*)?/) else { return text }
    let scheme = m.1.lowercased()
    guard scheme == "http" || scheme == "https" else { return text }
    let at = m.2.lastIndex(of: "@")
    let user = at.map { String(m.2[...$0]) } ?? ""
    var host = String(at.map { m.2[m.2.index(after: $0)...] } ?? m.2).lowercased()
    if let port = host.firstMatch(of: /:(\d*)$/) {
      let number = Int(port.1)
      host.removeSubrange(port.range)
      if let number, number != (scheme == "http" ? 80 : 443) { host += ":\(number)" }
    }
    let query = m.4.map { encoded(String($0), " \"<>'") } ?? ""
    let fragment = m.5.map { encoded(String($0), " \"<>`") } ?? ""
    return "\(scheme)://\(user)\(host)\(path(String(m.3)))\(query)\(fragment)"
  }

  private static func path(_ path: String) -> String {
    var kept: [String] = []
    let parts = path.replacing("\\", with: "/").split(separator: "/", omittingEmptySubsequences: false).dropFirst()
    for (i, part) in parts.enumerated() {
      let isLast = i == parts.count - 1
      switch part.lowercased().replacing("%2e", with: ".") {
      case ".": if isLast { kept.append("") }
      case "..":
        kept = Array(kept.dropLast())
        if isLast { kept.append("") }
      default: kept.append(encoded(String(part), " \"<>`{}^"))
      }
    }
    return "/" + kept.joined(separator: "/")
  }

  private static func encoded(_ s: String, _ characters: String) -> String {
    let not = Set(characters.utf8)
    return s.utf8.map { b in
      b < 0x20 || b > 0x7e || not.contains(b) ? String(format: "%%%02X", b) : String(UnicodeScalar(b))
    }.joined()
  }
}
