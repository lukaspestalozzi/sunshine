import Foundation
import SunshineAgent
import SunshineCore
import Testing

@testable import SunshineHarness

/// The rules of STEPS 6.2 on their own: requests go in by hand, answers are read.
@MainActor
@Suite("The answer rules")
struct NetworkRulesTests {
  let rules = NetworkRules()
  let servers = Servers()

  private static func filter(_ what: RequestFilter.What, next: Int? = nil) -> RequestFilter {
    RequestFilter(what: what, next: next)
  }
  private static let interlaken = "https://tiles.mapterhorn.com/12/2137/1445.webp"
  private static let search = "https://photon.komoot.io/api/?q=eig"

  /// The requests of the test, in the order of their sending.
  private final class Sent {
    var log = RequestLog()
  }
  private let sent = Sent()

  private func send(_ url: String, _ headers: [String: String] = [:], at ms: Int64 = 0) throws -> (
    LoggedRequest, ServerAnswer
  ) {
    let request = sent.log.add(url: url, headers: headers, at: Instant(ms: ms), launch: 1)
    let plain = try servers.defaultAnswer(request)
    return (request, try rules.answer(request, plain: plain, now: Instant(ms: ms), isReleasing: false))
  }
  private func release(_ r: LoggedRequest, at ms: Int64) throws -> ServerAnswer {
    try rules.answer(r, plain: try servers.defaultAnswer(r), now: Instant(ms: ms), isReleasing: true)
  }
  private func status(_ a: ServerAnswer) -> Int? {
    if case .answer(let status, _, _) = a.outcome { status } else { nil }
  }
  private func headers(_ a: ServerAnswer) -> [String: String] {
    if case .answer(_, let headers, _) = a.outcome { headers } else { [:] }
  }
  private func body(_ a: ServerAnswer) -> Data {
    if case .answer(_, _, let body) = a.outcome { body } else { Data() }
  }

  @Test("without a rule the plain answer stays")
  func plain() throws {
    let (request, answer) = try send(Self.interlaken)
    #expect(answer == (try servers.defaultAnswer(request)))
  }

  @Test("the latest rule that names the request decides, for each aspect")
  func latest() throws {
    try rules.add(.status(500, nil), for: Self.filter(.server(.elevation)))
    try rules.add(.delay(2000), for: Self.filter(.tiles(.elevation, zooms: nil)))
    try rules.add(.status(404, nil), for: Self.filter(.tiles(.elevation, zooms: 12...13)))
    try rules.add(.status(403, nil), for: Self.filter(.tiles(.elevation, zooms: 14...14)))
    let (_, answer) = try send(Self.interlaken)
    #expect(status(answer) == 404 && answer.delayMs == 2000 && body(answer).isEmpty)
    #expect(status(try send(Self.search).1) == 200)
  }

  @Test("an error has its own header, and none of step 16")
  func headersOfErrors() throws {
    try rules.add(.header(try .init("ETag: \"v1\"")), for: Self.filter(.server(.elevation)))
    try rules.add(.status(429, try .init("Retry-After: 30")), for: Self.filter(.server(.elevation), next: 1))
    #expect(headers(try send(Self.interlaken).1) == ["Access-Control-Allow-Origin": "*", "Retry-After": "30"])
    #expect(headers(try send(Self.interlaken).1)["ETag"] == "\"v1\"")
  }

  @Test("headers of different names add up; one of the same name takes the place of the other")
  func headersAddUp() throws {
    try rules.add(.header(try .init("Cache-Control: max-age=60")), for: Self.filter(.searches))
    try rules.add(.header(try .init("Age: 30")), for: Self.filter(.searches))
    try rules.add(.header(try .init("cache-control: no-store")), for: Self.filter(.searches))
    #expect(
      headers(try send(Self.search).1) == [
        "Access-Control-Allow-Origin": "*", "Content-Type": "application/json", "Age": "30",
        "cache-control": "no-store",
      ])
  }

  @Test("`the next n` rule takes the n requests sent after it, also where a later rule decides")
  func next() throws {
    try rules.add(.status(429, nil), for: Self.filter(.server(.elevation), next: 2))
    _ = try send(Self.search)
    #expect(status(try send(Self.interlaken).1) == 429)
    try rules.add(.status(503, nil), for: Self.filter(.server(.elevation), next: 1))
    #expect(status(try send(Self.interlaken).1) == 503)
    #expect(status(try send(Self.interlaken).1) == 200)
  }

  @Test("step 14 removes the rules given before for its requests, not the ones after it")
  func normal() throws {
    try rules.add(.status(500, nil), for: Self.filter(.server(.elevation)))
    try rules.add(.delay(1000), for: Self.filter(.server(.elevation)))
    try rules.add(.normal, for: Self.filter(.one(.tile(.elevation, TileKey(z: 12, x: 2137, y: 1445)))))
    let (_, answer) = try send(Self.interlaken)
    #expect(status(answer) == 200 && answer.delayMs == 0)
    let (_, other) = try send("https://tiles.mapterhorn.com/12/2137/1446.webp")
    #expect(status(other) == 500 && other.delayMs == 1000)
    try rules.add(.delay(3000), for: Self.filter(.server(.elevation)))
    #expect(try send(Self.interlaken).1.delayMs == 3000)
  }

  @Test("a held request gets its other rules when it is released; its delay counts from its sending")
  func held() throws {
    try rules.add(.status(404, nil), for: Self.filter(.server(.elevation), next: 1))
    try rules.add(.delay(5000), for: Self.filter(.server(.elevation)))
    try rules.add(.silence, for: Self.filter(.server(.elevation)))
    let (request, answer) = try send(Self.interlaken, at: 1000)
    #expect(answer.outcome == .silence)
    #expect(status(try release(request, at: 3000)) == 404)
    #expect(try release(request, at: 3000).delayMs == 3000)
    #expect(try release(request, at: 9000).delayMs == 0)
    try rules.add(.status(500, nil), for: Self.filter(.server(.elevation)))
    #expect(status(try release(request, at: 9000)) == 500)
    // The next request is not the first one any more.
    try rules.add(.normal, for: Self.filter(.server(.elevation)))
    #expect(status(try send(Self.interlaken).1) == 200)
  }

  @Test("a request without a connection is not answered by step 13, whatever the rules are then")
  func refused() throws {
    try rules.add(.refusal, for: Self.filter(.searches))
    let (request, answer) = try send(Self.search)
    #expect(answer.outcome == .refused)
    try rules.add(.normal, for: Self.filter(.searches))
    #expect(try release(request, at: 0).outcome == .refused)
  }

  @Test("a network error comes at once, whatever the delay")
  func failure() throws {
    try rules.add(.networkError, for: Self.filter(.searches))
    try rules.add(.delay(5000), for: Self.filter(.searches))
    #expect(try send(Self.search).1 == ServerAnswer(.failure(.network)))
  }

  @Test("a conditional request that names what the server has gets 304 with the rules' headers")
  func conditional() throws {
    try rules.add(.header(try .init("ETag: \"v1\"")), for: Self.filter(.server(.elevation)))
    try rules.add(
      .header(try .init("Last-Modified: Sun, 21 Dec 2025 10:00:00 GMT")), for: Self.filter(.server(.elevation)))
    try rules.add(.header(try .init("Cache-Control: max-age=60")), for: Self.filter(.server(.elevation)))
    let (_, same) = try send(Self.interlaken, ["if-none-match": "\"v1\""])
    #expect(status(same) == 304 && body(same).isEmpty)
    #expect(
      headers(same) == [
        "Access-Control-Allow-Origin": "*", "ETag": "\"v1\"", "Last-Modified": "Sun, 21 Dec 2025 10:00:00 GMT",
        "Cache-Control": "max-age=60",
      ])
    let since = { (date: String) in ["If-Modified-Since": date] }
    #expect(status(try send(Self.interlaken, since("Sun, 21 Dec 2025 10:00:00 GMT")).1) == 304)
    #expect(status(try send(Self.interlaken, since("Mon, 22 Dec 2025 09:00:00 GMT")).1) == 304)
    #expect(status(try send(Self.interlaken, since("Sun, 21 Dec 2025 09:59:59 GMT")).1) == 200)
    #expect(status(try send(Self.interlaken, ["If-None-Match": "\"v2\""]).1) == 200)
  }

  @Test("a tile that changes gets other content and other validators; a rule given later stays")
  func changes() throws {
    let all = Self.filter(.server(.elevation))
    let key = TileKey(z: 12, x: 2137, y: 1445)
    try rules.add(.header(try .init("ETag: \"v1\"")), for: all)
    try rules.add(.header(try .init("Last-Modified: Sun, 21 Dec 2025 10:00:00 GMT")), for: all)
    let before = try send(Self.interlaken).1
    let noon = Instant(ms: 1_766_314_800_000)
    rules.change(.elevation, key, at: noon)
    let after = try send(Self.interlaken, ["If-None-Match": "\"v1\""]).1
    #expect(status(after) == 200)
    #expect(headers(after)["ETag"] == "\"v1-1\"")
    #expect(headers(after)["Last-Modified"] == "Sun, 21 Dec 2025 11:00:00 GMT")
    let heights = { (a: ServerAnswer) in try decodeElevationTile(body(a), key: key).heights }
    #expect(try heights(before).allSatisfy { $0 == 500 } && heights(after).allSatisfy { $0 == 501 })
    // At one instant twice: the date still differs.
    rules.change(.elevation, key, at: Instant(ms: 0))
    rules.change(.elevation, key, at: Instant(ms: 0))
    #expect(headers(try send(Self.interlaken).1)["Last-Modified"] == "Sun, 21 Dec 2025 10:00:03 GMT")
    try rules.add(.header(try .init("ETag: \"v2\"")), for: all)
    #expect(headers(try send(Self.interlaken).1)["ETag"] == "\"v2\"")
    #expect(headers(try send("https://tiles.mapterhorn.com/12/2137/1446.webp").1)["ETag"] == "\"v2\"")
  }

  @Test("what a server would answer for a tile, without a request")
  func stored() throws {
    let key = TileKey(z: 12, x: 2137, y: 1445)
    try rules.add(.status(500, nil), for: Self.filter(.server(.elevation), next: 1))
    try rules.add(.header(try .init("ETag: \"v1\"")), for: Self.filter(.server(.elevation)))
    let answer = try #require(try rules.tile(.elevation, key, plain: servers.defaultAnswer))
    #expect(answer.status == 200 && answer.headers["ETag"] == "\"v1\"" && !answer.body.isEmpty)
    #expect(status(try send(Self.interlaken).1) == 500)
    try rules.add(.silence, for: Self.filter(.server(.elevation)))
    #expect(try rules.tile(.elevation, key, plain: servers.defaultAnswer) == nil)
  }

  @Test("a rule that such requests cannot have is refused")
  func unfit() throws {
    let refused: [(NetworkRules.Rule, RequestFilter.What)] = [
      (.places(Data()), .server(.maps)), (.fileSize(kib: 5), .searches), (.defect(.pixel(1)), .server(.maps)),
      (.defect(.undecodableFile), .searches), (.status(42, nil), .searches),
    ]
    for (rule, what) in refused { #expect(throws: StepError.self) { try rules.add(rule, for: Self.filter(what)) } }
    #expect(throws: StepError.self) { try NetworkRules.Header("max-age") }
  }
}

@Suite("The dates of HTTP headers")
struct HTTPDateTests {
  @Test("written and read", arguments: ["Sun, 21 Dec 2025 10:00:00 GMT", "Thu, 01 Jan 1970 00:00:00 GMT"])
  func both(_ date: String) throws { #expect(HTTPDate.write(try #require(HTTPDate.read(date))) == date) }

  @Test("the 21st of December 2025, 11:00 UTC is a known instant")
  func known() { #expect(HTTPDate.read("Sun, 21 Dec 2025 11:00:00 GMT") == Instant(ms: 1_766_314_800_000)) }

  @Test("another form is no date")
  func none() { #expect(HTTPDate.read("2025-12-21") == nil && HTTPDate.read("Sun, 21 Dez 2025 10:00:00 GMT") == nil) }
}
