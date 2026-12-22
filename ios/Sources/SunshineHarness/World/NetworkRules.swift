import Foundation
import SunshineAgent
import SunshineCore

/// The answer rules of STEPS 6.2 (steps 8 to 12 and 14 to 19) for the three simulated servers.
/// Trust-critical (QA-8).
///
/// A rule sets one aspect of an answer: its outcome, its delay, one added header or its file size. For
/// each aspect the latest rule that holds the request decides; each header's name is an aspect of its
/// own, so that `ETag` and `Cache-Control` can be stated in two steps. A rule holds the requests sent
/// after it was given, and the held ones when step 13 answers them.
@MainActor
public final class NetworkRules {
  public struct Header: Sendable, Hashable {
    public var name: String
    public var value: String

    /// Reads `Name: value`.
    public init(_ written: String) throws {
      guard let m = written.wholeMatch(of: /([^:\s]+): *(.*\S)/) else {
        throw StepError("a header is written as `Name: value`, not `\(written)`")
      }
      (name, value) = (String(m.1), String(m.2))
    }
  }

  /// STEPS 3.3's `{defect}`; each comes with HTTP 200.
  public enum Defect: Sendable, Hashable {
    case unreadableBody
    case undecodableFile
    case image(width: Int, height: Int)
    /// The terrain's tile with its top-left pixel at that height, in metres.
    case pixel(Double)
  }

  public enum Rule: Sendable, Hashable {
    /// Step 8: an empty body, and a header of this answer alone.
    case status(Int, Header?)
    /// Step 9: milliseconds after the sending.
    case delay(Int64)
    /// Step 10.
    case silence
    /// Step 11.
    case refusal
    /// Step 12.
    case networkError
    /// Step 14: no rule given before holds these requests.
    case normal
    /// Step 15.
    case defect(Defect)
    /// Step 16: on the 200 and 304 answers.
    case header(Header)
    /// Step 17.
    case fileSize(kib: Int)
    /// Step 18: the GeoJSON of the places.
    case places(Data)

    var isOutcome: Bool {
      switch self {
      case .status, .silence, .refusal, .networkError, .defect, .places: true
      case .delay, .normal, .header, .fileSize: false
      }
    }
  }

  private struct Given {
    var filter: RequestFilter
    var rule: Rule
    /// The requests that a `the next …` rule has taken: from then on it holds these alone.
    var taken: Set<Int> = []
  }
  private struct Change {
    /// How many rules had been given.
    var after: Int
    var tile: RequestSubject
    var at: Instant
  }
  private var given: [Given] = []
  private var changes: [Change] = []
  /// The requests to which no connection was made (step 11): step 13 does not answer them.
  private var refused: Set<Int> = []
  private var files = TileFiles()

  init() {}

  /// Adds a rule for the requests sent from now on. Throws where the rule is none for such requests.
  public func add(_ rule: Rule, for filter: RequestFilter) throws {
    let isTile: Bool
    let isElevation: Bool
    switch filter.what {
    case .server(let server): (isTile, isElevation) = (server != .search, server == .elevation)
    case .tiles(let kind, _), .one(.tile(let kind, _)): (isTile, isElevation) = (true, kind == .elevation)
    case .searches, .one(.search): (isTile, isElevation) = (false, false)
    }
    switch rule {
    case .places where isTile: throw StepError("places answer a search, not a tile")
    case .fileSize where !isTile: throw StepError("files of a size are tiles, not searches")
    case .defect(.pixel) where !isElevation: throw StepError("only an elevation tile has a pixel of a height")
    case .defect(let defect) where !isTile && defect != .unreadableBody:
      throw StepError("a search answer is no file and no image")
    case .status(let status, _) where !(100...599).contains(status): throw StepError("no HTTP status: \(status)")
    default: given.append(Given(filter: filter, rule: rule))
    }
  }

  /// Step 19.
  public func change(_ kind: TileKind, _ key: TileKey, at now: Instant) {
    changes.append(Change(after: given.count, tile: .tile(kind, key), at: now))
  }

  /// The answer to a request, from the server's plain one: at its sending, and again when step 13
  /// releases it. A held request then has its other rules: the holding itself is left out.
  func answer(_ r: LoggedRequest, plain: ServerAnswer, now: Instant, isReleasing: Bool) throws -> ServerAnswer {
    if isReleasing {
      if refused.contains(r.index) { return ServerAnswer(.refused) }
    } else {
      for i in given.indices {
        guard let next = given[i].filter.next, given[i].taken.count < next, covers(given[i], r) else { continue }
        given[i].taken.insert(r.index)
      }
    }
    var outcome: Rule?
    var delay: Int64?
    for one in rules(for: r) {
      if isReleasing, one.rule == .silence || one.rule == .refusal { continue }
      if one.rule.isOutcome { outcome = outcome ?? one.rule }
      if case .delay(let ms) = one.rule { delay = delay ?? ms }
    }
    switch outcome {
    case .silence: return ServerAnswer(.silence)
    case .refusal:
      refused.insert(r.index)
      return ServerAnswer(.refused)
    case .networkError: return ServerAnswer(.failure(.network))
    default:
      // The delay counts from the sending; what is over already comes now.
      let due = max(now, r.sentAt + (delay ?? 0))
      let (status, headers, body) = try composed(r, outcome, plain)
      return ServerAnswer(.answer(status: status, headers: headers, body: body), delayMs: due - now)
    }
  }

  /// What the server would answer for a tile now, for data that a scenario stores before a launch
  /// (steps 37 and 257): no request, so no `the next …` rule holds it. nil: no answer would come.
  func tile(_ kind: TileKind, _ key: TileKey, plain: (LoggedRequest) throws -> ServerAnswer) throws -> Answer? {
    let server: Server = kind == .map ? .maps : .elevation
    let suffix = kind == .map ? "png" : "webp"
    let request = LoggedRequest(
      index: -1, launch: 0, url: "https://\(server.rawValue)/\(key).\(suffix)", headers: [:], sentAt: Instant(ms: 0),
      server: server, subject: .tile(kind, key))
    let outcome = rules(for: request).first { $0.rule.isOutcome }?.rule
    switch outcome {
    case .silence, .refusal, .networkError: return nil
    default: return try composed(request, outcome, try plain(request))
    }
  }

  // MARK: Which rules hold a request

  private func covers(_ one: Given, _ r: LoggedRequest) -> Bool {
    r.server.map { one.filter.matches(server: $0, r.subject) } ?? false
  }

  /// The rules that hold a request with their places, the latest first, down to step 14.
  private func rules(for r: LoggedRequest) -> [(place: Int, rule: Rule)] {
    var all: [(place: Int, rule: Rule)] = []
    for (i, one) in given.enumerated().reversed() {
      guard covers(one, r), one.filter.next == nil || one.taken.contains(r.index) else { continue }
      if one.rule == .normal { break }
      all.append((i, one.rule))
    }
    return all
  }

  // MARK: The answer

  typealias Answer = (status: Int, headers: [String: String], body: Data)

  private func composed(_ r: LoggedRequest, _ outcome: Rule?, _ plain: ServerAnswer) throws -> Answer {
    guard case .answer(var status, var headers, var body) = plain.outcome else {
      throw StepError("the server has no plain answer to \(r.url)")
    }
    let added = addedHeaders(r)
    // What every answer carries (STEPS 4.1); an empty body has no content type.
    let bare = headers.filter { $0.key == "Access-Control-Allow-Origin" }
    var isImage = false
    if case .tile = r.subject { isImage = status == 200 }
    switch outcome {
    case .status(let stated, let header):
      (status, headers, body, isImage) = (stated, bare, Data(), false)
      if let header { headers = headers.setting(header) }
    case .places(let places): (status, body) = (200, places)
    case .defect(let defect):
      if case .pixel = defect, status != 200 { throw StepError("the terrain has no tile \(r.url) for a pixel") }
      status = 200
      (body, isImage) = try files.file(with: defect, for: r.subject, plain: body)
    default:
      if isImage, let subject = r.subject {
        if Self.isUnchanged(r, added) {
          (status, headers, body, isImage) = (304, bare, Data(), false)
        } else {
          body = try files.changed(body, subject, times: changes.count { $0.tile == subject })
        }
      }
    }
    if status == 200 || status == 304 { for header in added { headers = headers.setting(header) } }
    if isImage, let kib = fileSize(r) { body = try files.padded(body, toKiB: kib) }
    return (status, headers, body)
  }

  private func fileSize(_ r: LoggedRequest) -> Int? {
    for one in rules(for: r) { if case .fileSize(let kib) = one.rule { return kib } }
    return nil
  }

  /// The headers of step 16, the latest of each name, the validators as the changes of step 19 have
  /// left them.
  private func addedHeaders(_ r: LoggedRequest) -> [Header] {
    var added: [Header] = []
    for one in rules(for: r) {
      guard case .header(var header) = one.rule, !added.contains(where: { $0.isNamed(header.name) }) else { continue }
      let since = changes.filter { $0.after > one.place && $0.tile == r.subject }
      if let last = since.last {
        if header.isNamed("ETag") {
          let isQuoted = header.value.hasSuffix("\"")
          header.value =
            "\(isQuoted ? header.value.dropLast() : header.value[...])-\(since.count)\(isQuoted ? "\"" : "")"
        } else if header.isNamed("Last-Modified"), let before = HTTPDate.read(header.value) {
          header.value = HTTPDate.write(max(last.at, before + Int64(since.count) * 1000))
        }
      }
      added.append(header)
    }
    return added
  }

  /// STEPS 4.2: whether a conditional request names what the server has.
  private static func isUnchanged(_ r: LoggedRequest, _ added: [Header]) -> Bool {
    func validator(_ name: String) -> String? { added.first { $0.isNamed(name) }?.value }
    if let etag = validator("ETag"), r.header("If-None-Match") == etag { return true }
    guard let modified = validator("Last-Modified").flatMap(HTTPDate.read),
      let since = r.header("If-Modified-Since").flatMap(HTTPDate.read)
    else { return false }
    return since >= modified
  }
}

extension NetworkRules.Header {
  func isNamed(_ other: String) -> Bool { name.lowercased() == other.lowercased() }
}

extension [String: String] {
  /// With the header in place of one of the same name, whatever its letter case.
  fileprivate func setting(_ header: NetworkRules.Header) -> [String: String] {
    var all = filter { !header.isNamed($0.key) }
    all[header.name] = header.value
    return all
  }
}

/// The dates of HTTP headers, such as `Sun, 21 Dec 2025 10:00:00 GMT`.
enum HTTPDate {
  private static let days = ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"]
  private static let months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ]

  static func read(_ s: String) -> Instant? {
    guard let m = s.wholeMatch(of: /[A-Z][a-z]{2}, (\d\d) ([A-Z][a-z]{2}) (\d{4}) (\d\d):(\d\d):(\d\d) GMT/),
      let month = months.firstIndex(of: String(m.2)), let day = Int(m.1), let year = Int(m.3), let hour = Int(m.4),
      let minute = Int(m.5), let second = Int(m.6)
    else { return nil }
    let date = CivilDate(year: year, month: month + 1, day: day)
    return Instant(ms: (Zones.daysSince1970(date) * 86_400 + Int64(hour * 3600 + minute * 60 + second)) * 1000)
  }

  /// To the whole second, rounded down.
  static func write(_ t: Instant) -> String {
    let seconds = Int64((Double(t.ms) / 1000).rounded(.down))
    let day = Int64((Double(seconds) / 86_400).rounded(.down))
    let (date, rest) = (Zones.civilDate(day), Int(seconds - day * 86_400))
    return String(
      format: "%@, %02d %@ %04d %02d:%02d:%02d GMT", days[Int((day % 7 + 7) % 7)], date.day, months[date.month - 1],
      date.year, rest / 3600, rest / 60 % 60, rest % 60)
  }
}

extension World {
  /// The answer rules of the scenario; the servers go by them from the first use on.
  public var network: NetworkRules {
    if let rules = extras["network rules"] as? NetworkRules { return rules }
    let rules = NetworkRules()
    extras["network rules"] = rules
    servers.rules = { [weak self] request, plain in
      guard let self else { return plain }
      return try rules.answer(request, plain: plain, now: now, isReleasing: servers.isReleasing)
    }
    return rules
  }

  /// What the server of a tile would answer now, by the scenario's terrain and rules, for the steps
  /// that store tiles before a launch (37 and 257); nil where no answer would come.
  public func serverAnswer(
    _ kind: TileKind, _ key: TileKey
  ) throws -> (status: Int, headers: [String: String], body: Data)? {
    try network.tile(kind, key, plain: servers.defaultAnswer)
  }
}
