/// A step pattern of STEPS 3.1: literal text, `{type}` parameters, `a/b` alternative words and
/// `( … )` optional parts. A text matches when the whole of it can be read as the pattern; the
/// matcher tries every reading. The grammar is that of `tools/spec/lib/pattern.mjs`.
struct Pattern: Sendable {
  indirect enum Node: Sendable {
    case literal([Character])
    case words([[Character]])
    case optional([Node])
    case parameter(String)
  }

  let source: String
  let nodes: [Node]
  /// The names of the parameters in order, those of optional parts included.
  let parameters: [String]

  struct Malformed: Error { var pattern: String }

  init(_ source: String) throws {
    self.source = source
    var rest = Substring(source)
    nodes = try Self.parse(&rest, isInner: false, source)
    parameters = Self.names(nodes)
  }

  private static func parse(_ rest: inout Substring, isInner: Bool, _ source: String) throws -> [Node] {
    var nodes: [Node] = []
    var literal = ""
    func flush() {
      nodes += split(literal)
      literal = ""
    }
    while let c = rest.first {
      switch c {
      case "{":
        guard let end = rest.firstIndex(of: "}") else { throw Malformed(pattern: source) }
        flush()
        nodes.append(.parameter(String(rest[rest.index(after: rest.startIndex)..<end])))
        rest = rest[rest.index(after: end)...]
      case "(":
        flush()
        rest.removeFirst()
        nodes.append(.optional(try parse(&rest, isInner: true, source)))
        guard rest.first == ")" else { throw Malformed(pattern: source) }
        rest.removeFirst()
      case ")":
        guard isInner else { throw Malformed(pattern: source) }
        flush()
        return nodes
      default:
        literal.append(c)
        rest.removeFirst()
      }
    }
    flush()
    guard !isInner else { throw Malformed(pattern: source) }
    return nodes
  }

  /// Takes the alternative words, such as `is/are`, out of a literal.
  private static func split(_ text: String) -> [Node] {
    var nodes: [Node] = []
    var plain: [Character] = []
    var word: [Character] = []
    func endWord() {
      let parts = word.split(separator: "/", omittingEmptySubsequences: false).map(Array.init)
      if parts.count > 1, parts.allSatisfy({ !$0.isEmpty }) {
        if !plain.isEmpty { nodes.append(.literal(plain)) }
        plain = []
        nodes.append(.words(parts))
      } else {
        plain += word
      }
      word = []
    }
    for c in text {
      if c.isWhitespace || c == "," {
        endWord()
        plain.append(c)
      } else {
        word.append(c)
      }
    }
    endWord()
    if !plain.isEmpty { nodes.append(.literal(plain)) }
    return nodes
  }

  private static func names(_ nodes: [Node]) -> [String] {
    nodes.flatMap { node in
      switch node {
      case .parameter(let name): [name]
      case .optional(let inner): names(inner)
      default: [String]()
      }
    }
  }

  // MARK: Matching

  /// What a reading took: every parameter of the pattern in order, nil where its optional part is
  /// absent; the chosen words in order; whether each optional part is there.
  struct Reading: Hashable, Sendable {
    var parameters: [String?] = []
    var words: [String] = []
    var parts: [Bool] = []
  }

  /// Every distinct reading of the whole text.
  func readings(of text: String) -> [Reading] {
    let characters = Array(text)
    if case .literal(let start)? = nodes.first, !characters.starts(with: start) { return [] }
    let found = Self.match(nodes[...], characters, 0, Reading()).filter { $0.0 == characters.count }.map(\.1)
    var distinct: [Reading] = []
    for reading in found where !distinct.contains(reading) { distinct.append(reading) }
    return distinct
  }

  private static func match(
    _ nodes: ArraySlice<Node>, _ text: [Character], _ start: Int, _ so: Reading
  ) -> [(Int, Reading)] {
    var states = [(start, so)]
    for node in nodes {
      var next: [(Int, Reading)] = []
      for (position, reading) in states {
        switch node {
        case .literal(let literal):
          if text.hasAt(position, literal) { next.append((position + literal.count, reading)) }
        case .words(let words):
          for word in words where text.hasAt(position, word) {
            var longer = reading
            longer.words.append(String(word))
            next.append((position + word.count, longer))
          }
        case .parameter(let name):
          for end in StepTypes.ends(name, text, position) where end > position {
            var longer = reading
            longer.parameters.append(String(text[position..<end]))
            next.append((end, longer))
          }
        case .optional(let inner):
          var without = reading
          without.parts.append(false)
          without.parameters += names(inner).map { _ in nil }
          next.append((position, without))
          var with = reading
          with.parts.append(true)
          next += match(inner[...], text, position, with).filter { $0.0 > position }
        }
      }
      states = next
      if states.isEmpty { break }
    }
    return states
  }
}

extension [Character] {
  func hasAt(_ position: Int, _ literal: [Character]) -> Bool {
    guard position + literal.count <= count else { return false }
    for i in literal.indices where self[position + i] != literal[i] { return false }
    return true
  }
}
