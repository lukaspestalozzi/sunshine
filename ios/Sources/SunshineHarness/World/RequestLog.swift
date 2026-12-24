import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform

/// A request that the app has sent (STEPS 4.2), from its sending to its end.
public struct LoggedRequest: Sendable, Hashable {
  public enum End: Sendable, Hashable {
    case answered(status: Int)
    case failed(HttpFailure)
    /// By the app.
    case cancelled
    /// The app's process ended while it was in progress.
    case processEnded
  }
  /// Its place in the log, from 0: the order in which the app sent the requests.
  public var index: Int
  /// Which launch of the scenario sent it, from 1.
  public var launch: Int
  /// The address as sent, percent-encoding included.
  public var url: String
  public var headers: [String: String]
  public var sentAt: Instant
  /// nil for a host that is not one of SRC-1's.
  public var server: Server?
  public var subject: RequestSubject?
  public var end: End?
  public var endedAt: Instant?
  /// Its sending and its end among all sendings and ends of the log, counted from 1: what tells the
  /// order at one instant of S (step 174).
  public var sentOrder = 0
  public var endOrder: Int?

  /// The query's parameters after percent-decoding, in their order.
  public var query: [(name: String, value: String)] {
    (URLComponents(string: url)?.queryItems ?? []).map { ($0.name, $0.value ?? "") }
  }

  /// A header's value, whatever the letter case of its name.
  public func header(_ name: String) -> String? {
    headers.first { $0.key.lowercased() == name.lowercased() }?.value
  }
}

/// Every request of the scenario, across launches (STEPS 4.2, 6.13).
public struct RequestLog: Sendable {
  public private(set) var entries: [LoggedRequest] = []
  private var lastOrder = 0

  public init() {}

  mutating func add(url: String, headers: [String: String], at: Instant, launch: Int) -> LoggedRequest {
    let (server, subject) = Self.read(url)
    lastOrder += 1
    let request = LoggedRequest(
      index: entries.count, launch: launch, url: url, headers: headers, sentAt: at, server: server, subject: subject,
      sentOrder: lastOrder)
    entries.append(request)
    return request
  }

  mutating func end(_ index: Int, _ end: LoggedRequest.End, at: Instant) {
    guard entries[index].end == nil else { return }
    lastOrder += 1
    entries[index].end = end
    entries[index].endedAt = at
    entries[index].endOrder = lastOrder
  }

  /// Those that a kind of STEPS 3.6 names, in the order of their sending.
  public func requests(_ what: RequestFilter.What) -> [LoggedRequest] {
    let filter = RequestFilter(what: what)
    return entries.filter { r in r.server.map { filter.matches(server: $0, r.subject) } ?? false }
  }

  /// The first or the last request of a kind so far.
  public func request(_ r: RequestReference) -> LoggedRequest? {
    let all = requests(r.what)
    return r.isFirst ? all.first : all.last
  }

  /// What a request asks for, by the addresses of SRC-1.
  static func read(_ url: String) -> (Server?, RequestSubject?) {
    guard let parts = URLComponents(string: url), parts.scheme == "https", parts.port == nil,
      let server = parts.host.flatMap(Server.init(rawValue:))
    else { return (nil, nil) }
    switch server {
    case .search:
      return (server, parts.queryItems?.first { $0.name == "q" }?.value.map(RequestSubject.search))
    case .maps, .elevation:
      let suffix = server == .maps ? ".png" : ".webp"
      guard parts.path.hasPrefix("/"), parts.path.hasSuffix(suffix) else { return (server, nil) }
      let key = TileKey(String(parts.path.dropFirst().dropLast(suffix.count)))
      return (server, key.map { .tile(server == .maps ? .map : .elevation, $0) })
    }
  }
}
