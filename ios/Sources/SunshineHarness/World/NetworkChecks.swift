import Foundation
import SunshineCore

/// What the request checks of STEPS 6.13 read from the request log. Trust-critical (QA-8).
enum NetworkChecks {
  // MARK: Counts and times

  /// Step 169: the gaps between requests that follow each other, in milliseconds.
  static func gaps(_ requests: [LoggedRequest]) -> [Int64] {
    zip(requests, requests.dropFirst()).map { $1.sentAt - $0.sentAt }
  }

  /// Step 174: the most requests that were in progress at one moment, with the request that made them
  /// so many. A request is in progress from its sending until its answer, failure or cancellation
  /// (STEPS 5.4), in the order in which the driver saw them, also where S stood still: twenty tiles
  /// that are answered at the instant of their sending were in progress together. One that was sent
  /// offline reached no server.
  static func mostInProgress(_ requests: [LoggedRequest]) -> (count: Int, at: LoggedRequest)? {
    let sent = requests.filter { $0.end != .failed(.offline) }
    let ends = sent.compactMap(\.endOrder).sorted()
    var ended = 0
    var most: (count: Int, at: LoggedRequest)?
    for (i, r) in sent.enumerated() {
      while ended < ends.count, ends[ended] < r.sentOrder { ended += 1 }
      if i + 1 - ended > most?.count ?? 0 { most = (i + 1 - ended, r) }
    }
    return most
  }

  /// Step 175: the most requests that one launch sent in a window of that length, with the first one
  /// of the window. Two requests exactly the length apart are in no window together.
  static func mostSent(_ requests: [LoggedRequest], inMs length: Int64) -> (count: Int, from: LoggedRequest)? {
    var most: (count: Int, from: LoggedRequest)?
    for launch in Dictionary(grouping: requests, by: \.launch).values {
      var first = 0
      for (i, r) in launch.enumerated() {
        while r.sentAt - launch[first].sentAt >= length { first += 1 }
        let count = i + 1 - first
        // The earliest such window, whichever launch comes first here.
        if count > most?.count ?? 0 || count == most?.count && launch[first].index < most!.from.index {
          most = (count, launch[first])
        }
      }
    }
    return most
  }

  // MARK: Addresses

  /// Step 165: whether an address has a form, in which each `<name>` is one or more characters other
  /// than `/`, `?`, `&` and `=`.
  static func hasForm(_ address: String, _ form: String) -> Bool {
    // The form cut at its names: what stands between them must follow each other in the address.
    var literals: [[Character]] = []
    var rest = form[...]
    while let name = rest.firstMatch(of: /<[^<>]+>/) {
      literals.append(Array(rest[..<name.range.lowerBound]))
      rest = rest[name.range.upperBound...]
    }
    literals.append(Array(rest))
    let text = Array(address)
    guard text.starts(with: literals[0]) else { return false }
    /// Where the text can stand after the literals so far.
    var places: Set<Int> = [literals[0].count]
    for literal in literals.dropFirst() {
      var next: Set<Int> = []
      for place in places {
        var end = place
        while end < text.count, !"/?&=".contains(text[end]) {
          end += 1
          if text[end...].starts(with: literal) { next.insert(end + literal.count) }
        }
      }
      places = next
    }
    return places.contains(text.count)
  }

  /// Step 262: what is wrong with the parameters of an address; nil when they are exactly these.
  static func difference(_ found: [(name: String, value: String)], from expected: [(name: String, value: String)])
    -> String?
  {
    for (name, value) in expected {
      let same = found.filter { $0.name == name }
      guard same.count == 1 else { return same.isEmpty ? "no parameter `\(name)`" : "`\(name)` \(same.count) times" }
      guard isSame(same[0].value, value) else { return "`\(name)` is `\(same[0].value)`, not `\(value)`" }
    }
    let more = found.filter { one in !expected.contains { $0.name == one.name } }
    return more.isEmpty ? nil : "also \(more.map { "`\($0.name)=\($0.value)`" }.joined(separator: ", "))"
  }

  /// A number as a number, everything else exactly.
  private static func isSame(_ a: String, _ b: String) -> Bool {
    let isNumber = { (s: String) in s.wholeMatch(of: /-?\d+(\.\d+)?/) != nil }
    if isNumber(a), isNumber(b) { return Double(a) == Double(b) }
    return Array(a.unicodeScalars) == Array(b.unicodeScalars)
  }

  // MARK: Headers

  /// Steps 170 and 172: whether a request carried `Name: value`, or `Name` with any value.
  static func carried(_ r: LoggedRequest, _ header: String) throws -> Bool {
    guard header.contains(":") else { return r.header(header) != nil }
    let wanted = try NetworkRules.Header(header)
    return r.header(wanted.name) == wanted.value
  }

  // MARK: Coordinates

  /// Step 176: a number of the request that is the position's latitude or longitude with 2 or more
  /// decimals, rounded or cut off, as written and percent-decoded, whatever its sign. With more than
  /// 4 decimals a number within 0.0001° is the coordinate too: a `Float` or an animated camera has
  /// moved its last ones.
  static func coordinate(of place: LatLon, in r: LoggedRequest) -> String? {
    // The app's requests are GETs without a body (`HttpRequest`).
    let written = [r.url] + r.headers.flatMap { [$0.key, $0.value] }
    for text in written.flatMap({ [$0, $0.removingPercentEncoding ?? $0] }) {
      for number in text.matches(of: /\d+\.(\d{2,})/) {
        guard let value = Double(number.0) else { continue }
        // Less than one unit of the last decimal away.
        let unit = pow(10, -Double(min(number.1.count, 4)))
        for degrees in [abs(place.lat), abs(place.lon)] where abs(value - degrees) < unit * (1 - 1e-6) {
          return String(number.0)
        }
      }
    }
    return nil
  }
}

extension World {
  /// Every request to a server so far, across launches.
  func requests(to server: Server) -> [LoggedRequest] { log.requests(.server(server)) }

  /// The request that a step names; it fails when none was sent.
  func sent(_ reference: RequestReference) throws -> LoggedRequest {
    guard let r = log.request(reference) else { throw StepError("no such request has been sent; \(sentSoFar)") }
    return r
  }

  /// For messages: how many requests each server has got.
  var sentSoFar: String {
    "sent so far: " + Server.allCases.map { "\(requests(to: $0).count) to \($0.rawValue)" }.joined(separator: ", ")
  }

  /// For messages: the first requests of a list with their instants.
  func written(_ requests: [LoggedRequest]) -> String {
    let some = requests.prefix(5).map { "\($0.url) at \(seconds($0.sentAt))" }
    return some.joined(separator: ", ") + (requests.count > 5 ? ", …" : "")
  }

  /// An instant as the elapsed time of the scenario.
  func seconds(_ t: Instant) -> String { String(format: "%.3f s", Double(t - start) / 1000) }
}
