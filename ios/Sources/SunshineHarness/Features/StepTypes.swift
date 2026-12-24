import Foundation
import SunshineCore

/// Where a value of a type of STEPS 3.2 or 3.3 that begins at a position of a step's text can end.
/// The generated scenarios have passed `tools/spec/lint.mjs`; the reader is as strict as it must be
/// so that a text has one reading.
enum StepTypes {
  private typealias Reader = @Sendable ([Character], Int) -> [Int]

  static func ends(_ type: String, _ text: [Character], _ start: Int) -> [Int] {
    readers[type]?(text, start) ?? []
  }

  static var names: [String] { readers.keys.sorted() }

  // MARK: Parts

  private static func literal(_ s: String) -> Reader {
    let s = Array(s)
    return { t, p in t.hasAt(p, s) ? [p + s.count] : [] }
  }
  private static func any(_ readers: Reader...) -> Reader { any(readers) }
  private static func any(_ readers: [Reader]) -> Reader {
    { t, p in Array(Set(readers.flatMap { $0(t, p) })).sorted() }
  }
  private static func words(_ words: String...) -> Reader { any(words.map { literal($0) }) }
  private static func seq(_ readers: Reader...) -> Reader {
    { t, p in
      var ends = [p]
      for reader in readers { ends = Array(Set(ends.flatMap { reader(t, $0) })).sorted() }
      return ends
    }
  }
  private static func maybe(_ reader: @escaping Reader) -> Reader { { t, p in [p] + reader(t, p) } }
  private static func list(_ item: @escaping Reader, _ separator: String) -> Reader {
    let separator = literal(separator)
    return { t, p in
      var all: Set<Int> = []
      var front = item(t, p)
      while !front.isEmpty {
        front = front.filter { all.insert($0).inserted }
        front = front.flatMap { separator(t, $0) }.flatMap { item(t, $0) }
      }
      return all.sorted()
    }
  }

  private static let digits: @Sendable (Character) -> Bool = { ("0"..."9").contains($0) }
  /// A decimal number; the longest one only.
  private static func number(signed: Bool, whole: Bool = false) -> Reader {
    { t, p in
      var i = p
      if signed, i < t.count, t[i] == "-" || t[i] == "−" { i += 1 }
      let first = i
      while i < t.count, digits(t[i]) { i += 1 }
      guard i > first else { return [] }
      if i + 1 < t.count, t[i] == ".", digits(t[i + 1]) {
        if whole { return [] }
        i += 1
        while i < t.count, digits(t[i]) { i += 1 }
      }
      return [i]
    }
  }
  /// `…` in backticks, whose inside `isGood` accepts.
  private static func quoted(_ isGood: @escaping @Sendable (String) -> Bool = { _ in true }) -> Reader {
    { t, p in
      guard p < t.count, t[p] == "`", let end = t[(p + 1)...].firstIndex(of: "`"), end > p + 1 else { return [] }
      return isGood(String(t[(p + 1)..<end])) ? [end + 1] : []
    }
  }
  /// Characters by a shape: `d` a digit, anything else itself.
  private static func shape(_ shape: String, notBefore: String = "") -> Reader {
    let shape = Array(shape)
    return { t, p in
      guard p + shape.count <= t.count else { return [] }
      for (i, s) in shape.enumerated() where s == "d" ? !digits(t[p + i]) : t[p + i] != s { return [] }
      let end = p + shape.count
      if end < t.count, notBefore.contains(t[end]) || (!notBefore.isEmpty && digits(t[end])) { return [] }
      return [end]
    }
  }

  // MARK: The types

  private static let readers: [String: Reader] = {
    var r: [String: Reader] = [:]
    let n = number(signed: true)
    let positive = number(signed: false)
    let whole = number(signed: false, whole: true)
    let text = quoted()
    r["text"] = text
    r["label"] = text
    r["target"] = text
    r["n"] = n
    r["zoom"] = n
    let distance = seq(n, literal(" "), words("m", "km"))
    r["distance"] = distance
    r["height"] = distance
    r["angle"] = seq(n, literal("°"))
    let duration = seq(positive, literal(" "), words("ms", "s", "min", "h", "day", "days"))
    r["duration"] = duration
    let date = shape("dddd-dd-dd")
    r["date"] = date
    r["clock"] = shape("dd:dd", notBefore: ":")
    let offset = seq(
      literal(" UTC"), maybe(seq(words("+", "-"), whole, maybe(shape(":dd")))))
    let time = seq(any(shape("dd:dd", notBefore: ":"), shape("dd:dd:dd", notBefore: ":")), maybe(offset))
    r["time"] = time
    let datetime = seq(date, literal(" "), time)
    r["datetime"] = datetime
    let server = quoted { Server(rawValue: $0) != nil }
    r["server"] = server
    let key = quoted { TileKey($0) != nil }
    r["key"] = key
    let zooms = any(whole, seq(whole, literal(" and "), whole), seq(whole, literal(" to "), whole))
    r["zooms"] = zooms
    let tileOrSearch = any(
      seq(literal("the "), words("map", "elevation"), literal(" tile "), key), seq(literal("the search "), text))
    let request = seq(
      literal("the "), words("first", "last"), literal(" request "),
      any(seq(literal("to "), server), seq(literal("for "), tileOrSearch)))
    r["request"] = request
    r["instant"] = any(seq(n, literal(" s")), datetime, seq(duration, literal(" after "), request))
    r["zone"] = quoted { TimeZone(identifier: $0) != nil }
    r["sets"] = list(quoted { $0.hasPrefix("T-") }, " and ")
    r["colour"] = { t, p in
      guard p + 7 <= t.count, t[p] == "#", t[(p + 1)..<(p + 7)].allSatisfy(\.isHexDigit) else { return [] }
      return [p + 7]
    }
    let unit = words("pt", "m", "ms", "s", "min", "%", "per channel")
    r["tolerance"] = seq(
      literal("(±"), positive, any(literal(")"), literal("°)"), seq(literal(" "), unit, literal(")"))))
    let several = seq(list(text, ", "), maybe(seq(literal(" and "), text)))
    r["text-list"] = several
    r["target-list"] = several
    let coordinates = seq(
      positive, literal("° "), words("N", "S"), literal(", "), positive, literal("° "), words("E", "W"))
    let position = any([coordinates] + StepValues.places.keys.map { literal($0) })
    r["position"] = position
    r["point"] = any(
      literal("the crosshair"),
      seq(n, literal(" pt "), words("right of", "left of", "above", "below"), literal(" the crosshair")),
      seq(literal("("), n, literal(", "), n, literal(") pt from the crosshair")),
      seq(literal("the map position "), position), seq(literal("the time tape at "), time),
      seq(n, literal(" pt "), words("left", "right"), literal(" of the time tape's needle")),
      seq(literal("the centre of "), text))
    let ofZoom = maybe(seq(literal(" of zoom "), zooms))
    r["requests"] = any(
      seq(literal("every request to "), server), seq(literal("the next request to "), server),
      seq(literal("the next "), whole, literal(" requests to "), server),
      seq(literal("every "), words("map", "elevation"), literal(" tile"), ofZoom),
      seq(literal("the "), words("map", "elevation"), literal(" tile "), key), literal("every search"),
      seq(literal("the search for "), text))
    let requestWord = words("request", "requests")
    r["request-kind"] = any(
      seq(requestWord, literal(" to "), server),
      seq(words("map", "elevation"), literal(" tile "), requestWord, ofZoom), seq(literal("search "), requestWord),
      seq(requestWord, literal(" for "), tileOrSearch),
      seq(literal("different "), words("map", "elevation"), literal(" tiles"), ofZoom))

    // 3.3
    r["count"] = any(literal("no"), seq(words("exactly", "at most", "at least"), literal(" "), whole))
    r["dir"] = words("left", "right", "up", "down")
    r["side"] = words("above", "below", "left of", "right of")
    r["state"] = words("sun", "shade", "night", "unknown", "not computed")
    r["access"] = words(
      "not decided", "precise", "approximate", "precise for this session only", "refused", "refused for good")
    r["answer"] = words(
      "allows precise access", "allows approximate access", "allows access once", "refuses", "refuses for good",
      "closes the prompt without deciding")
    r["accuracy"] = seq(literal("with an accuracy of "), distance)
    r["setting"] = words("reduce-motion setting", "screen reader", "dark mode", "12-hour clock")
    r["insets"] = list(seq(words("T", "B", "L", "R"), literal(" "), positive, literal(" pt")), " and ")
    r["defect"] = any(
      literal("an unreadable body"), literal("an undecodable file"),
      seq(literal("an image of "), n, literal(" × "), n, literal(" px")), seq(literal("a pixel of "), distance))
    r["stored"] = words("the saved places", "some browsed tiles")
    r["settings-page"] = words("the app's page", "the location settings")
    r["text-tolerance"] = any(
      seq(literal("with each time ±"), n, literal(" min")),
      seq(literal("with each number ±"), n, maybe(literal(" % of its value"))))
    r["identity"] = words("application id", "bundle identifier", "name")
    r["bound"] = words("at most", "less than")
    r["role"] = words(
      "a button", "a switch", "a slider", "an adjustable control", "a link", "a heading", "a text field",
      "a group of single choices")
    r["work"] = any(StepValues.works.map { literal($0) })
    r["computation"] = words(
      "Sun & shade computation", "Sun & shade computations", "horizon computation", "horizon computations")
    r["kept"] = words("the saved places", "the stored tiles", "the offline regions", "the settings")
    r["region-state"] = any(
      seq(literal("complete, downloaded "), duration, literal(" ago")),
      seq(literal("incomplete at "), whole, literal(" %")))
    return r
  }()
}
