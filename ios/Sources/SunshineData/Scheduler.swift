// The one way to the network: the limits, timeouts and pauses of NETW-2 to NETW-9. It repeats no
// request by itself: who asked decides about that (NETW-8).
import Foundation
import SunshineCore
import SunshinePlatform

/// What a request is for; each class has its own limits (NETW-4) and timeouts (NETW-6).
public enum RequestClass: Sendable, Hashable, CaseIterable {
  case mapTile
  case elevationTile
  case regionTile
  case search

  /// How many may be in progress at a server (NETW-4).
  var limit: Int {
    switch self {
    case .mapTile: 20
    case .elevationTile: 5
    case .regionTile: 2
    case .search: 1
    }
  }

  /// How many may start at a server in any second (NETW-4); nil: as many as `limit` lets through.
  var startsPerSecond: Int? { self == .regionTile ? 5 : nil }
}

/// A whole answer with status 200, 304 or 404.
public struct Answer: Sendable, Hashable {
  public var status: Int
  public var headers: [String: String]
  public var body: Data
  public var receivedAt: Instant

  public init(status: Int, headers: [String: String], body: Data, receivedAt: Instant) {
    self.status = status
    self.headers = headers
    self.body = body
    self.receivedAt = receivedAt
  }
}

public enum RequestFailure: Error, Sendable, Hashable {
  case offline
  case timeout
  case network
  /// Every error status but 404 (NETW-6).
  case status(Int)
  /// Given up before it was sent or answered, because nobody needs it any more.
  case dropped
}

/// A request that a store has asked for: beside `cancel`, it can be given up only while it has cost
/// the server nothing.
@MainActor struct Ticket {
  let cancel: Cancel
  /// Drops the request if it was not sent yet; false: it is on its way, or has ended.
  let dropIfUnsent: () -> Bool
}

@MainActor public final class Scheduler: Service {
  /// One of those who wait for an answer.
  @MainActor private final class Asker {
    let c: RequestClass
    let done: @MainActor (Result<Answer, RequestFailure>) -> Void
    var isCancelled = false

    init(_ c: RequestClass, _ done: @escaping @MainActor (Result<Answer, RequestFailure>) -> Void) {
      self.c = c
      self.done = done
    }
  }

  @MainActor private final class Request {
    let id: UInt64
    let url: String
    /// Where it waits and counts: a request that browsing shares with a region is one of browsing.
    var c: RequestClass
    let headers: [String: String]
    /// Nobody: it was given up.
    var askers: [Asker]
    var sent: Cancel?
    var status = 0
    var answerHeaders: [String: String] = [:]
    var receivedAt: Instant?
    /// The search's one timeout; a tile's timeouts for data and for the connection.
    var timers: [Cancel] = []
    var isConnected = false

    init(id: UInt64, url: String, headers: [String: String], asker: Asker) {
      self.id = id
      self.url = url
      self.c = asker.c
      self.headers = headers
      askers = [asker]
    }
  }

  @MainActor private final class Server {
    var waiting: [RequestClass: [Request]] = [:]
    var inProgress: [RequestClass: [Request]] = [:]
    /// The starts of the last second, for the classes that have a rate.
    var recentStarts: [RequestClass: Int] = [:]
    var pause: (until: Instant, end: Cancel)?
  }

  private let platform: Platform
  private var servers: [String: Server] = [:]
  private var timers: [UInt64: Cancel] = [:]
  private var lastID: UInt64 = 0
  private var hasEnded = false
  /// What a request says of the internet, before its `done` (STATE-2). One receiver: `Connectivity`.
  var onSign: (@MainActor (NetworkSign, _ server: String) -> Void)?

  /// NETW-2's User-Agent.
  static let userAgent = "\(Identity.name)/\(Identity.version) (iOS; \(Identity.bundleID))"

  /// Any language, on every request. Without this header the system adds one with the languages of the
  /// device: Photon would name the places in the first of them, though a search asks for no language
  /// (NETW-7), and every server would learn them (PRIVACY-2).
  static let acceptLanguage = "*"

  public init(platform: Platform) {
    self.platform = platform
  }

  /// Sends a GET request when the limits allow it; a tile that is on its way already, or waits to be
  /// sent, is not requested a second time (NETW-3). `done` comes once, never inside this call, and
  /// not after the `Cancel` was cancelled.
  public func request(
    _ url: String, _ c: RequestClass, headers: [String: String] = [:],
    _ done: @escaping @MainActor (Result<Answer, RequestFailure>) -> Void
  ) -> Cancel {
    ask(url, c, headers: headers, done).cancel
  }

  func ask(
    _ url: String, _ c: RequestClass, headers: [String: String] = [:],
    _ done: @escaping @MainActor (Result<Answer, RequestFailure>) -> Void
  ) -> Ticket {
    guard !hasEnded else { return Ticket(cancel: .ended(), dropIfUnsent: { false }) }
    guard let host = Source.host(of: url) else {
      // NETW-1: nothing goes to another server, nor without TLS.
      let cancel = platform.clock.after(0, "a refused address") { done(.failure(.network)) }
      return Ticket(cancel: cancel, dropIfUnsent: { false })
    }
    let server = servers[host] ?? Server()
    servers[host] = server
    let asker = Asker(c, done)
    let request: Request
    if let same = sameTile(url, c, headers, server) {
      request = same
      same.askers.append(asker)
      // Browsing never waits for a region (NETW-4).
      if same.c == .regionTile, c != .regionTile { move(same, to: c, server) }
    } else {
      lastID += 1
      request = Request(id: lastID, url: url, headers: headers, asker: asker)
      server.waiting[c, default: []].append(request)
    }
    // Not inside this call: a failure for want of a network comes later, as every answer does.
    if platform.connectivity.isOnline {
      sendWaiting(server)
    } else {
      platform.tasks.main("no network") { [weak self] in self?.sendWaiting(server) }
    }
    // A `Cancel` may be cancelled on any thread, but the app's are all of the main actor.
    let cancel = Cancel { [weak self] in
      MainActor.assumeIsolated { self?.cancel(asker, of: request, server) }
    }
    return Ticket(
      cancel: cancel,
      dropIfUnsent: {
        guard Self.isWaiting(request, server), !asker.isCancelled else { return false }
        cancel.cancel()
        return true
      })
  }

  /// The request that another one for the same tile can share.
  private func sameTile(_ url: String, _ c: RequestClass, _ headers: [String: String], _ server: Server) -> Request? {
    guard c != .search else { return nil }
    for requests in [server.inProgress, server.waiting] {
      for c in [RequestClass.mapTile, .elevationTile, .regionTile] {
        if let same = requests[c]?.first(where: { $0.url == url && $0.headers == headers }) { return same }
      }
    }
    return nil
  }

  private static func isWaiting(_ request: Request, _ server: Server) -> Bool {
    server.waiting[request.c]?.contains { $0 === request } == true
  }

  /// Gives a request that waits its place in another class: behind those that came before it. One that was
  /// sent stays where it counts.
  private func move(_ request: Request, to c: RequestClass, _ server: Server) {
    guard Self.isWaiting(request, server) else { return }
    server.waiting[request.c]?.removeAll { $0 === request }
    request.c = c
    guard c == .regionTile else { return server.waiting[c, default: []].append(request) }
    let place = server.waiting[c, default: []].firstIndex { $0.id > request.id }
    server.waiting[c, default: []].insert(request, at: place ?? server.waiting[c, default: []].count)
  }

  /// The end of a server's pause (NETW-9); nil when it is not paused.
  public func pausedUntil(host: String) -> Instant? { servers[host]?.pause?.until }

  /// The device has lost its network: what waits for a free place or for the end of a pause fails
  /// now, so that nothing seems to load while nothing can. Where only the internet is missing, that
  /// holds for the tiles that the map screen waits for: the others ask again by themselves.
  func wentOffline() {
    for (_, server) in servers.sorted(by: { $0.key < $1.key }) {
      for c in [RequestClass.mapTile, .elevationTile] {
        for request in server.waiting[c] ?? [] {
          let browsing = request.askers.filter { $0.c != .regionTile }
          request.askers.removeAll { $0.c != .regionTile }
          fail(browsing, .offline)
          if !request.askers.isEmpty { move(request, to: .regionTile, server) }
        }
        server.waiting[c] = nil
      }
      sendWaiting(server)
    }
  }

  public func shutDown() {
    hasEnded = true
    onSign = nil
    for server in servers.values {
      server.pause?.end.cancel()
      for request in server.inProgress.values.joined() {
        for timer in request.timers { timer.cancel() }
        request.sent?.cancel()
      }
      server.waiting = [:]
      server.inProgress = [:]
    }
    for timer in timers.values { timer.cancel() }
    timers = [:]
  }

  // MARK: Sending

  private func sendWaiting(_ server: Server) {
    guard !hasEnded else { return }
    guard platform.connectivity.isOnline else {
      let failed = server.waiting.values.joined().sorted { $0.id < $1.id }
      server.waiting = [:]
      for request in failed { fail(request.askers, .offline) }
      return
    }
    guard server.pause == nil else { return }
    for c in RequestClass.allCases {
      while let next = server.waiting[c]?.first, server.inProgress[c, default: []].count < c.limit,
        server.recentStarts[c, default: 0] < c.startsPerSecond ?? .max
      {
        server.waiting[c]?.removeFirst()
        send(next, server)
      }
    }
  }

  /// Fails a request for those who asked, outside the call that led here.
  private func fail(_ askers: [Asker], _ why: RequestFailure) {
    for asker in askers {
      platform.tasks.main("a request failed") { [weak self] in
        guard let self, !hasEnded, !asker.isCancelled else { return }
        asker.done(.failure(why))
      }
    }
  }

  private func send(_ request: Request, _ server: Server) {
    let c = request.c
    server.inProgress[c, default: []].append(request)
    if c.startsPerSecond != nil {
      server.recentStarts[c, default: 0] += 1
      later(1000, "region requests") { [weak self] in
        server.recentStarts[c, default: 1] -= 1
        self?.sendWaiting(server)
      }
    }
    var headers = request.headers
    headers["User-Agent"] = Self.userAgent
    headers["Accept-Language"] = Self.acceptLanguage
    startTimeouts(request, server)
    request.sent = platform.http.start(HttpRequest(url: request.url, headers: headers)) { [weak self] event in
      self?.received(event, request, server)
    }
  }

  private func later(_ ms: Int64, _ label: String, _ f: @escaping @MainActor () -> Void) {
    lastID += 1
    let id = lastID
    timers[id] = platform.clock.after(ms, label) { [weak self] in
      self?.timers[id] = nil
      f()
    }
  }

  // MARK: Timeouts (NETW-6)

  private func startTimeouts(_ request: Request, _ server: Server) {
    guard request.c != .search else {
      // The answer must be complete by then, whatever has arrived.
      request.timers = [
        platform.clock.after(10_000, "search timeout") { [weak self] in self?.end(request, server, .failure(.timeout)) }
      ]
      return
    }
    request.timers = [
      waitForData(request, server),
      platform.clock.after(10_000, "connection timeout") { [weak self] in
        self?.end(request, server, .failure(.timeout))
      },
    ]
  }

  private func waitForData(_ request: Request, _ server: Server) -> Cancel {
    // A region's tile has the timeout of its kind.
    let silence: Int64 = request.url.hasPrefix(Source.elevation) ? 20_000 : 10_000
    return platform.clock.after(silence, "data timeout") { [weak self] in
      self?.end(request, server, .failure(.timeout))
    }
  }

  // MARK: Answers

  private func received(_ event: HttpEvent, _ request: Request, _ server: Server) {
    guard isInProgress(request, server) else { return }
    switch event {
    case .connected:
      request.isConnected = true
      if request.c != .search { request.timers[1].cancel() }
    case .mayBeConnected:
      if request.c != .search { request.timers[1].cancel() }
    case .headers(let status, let headers):
      request.status = status
      request.answerHeaders = headers
      request.receivedAt = platform.clock.now
      dataArrived(request, server)
      if let end = pauseEnd(status, headers) { pause(server, until: end) }
      onSign?(.answer, Source.host(of: request.url) ?? "")
    case .progress:
      dataArrived(request, server)
    case .done(let body):
      end(request, server, result(of: request, body))
    case .failed(let why):
      let failure: RequestFailure =
        switch why {
        case .offline: .offline
        case .timeout: .timeout
        case .network: .network
        }
      end(request, server, .failure(failure))
    }
  }

  private func dataArrived(_ request: Request, _ server: Server) {
    guard request.c != .search else { return }
    // Data came over a connection, also where the engine has not told of it.
    request.timers[1].cancel()
    request.timers[0].cancel()
    request.timers[0] = waitForData(request, server)
  }

  private func result(of request: Request, _ body: Data) -> Result<Answer, RequestFailure> {
    switch request.status {
    case 200, 304, 404:
      .success(
        Answer(
          status: request.status, headers: request.answerHeaders, body: body,
          receivedAt: request.receivedAt ?? platform.clock.now))
    default: .failure(.status(request.status))
    }
  }

  private func isInProgress(_ request: Request, _ server: Server) -> Bool {
    server.inProgress[request.c]?.contains { $0 === request } == true
  }

  /// Takes a request out, then tells of its end, then sends what waited for its place.
  private func end(_ request: Request, _ server: Server, _ result: Result<Answer, RequestFailure>) {
    guard isInProgress(request, server) else { return }
    takeOut(request, server)
    if let sign = sign(of: request, result) { onSign?(sign, Source.host(of: request.url) ?? "") }
    // Who heard of the sign, or of the answer, may have given the request up.
    for asker in request.askers where !hasEnded && !asker.isCancelled { asker.done(result) }
    sendWaiting(server)
  }

  /// What a failure without an answer says. A server that was reached and stays silent is slow, not away.
  private func sign(of request: Request, _ result: Result<Answer, RequestFailure>) -> NetworkSign? {
    guard request.status == 0, case .failure(let why) = result else { return nil }
    switch why {
    case .offline: return .noConnection
    case .timeout: return request.isConnected ? nil : .silence
    case .network: return .silence
    case .status, .dropped: return nil
    }
  }

  private func takeOut(_ request: Request, _ server: Server) {
    server.inProgress[request.c]?.removeAll { $0 === request }
    for timer in request.timers { timer.cancel() }
    request.timers = []
    request.sent?.cancel()
    request.sent = nil
  }

  private func cancel(_ asker: Asker, of request: Request, _ server: Server) {
    guard !hasEnded else { return }
    asker.isCancelled = true
    request.askers.removeAll { $0 === asker }
    if let other = request.askers.first {
      // One that was sent goes on for the other and counts as before; one that waits for a region alone
      // waits as a region's again.
      if !request.askers.contains(where: { $0.c == request.c }) { move(request, to: other.c, server) }
      return sendWaiting(server)
    }
    if isInProgress(request, server) {
      takeOut(request, server)
      sendWaiting(server)
    } else {
      server.waiting[request.c]?.removeAll { $0 === request }
    }
  }

  // MARK: A server's pause (NETW-9)

  private func pauseEnd(_ status: Int, _ headers: [String: String]) -> Instant? {
    guard status == 429 || status == 503 else { return nil }
    let now = platform.clock.now
    let text = header("Retry-After", of: headers)
    if let end = text.flatMap({ seconds($0).map { now + $0 * 1000 } ?? httpDate($0) }) { return end }
    return status == 429 ? now + 5000 : nil
  }

  private func pause(_ server: Server, until end: Instant) {
    // Of two pauses the later end counts.
    guard end > server.pause?.until ?? platform.clock.now else { return }
    server.pause?.end.cancel()
    let timer = platform.clock.after(end.ms - platform.clock.now.ms, "server pause") { [weak self] in
      server.pause = nil
      self?.sendWaiting(server)
    }
    server.pause = (end, timer)
  }
}

/// The fixed sources of SRC-1.
enum Source {
  static let map = "https://tile.opentopomap.org/"
  static let elevation = "https://tiles.mapterhorn.com/"
  static let search = "https://photon.komoot.io/"

  static func address(_ kind: TileKind, _ key: TileKey) -> String {
    switch kind {
    case .map: "\(map)\(key).png"
    case .elevation: "\(elevation)\(key).webp"
    }
  }

  /// The server of a class of requests; nil for a region's, which go to two.
  static func host(of c: RequestClass) -> String? {
    switch c {
    case .mapTile: host(of: map)
    case .elevationTile: host(of: elevation)
    case .search: host(of: search)
    case .regionTile: nil
    }
  }

  /// The server of an address; nil when it is none of the three (NETW-1).
  static func host(of url: String) -> String? {
    [map, elevation, search].first { url.hasPrefix($0) }.map { String($0.dropFirst("https://".count).dropLast()) }
  }
}

/// The address of a tile (SRC-1), for the stores and the region download.
public func tileAddress(_ kind: TileKind, _ key: TileKey) -> String { Source.address(kind, key) }

// MARK: Headers

/// A header's value, whatever the case of its name.
func header(_ name: String, of headers: [String: String]) -> String? {
  headers.first { $0.key.lowercased() == name.lowercased() }?.value
}

/// A number of seconds as a header writes it, capped so that it can be added to an instant.
func seconds(_ text: String) -> Int64? {
  let words = text.split { " \t".contains($0) }
  guard words.count == 1, let digits = words.first, digits.utf8.allSatisfy({ (48...57).contains($0) }) else {
    return nil
  }
  // RFC 9111 1.2.2: a number too large to hold counts as 2^31.
  return min(Int64(digits) ?? .max, 1 << 31)
}

/// The instant of an HTTP date, in each of the three forms that RFC 9110 5.6.7 asks a reader to take.
func httpDate(_ text: String) -> Instant? {
  let words = text.split { " ,-".contains($0) }.map(String.init)
  let parts: (day: String, month: String, year: String, time: String)
  switch words.count {
  // Sun, 06 Nov 1994 08:49:37 GMT, and Sunday, 06-Nov-94 08:49:37 GMT
  case 6 where words[5] == "GMT": parts = (words[1], words[2], words[3], words[4])
  // Sun Nov  6 08:49:37 1994
  case 5: parts = (words[2], words[1], words[4], words[3])
  default: return nil
  }
  let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  let time = parts.time.split(separator: ":", omittingEmptySubsequences: false).map { Int($0) ?? -1 }
  guard let date = Int(parts.day), (1...31).contains(date), let month = months.firstIndex(of: parts.month),
    var year = Int(parts.year), (0...9999).contains(year), time.count == 3, (0...23).contains(time[0]),
    (0...59).contains(time[1]), (0...60).contains(time[2])
  else { return nil }
  if parts.year.count == 2 { year += year < 70 ? 2000 : 1900 }
  let start = day(of: CivilDate(year: year, month: month + 1, day: date), in: FixedZone()).start
  return start + Int64(time[0] * 3600 + time[1] * 60 + time[2]) * 1000
}

/// Until when an answer is fresh (NETW-5): its `max-age` less its `Age`, else its `Expires`, else 7
/// days.
func freshUntil(_ answer: Answer) -> Instant {
  let directives = (header("Cache-Control", of: answer.headers) ?? "").split(separator: ",")
  for directive in directives {
    let parts = directive.split(separator: "=", maxSplits: 1).map { $0.filter { !" \t\"".contains($0) } }
    guard parts.count == 2, parts[0].lowercased() == "max-age", let maxAge = seconds(parts[1]) else { continue }
    let age = header("Age", of: answer.headers).flatMap(seconds) ?? 0
    return answer.receivedAt + (maxAge - age) * 1000
  }
  if let expires = header("Expires", of: answer.headers) {
    // RFC 9111 5.3: a date that cannot be read, such as `0`, has passed.
    return httpDate(expires) ?? answer.receivedAt
  }
  return answer.receivedAt + 7 * 86_400_000
}
