import Foundation
import SunshineAgent
import SunshineCore

/// The values of STEPS sections 3.2 to 3.7, read from their written forms.
public enum StepValues {
  /// 3.7.
  public static let places: [String: LatLon] = [
    "the Alps overview": LatLon(lat: 46.8182, lon: 8.2275),
    "Interlaken": LatLon(lat: 46.6863, lon: 7.8632),
    "Lauterbrunnen": LatLon(lat: 46.5935, lon: 7.9091),
    "Grindelwald": LatLon(lat: 46.6242, lon: 8.0414),
    "Mürren": LatLon(lat: 46.5590, lon: 7.8920),
    "Kleine Scheidegg": LatLon(lat: 46.5853, lon: 7.9610),
    "Viganella church": LatLon(lat: 46.0519, lon: 8.1939),
    "Bristen": LatLon(lat: 46.7694, lon: 8.6918),
    "Vicosoprano": LatLon(lat: 46.3507, lon: 9.6216),
    "Rattenberg": LatLon(lat: 47.4399, lon: 11.8941),
    "Rjukan": LatLon(lat: 59.8787, lon: 8.5942),
    "Eiger": LatLon(lat: 46.57763, lon: 8.00547),
  ]

  /// 6.16, in its order.
  public static let works = [
    "the sun position, events and day length at the timed view's centre", "the altitude at the timed view's centre",
    "the horizon at the timed view's centre", "the sun periods at the timed view's centre",
    "the overlay of the timed view", "a fresh day of the timed view",
    "the day of the timed view after a pan by half its width to the east",
    "a fresh day of the timed view after a pan by half its width to the east",
  ]

  static func number(_ s: some StringProtocol) throws -> Double {
    guard let n = Double(s.replacingOccurrences(of: "−", with: "-")) else { throw StepError("not a number: \(s)") }
    return n
  }

  static func position(_ s: String) throws -> LatLon {
    if let place = places[s] { return place }
    guard let m = s.wholeMatch(of: /([\d.]+)° ([NS]), ([\d.]+)° ([EW])/) else { throw StepError("no position: \(s)") }
    let (lat, lon) = (try number(m.1), try number(m.3))
    return LatLon(lat: m.2 == "S" ? -lat : lat, lon: m.4 == "W" ? -lon : lon)
  }

  /// Milliseconds.
  static func duration(_ s: String) throws -> Int64 {
    let parts = s.split(separator: " ")
    let units: [Substring: Double] = [
      "ms": 1, "s": 1000, "min": 60_000, "h": 3_600_000, "day": 86_400_000, "days": 86_400_000,
    ]
    guard parts.count == 2, let unit = units[parts[1]] else { throw StepError("no duration: \(s)") }
    return Int64((try number(parts[0]) * unit).rounded())
  }

  /// Metres.
  static func distance(_ s: String) throws -> Double {
    let parts = s.split(separator: " ")
    guard parts.count == 2 else { throw StepError("no distance: \(s)") }
    return try number(parts[0]) * (parts[1] == "km" ? 1000 : 1)
  }

  static func date(_ s: some StringProtocol) throws -> CivilDate {
    let parts = s.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { throw StepError("no date: \(s)") }
    return CivilDate(year: parts[0], month: parts[1], day: parts[2])
  }
}

/// A step cannot be read, or cannot do what it says. The message is the report's (DX-5).
public struct StepError: Error, Hashable, Sendable, CustomStringConvertible {
  public var description: String
  public init(_ description: String) { self.description = description }
}

/// The three servers of SRC-1.
public enum Server: String, Sendable, Codable, CaseIterable {
  case maps = "tile.opentopomap.org"
  case elevation = "tiles.mapterhorn.com"
  case search = "photon.komoot.io"
}

/// A `{target}`: an element by its test id, or by its whole visible text.
public enum Target: Hashable, Sendable, CustomStringConvertible {
  case id(String)
  case text(String)

  init(_ written: String) { self = written.hasPrefix("#") ? .id(String(written.dropFirst())) : .text(written) }
  public var description: String {
    switch self {
    case .id(let id): "#\(id)"
    case .text(let text): "`\(text)`"
    }
  }
}

/// A `{time}`: a wall-clock time, with the offset from UTC in seconds where one is written.
public struct WrittenTime: Hashable, Sendable {
  public var hour, minute, second: Int
  public var offset: Int?

  init(_ s: String) throws {
    guard let m = s.wholeMatch(of: /(\d\d):(\d\d)(?::(\d\d))?(?: UTC(?:([+-])(\d+)(?::(\d\d))?)?)?/) else {
      throw StepError("no time: \(s)")
    }
    (hour, minute, second) = (Int(m.1)!, Int(m.2)!, m.3.flatMap { Int($0) } ?? 0)
    guard s.contains("UTC") else { return }
    let seconds = (m.5.flatMap { Int($0) } ?? 0) * 3600 + (m.6.flatMap { Int($0) } ?? 0) * 60
    offset = m.4 == "-" ? -seconds : seconds
  }
}

/// An `{instant}` as written; the world turns it into an instant of S.
public enum WrittenInstant: Hashable, Sendable {
  /// Milliseconds after the scenario's start.
  case elapsed(Int64)
  case date(CivilDate, WrittenTime)
  case after(Int64, RequestReference)
}

/// A `{point}` (3.5) as written; the world finds it on the screen.
public enum WrittenPoint: Hashable, Sendable {
  /// Offset from the crosshair, x to the right, y downwards.
  case crosshair(dx: Double, dy: Double)
  case position(LatLon)
  case tape(WrittenTime)
  /// Offset from the needle, to the right.
  case needle(dx: Double)
  case centre(of: Target)
}

/// `{tolerance}`: its number and its unit (`°`, `pt`, `%`, `per channel`, … or empty).
public struct StepTolerance: Hashable, Sendable {
  public var value: Double
  public var unit: String
}

/// `{count}`.
public enum CountBound: Hashable, Sendable, CustomStringConvertible {
  case exactly(Int)
  case atMost(Int)
  case atLeast(Int)

  public func holds(_ n: Int) -> Bool {
    switch self {
    case .exactly(let m): n == m
    case .atMost(let m): n <= m
    case .atLeast(let m): n >= m
    }
  }
  public var description: String {
    switch self {
    case .exactly(let m): "exactly \(m)"
    case .atMost(let m): "at most \(m)"
    case .atLeast(let m): "at least \(m)"
    }
  }
}

/// What a request is for, as its address says it.
public enum RequestSubject: Hashable, Sendable {
  case tile(TileKind, TileKey)
  /// The decoded text of the search.
  case search(String)
}

/// `{requests}` (3.6): which requests an answer rule applies to.
public struct RequestFilter: Hashable, Sendable {
  public enum What: Hashable, Sendable {
    case server(Server)
    case tiles(TileKind, zooms: ClosedRange<Int>?)
    case one(RequestSubject)
    case searches
  }
  public var what: What
  /// `the next n requests`: the rule lapses once so many were answered by it.
  public var next: Int?

  public func matches(server: Server, _ subject: RequestSubject?) -> Bool {
    switch what {
    case .server(let s): return s == server
    case .searches: return server == .search
    case .one(let one): return one == subject
    case .tiles(let kind, let zooms):
      guard case .tile(kind, let key)? = subject else { return false }
      return zooms?.contains(key.z) ?? true
    }
  }
}

/// `{request-kind}` (6.13).
public struct RequestKind: Hashable, Sendable {
  public var filter: RequestFilter.What
  /// `different map tiles`: distinct keys are counted.
  public var countsKeys: Bool
}

/// `{request}`: the first or the last one of its kind.
public struct RequestReference: Hashable, Sendable {
  public var isFirst: Bool
  public var what: RequestFilter.What
}

/// What a step's text gave to its definition. The parameters are counted from 0 in the pattern's
/// order, those of absent optional parts included.
public struct Arguments: Sendable {
  let reading: Pattern.Reading
  /// The data table: the header and the rows.
  public let table: [[String]]

  /// Whether an optional parameter is written.
  public func has(_ i: Int) -> Bool { reading.parameters[i] != nil }
  /// The alternative word that is written, by its place in the pattern: `is/are`, `on/off`.
  public func word(_ i: Int) -> String { reading.words[i] }
  /// Whether the i-th optional part, such as `( not)`, is written.
  public func hasPart(_ i: Int) -> Bool { reading.parts[i] }

  /// A parameter exactly as written.
  public func raw(_ i: Int) throws -> String {
    guard let value = reading.parameters[i] else { throw StepError("the parameter \(i + 1) is not written") }
    return value
  }
  /// `{text}`, `{label}`, `{zone}`, `{server}`, `{key}` without their backticks.
  public func text(_ i: Int) throws -> String { String(try raw(i).dropFirst().dropLast()) }
  /// `{text-list}`, `{sets}`.
  public func texts(_ i: Int) throws -> [String] {
    try raw(i).split(separator: "`", omittingEmptySubsequences: false).enumerated().filter { $0.offset % 2 == 1 }
      .map { String($0.element) }
  }
  public func target(_ i: Int) throws -> Target { Target(try text(i)) }
  public func targets(_ i: Int) throws -> [Target] { try texts(i).map(Target.init) }
  /// `{n}`, `{zoom}`.
  public func number(_ i: Int) throws -> Double { try StepValues.number(try raw(i)) }
  public func whole(_ i: Int) throws -> Int {
    guard let n = Int(exactly: try number(i)) else { throw StepError("not a whole number: \(try raw(i))") }
    return n
  }
  public func angle(_ i: Int) throws -> Double { try StepValues.number(try raw(i).dropLast()) }
  /// `{distance}`, `{height}`, in metres.
  public func metres(_ i: Int) throws -> Double { try StepValues.distance(try raw(i)) }
  /// `{accuracy}`, in metres.
  public func accuracy(_ i: Int) throws -> Double {
    try StepValues.distance(String(try raw(i).dropFirst("with an accuracy of ".count)))
  }
  public func milliseconds(_ i: Int) throws -> Int64 { try StepValues.duration(try raw(i)) }
  public func position(_ i: Int) throws -> LatLon { try StepValues.position(try raw(i)) }
  public func date(_ i: Int) throws -> CivilDate { try StepValues.date(try raw(i)) }
  public func time(_ i: Int) throws -> WrittenTime { try WrittenTime(try raw(i)) }
  public func clock(_ i: Int) throws -> WallTime {
    let time = try time(i)
    return WallTime(hour: time.hour, minute: time.minute)
  }
  public func datetime(_ i: Int) throws -> (CivilDate, WrittenTime) { try Self.datetime(try raw(i)) }
  public func server(_ i: Int) throws -> Server {
    guard let server = Server(rawValue: try text(i)) else { throw StepError("no server: \(try raw(i))") }
    return server
  }
  public func key(_ i: Int) throws -> TileKey { try Self.key(try text(i)) }
  public func zooms(_ i: Int) throws -> ClosedRange<Int> { try Self.zooms(try raw(i)) }
  /// `#RRGGBB` as its three channels.
  public func colour(_ i: Int) throws -> [UInt8] {
    guard let n = UInt32(try raw(i).dropFirst(), radix: 16) else { throw StepError("no colour: \(try raw(i))") }
    return [UInt8(n >> 16 & 0xff), UInt8(n >> 8 & 0xff), UInt8(n & 0xff)]
  }
  public func tolerance(_ i: Int) throws -> StepTolerance {
    guard let m = try raw(i).wholeMatch(of: /\(±([\d.]+) ?(.*)\)/) else {
      throw StepError("no tolerance: \(try raw(i))")
    }
    return StepTolerance(value: try StepValues.number(m.1), unit: String(m.2))
  }
  public func count(_ i: Int) throws -> CountBound {
    let raw = try raw(i)
    let n = Int(raw.split(separator: " ").last ?? "") ?? 0
    if raw.hasPrefix("at most") { return .atMost(n) }
    return raw.hasPrefix("at least") ? .atLeast(n) : .exactly(n)
  }
  public func instant(_ i: Int) throws -> WrittenInstant {
    let raw = try raw(i)
    if let after = raw.firstRange(of: " after ") {
      return .after(
        try StepValues.duration(String(raw[..<after.lowerBound])),
        try Self.reference(String(raw[after.upperBound...])))
    }
    if raw.hasSuffix(" s") { return .elapsed(Int64((try StepValues.number(raw.dropLast(2)) * 1000).rounded())) }
    let (date, time) = try Self.datetime(raw)
    return .date(date, time)
  }
  public func point(_ i: Int) throws -> WrittenPoint {
    let raw = try raw(i)
    if raw == "the crosshair" { return .crosshair(dx: 0, dy: 0) }
    if let place = raw.after("the map position ") { return .position(try StepValues.position(place)) }
    if let time = raw.after("the time tape at ") { return .tape(try WrittenTime(time)) }
    if let target = raw.after("the centre of ") { return .centre(of: Target(String(target.dropFirst().dropLast()))) }
    if let m = raw.wholeMatch(of: /\((.+), (.+)\) pt from the crosshair/) {
      return .crosshair(dx: try StepValues.number(m.1), dy: try StepValues.number(m.2))
    }
    guard let m = raw.wholeMatch(of: /(\S+) pt (right of|left of|above|below) (.*)/) else {
      throw StepError("no point: \(raw)")
    }
    let n = try StepValues.number(m.1)
    if m.3.hasSuffix("needle") { return .needle(dx: m.2.hasPrefix("left") ? -n : n) }
    switch m.2 {
    case "right of": return .crosshair(dx: n, dy: 0)
    case "left of": return .crosshair(dx: -n, dy: 0)
    case "above": return .crosshair(dx: 0, dy: -n)
    default: return .crosshair(dx: 0, dy: n)
    }
  }
  /// `{requests}`.
  public func requests(_ i: Int) throws -> RequestFilter {
    let raw = try raw(i)
    if let m = raw.wholeMatch(of: /the next (?:(\d+) requests|request) to `(.+)`/) {
      return RequestFilter(what: .server(try Self.server(m.2)), next: m.1.flatMap { Int($0) } ?? 1)
    }
    if raw == "every search" { return RequestFilter(what: .searches) }
    if let m = raw.wholeMatch(of: /every request to `(.+)`/) {
      return RequestFilter(what: .server(try Self.server(m.1)))
    }
    if let m = raw.wholeMatch(of: /every (map|elevation) tile(?: of zoom (.+))?/) {
      return RequestFilter(what: .tiles(Self.kind(m.1), zooms: try m.2.map { try Self.zooms(String($0)) }))
    }
    return RequestFilter(what: try Self.one(raw.after("the ") ?? raw))
  }
  /// `{request-kind}`.
  public func requestKind(_ i: Int) throws -> RequestKind {
    let raw = try raw(i)
    if let m = raw.wholeMatch(of: /requests? to `(.+)`/) {
      return RequestKind(filter: .server(try Self.server(m.1)), countsKeys: false)
    }
    if raw.wholeMatch(of: /search requests?/) != nil { return RequestKind(filter: .searches, countsKeys: false) }
    if let m = raw.wholeMatch(of: /requests? for the (.+)/) {
      return RequestKind(filter: try Self.one(String(m.1)), countsKeys: false)
    }
    guard let m = raw.wholeMatch(of: /(different )?(map|elevation) tiles?(?: requests?)?(?: of zoom (.+))?/) else {
      throw StepError("no kind of requests: \(raw)")
    }
    let zooms = try m.3.map { try Self.zooms(String($0)) }
    return RequestKind(filter: .tiles(Self.kind(m.2), zooms: zooms), countsKeys: m.1 != nil)
  }
  /// `{request}`.
  public func request(_ i: Int) throws -> RequestReference { try Self.reference(try raw(i)) }

  // MARK: Parts

  private static func datetime(_ s: String) throws -> (CivilDate, WrittenTime) {
    (try StepValues.date(s.prefix(10)), try WrittenTime(String(s.dropFirst(11))))
  }
  private static func key(_ s: some StringProtocol) throws -> TileKey {
    guard let key = TileKey(String(s)) else { throw StepError("no tile key: \(s)") }
    return key
  }
  private static func server(_ s: some StringProtocol) throws -> Server {
    guard let server = Server(rawValue: String(s)) else { throw StepError("no server: \(s)") }
    return server
  }
  private static func kind(_ s: some StringProtocol) -> TileKind { s == "map" ? .map : .elevation }
  private static func zooms(_ s: String) throws -> ClosedRange<Int> {
    let ends = s.split(separator: " ").compactMap { Int($0) }
    guard let first = ends.first, let last = ends.last, first <= last else { throw StepError("no zooms: \(s)") }
    // `a and b` are two neighbours in every scenario; two others would need a set.
    guard !s.contains(" and ") || last == first + 1 else { throw StepError("zooms that are no range: \(s)") }
    return first...last
  }
  /// `map tile {key}`, `elevation tile {key}` or `search {text}`, each also with `for `.
  private static func one(_ s: String) throws -> RequestFilter.What {
    if let m = s.wholeMatch(of: /(map|elevation) tile `(.+)`/) { return .one(.tile(kind(m.1), try key(m.2))) }
    if let m = s.wholeMatch(of: /search (?:for )?`(.+)`/) { return .one(.search(String(m.1))) }
    throw StepError("no request: \(s)")
  }
  private static func reference(_ s: String) throws -> RequestReference {
    guard let m = s.wholeMatch(of: /the (first|last) request (?:to `(.+)`|for the (.+))/) else {
      throw StepError("no request: \(s)")
    }
    let what: RequestFilter.What = if let to = m.2 { .server(try server(to)) } else { try one(String(m.3 ?? "")) }
    return RequestReference(isFirst: m.1 == "first", what: what)
  }
}
