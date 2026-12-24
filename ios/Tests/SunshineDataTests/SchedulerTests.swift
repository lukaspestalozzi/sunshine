import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// NETW-1 to NETW-6 and NETW-9: what goes to the servers, when, and what an answer means.
@MainActor
struct SchedulerTests {
  private let fake = FakePlatform()
  private let scheduler: Scheduler

  init() {
    scheduler = Scheduler(platform: fake.platform)
  }

  nonisolated private static func map(_ x: Int) -> String { "https://tile.opentopomap.org/13/\(x)/2891.png" }
  nonisolated private static func elevation(_ x: Int) -> String {
    "https://tiles.mapterhorn.com/12/\(x)/1445.webp"
  }
  nonisolated private static let search = "https://photon.komoot.io/api/?q=eiger"

  private final class Log { var results: [Result<Answer, RequestFailure>] = [] }

  @discardableResult
  private func ask(_ url: String, _ c: RequestClass, _ log: Log? = nil) -> Ticket {
    scheduler.ask(url, c) { log?.results.append($0) }
  }

  private func failures(_ log: Log) -> [RequestFailure] {
    log.results.compactMap { if case .failure(let why) = $0 { why } else { nil } }
  }

  @Test func everyRequestNamesTheAppInPlaceOfALibrary() {
    _ = scheduler.request(Self.map(1), .mapTile, headers: ["User-Agent": "library", "If-None-Match": "v1"]) { _ in }
    #expect(
      fake.http.calls.map(\.request) == [
        HttpRequest(
          url: Self.map(1),
          headers: [
            "User-Agent": "Sunshine/0.1.0 (iOS; com.sunshine.app)", "Accept-Language": "*", "If-None-Match": "v1",
          ])
      ])
  }

  @Test(arguments: [
    "http://tile.opentopomap.org/1/1/1.png", "https://example.com/1/1/1.png",
    "https://tile.opentopomap.org.example.com/1/1/1.png",
  ])
  func nothingGoesToAnotherServerOrWithoutTLS(_ url: String) {
    let log = Log()
    ask(url, .mapTile, log)
    fake.settle()
    #expect(fake.http.calls.isEmpty)
    #expect(failures(log) == [.network])
  }

  @Test(arguments: [(RequestClass.mapTile, 20), (.elevationTile, 5), (.regionTile, 2), (.search, 1)])
  func aClassHasItsLimitAndTheRestWaitsInOrder(_ c: RequestClass, _ limit: Int) {
    for x in 0..<limit + 2 { ask(Self.elevation(x), c) }
    #expect(fake.http.open.count == limit)
    fake.http.open[0].answer()
    fake.settle()
    #expect(fake.http.open.count == limit)
    #expect(fake.http.calls.last?.request.url == Self.elevation(limit))
  }

  @Test func browsingDoesNotWaitForARegionNorOneServerForAnother() {
    for x in 0..<4 {
      ask(Self.map(x), .regionTile)
      ask(Self.elevation(x), .regionTile)
    }
    #expect(fake.http.open.count == 4)
    for x in 10..<40 {
      ask(Self.map(x), .mapTile)
      ask(Self.elevation(x), .elevationTile)
    }
    #expect(fake.http.open.count == 4 + 20 + 5)
  }

  @Test func aRegionStartsAtMostFiveRequestsInAnySecond() {
    fake.http.answer { _ in .answer() }
    for x in 0..<12 { ask(Self.map(x), .regionTile) }
    fake.settle()
    #expect(fake.http.calls.count == 5)
    fake.advance(999)
    #expect(fake.http.calls.count == 5)
    fake.advance(1)
    #expect(fake.http.calls.count == 10)
    fake.advance(1000)
    #expect(fake.http.calls.count == 12)
  }

  // MARK: A tile that the map and a region need (NETW-3)

  @Test(arguments: [
    (map(1), RequestClass.mapTile, RequestClass.regionTile), (map(1), .regionTile, .mapTile),
    (elevation(1), .elevationTile, .regionTile), (elevation(1), .regionTile, .elevationTile),
  ])
  func aTileThatBrowsingAndARegionNeedIsRequestedOnce(_ url: String, _ first: RequestClass, _ second: RequestClass) {
    let (a, b) = (Log(), Log())
    ask(url, first, a)
    ask(url, second, b)
    #expect(fake.http.calls.count == 1)
    fake.http.open[0].answer(body: Data("tile".utf8))
    fake.settle()
    #expect(a.results.count == 1 && a.results == b.results && failures(a).isEmpty)
    // Later it is another request.
    ask(url, second)
    #expect(fake.http.calls.count == 2)
  }

  @Test func aConditionalRequestIsNotSharedWithAPlainOne() {
    _ = scheduler.request(Self.map(1), .mapTile, headers: ["If-None-Match": "v1"]) { _ in }
    ask(Self.map(1), .regionTile)
    #expect(fake.http.calls.count == 2)
  }

  @Test(arguments: [true, false]) func aSharedRequestThatWasSentGoesOnForTheOther(_ regionStays: Bool) {
    let (map, region) = (Log(), Log())
    let ofRegion = ask(Self.map(1), .regionTile, region)
    let ofMap = ask(Self.map(1), .mapTile, map)
    #expect(!ofMap.dropIfUnsent())
    (regionStays ? ofMap : ofRegion).cancel.cancel()
    #expect(fake.http.open.count == 1)
    fake.http.open[0].answer()
    fake.settle()
    #expect(region.results.count == (regionStays ? 1 : 0) && map.results.count == (regionStays ? 0 : 1))
    // Without the other one it ends.
    let again = [ask(Self.map(2), .mapTile), ask(Self.map(2), .regionTile)]
    for ticket in again { ticket.cancel.cancel() }
    #expect(fake.http.open.isEmpty && fake.http.calls.count == 2)
  }

  /// NETW-4: the map does not wait behind the region's other tiles, and the region's limits hold.
  @Test func theMapTakesATileOutOfTheRegionsQueueAndGivesItBack() {
    for x in 0..<6 { ask(Self.map(x), .regionTile) }
    #expect(fake.http.calls.map(\.request.url) == (0..<2).map(Self.map))
    ask(Self.map(4), .mapTile)
    #expect(fake.http.calls.last?.request.url == Self.map(4) && fake.http.open.count == 3)
    // With all of the map's places taken it waits as one of the map's.
    for x in 20..<39 { ask(Self.map(x), .mapTile) }
    #expect(fake.http.open.count == 2 + 20)
    let log = Log()
    let waiting = ask(Self.map(3), .mapTile, log)
    #expect(fake.http.open.count == 2 + 20)
    #expect(waiting.dropIfUnsent() && !waiting.dropIfUnsent())
    // The region has it again, at its old place and within its own limit.
    #expect(fake.http.open.count == 2 + 20)
    for x in 2...3 {
      fake.http.open[0].answer()
      fake.settle()
      #expect(fake.http.calls.last?.request.url == Self.map(x))
    }
    #expect(log.results.isEmpty)
  }

  @Test func whenTheInternetGoesASharedRequestStillWaitsForTheRegion() {
    for x in 20..<40 { ask(Self.map(x), .mapTile) }
    for x in 0..<2 { ask(Self.map(x), .regionTile) }
    let (map, region) = (Log(), Log())
    ask(Self.map(2), .mapTile, map)
    ask(Self.map(2), .regionTile, region)
    scheduler.wentOffline()
    fake.settle()
    #expect(failures(map) == [.offline] && region.results.isEmpty)
    fake.http.open.first { $0.request.url == Self.map(0) }?.answer()
    fake.settle()
    #expect(fake.http.calls.last?.request.url == Self.map(2))
  }

  // MARK: Timeouts (NETW-6)

  @Test(arguments: [
    (map(1), RequestClass.mapTile, Int64(10_000)), (elevation(1), .elevationTile, 20_000),
    (map(1), .regionTile, 10_000), (elevation(1), .regionTile, 20_000), (search, .search, 10_000),
  ])
  func silenceAfterTheConnectionFails(_ url: String, _ c: RequestClass, _ limit: Int64) {
    let log = Log()
    ask(url, c, log)
    fake.http.open[0].send(.connected)
    fake.advance(limit - 1)
    #expect(log.results.isEmpty)
    fake.advance(1)
    #expect(failures(log) == [.timeout])
    #expect(fake.http.calls[0].isCancelled)
  }

  @Test func aTileWithoutAConnectionFailsAfterTenSeconds() {
    let log = Log()
    ask(Self.elevation(1), .elevationTile, log)
    fake.advance(9_999)
    #expect(log.results.isEmpty)
    fake.advance(1)
    #expect(failures(log) == [.timeout])
  }

  /// On a connection that the engine kept open for longer than it can vouch for: a slow answer is no missing
  /// connection, and silence to the end says that the server is away, as without one.
  @Test func aTileOnAKeptConnectionHasItsWholeTime() {
    let log = Log()
    var signs: [NetworkSign] = []
    scheduler.onSign = { sign, _ in signs.append(sign) }
    for x in 1...2 { ask(Self.elevation(x), .elevationTile, log) }
    for call in fake.http.open { call.send(.mayBeConnected) }
    fake.advance(19_000)
    #expect(log.results.isEmpty)
    fake.http.open[0].answer(body: Data("tile".utf8))
    fake.advance(999)
    #expect(log.results.count == 1 && failures(log).isEmpty && signs == [.answer])
    fake.advance(1)
    #expect(failures(log) == [.timeout] && signs == [.answer, .silence])
  }

  @Test func dataStartsTheWaitForATileAgainButNotForASearch() {
    let (tile, search) = (Log(), Log())
    ask(Self.map(1), .mapTile, tile)
    ask(Self.search, .search, search)
    for call in fake.http.open { call.send(.headers(status: 200, [:])) }
    for step in 1...4 {
      fake.advance(9_000)
      for call in fake.http.open { call.send(.progress(bytes: step)) }
    }
    fake.settle()
    #expect(tile.results.isEmpty)
    #expect(failures(search) == [.timeout])
    fake.advance(10_000)
    #expect(failures(tile) == [.timeout])
  }

  // MARK: Answers

  @Test func onlyThreeStatusesAreAnswers() throws {
    let log = Log()
    let statuses = [200, 304, 404, 204, 301, 401, 403, 500, 503]
    for (x, status) in statuses.enumerated() {
      ask(Self.map(x), .mapTile, log)
      fake.http.open[0].answer(status, headers: ["ETag": "v1"], body: Data("tile".utf8))
      fake.settle()
    }
    #expect(try log.results.prefix(3).map { try $0.get().status } == [200, 304, 404])
    #expect(failures(log) == statuses.dropFirst(3).map { .status($0) })
    let answer = try log.results[0].get()
    #expect(answer.body == Data("tile".utf8) && answer.headers == ["ETag": "v1"])
    #expect(answer.receivedAt == fake.clock.now)
  }

  @Test func aCancelledRequestGivesItsPlaceToTheNextAndSaysNothing() {
    let log = Log()
    let tickets = (0..<7).map { ask(Self.elevation($0), .elevationTile, log) }
    tickets[5].cancel.cancel()
    tickets[0].cancel.cancel()
    #expect(fake.http.calls.map { $0.request.url } == [0, 1, 2, 3, 4, 6].map(Self.elevation))
    #expect(fake.http.calls[0].isCancelled)
    fake.settle()
    #expect(log.results.isEmpty)
  }

  @Test func onlyAnUnsentRequestIsDropped() {
    let log = Log()
    let tickets = (0..<6).map { ask(Self.elevation($0), .elevationTile, log) }
    #expect(!tickets[0].dropIfUnsent())
    #expect(tickets[5].dropIfUnsent())
    #expect(!tickets[5].dropIfUnsent())
    for call in fake.http.open { call.answer() }
    fake.settle()
    #expect(log.results.count == 5)
    #expect(fake.http.calls.count == 5)
  }

  // MARK: Without a network

  @Test func offlineARequestFailsUnsentButNotInsideTheCall() {
    fake.connectivity.set(online: false)
    let log = Log()
    ask(Self.map(1), .mapTile, log)
    let cancelled = ask(Self.map(2), .mapTile, log)
    #expect(log.results.isEmpty)
    cancelled.cancel.cancel()
    fake.settle()
    #expect(failures(log) == [.offline])
    #expect(fake.http.calls.isEmpty)
  }

  @Test func whatWaitsFailsWhenTheNetworkGoesAlsoDuringAPause() {
    let log = Log()
    ask(Self.elevation(1), .elevationTile)
    fake.http.open[0].answer(429, headers: ["Retry-After": "600"])
    fake.settle()
    ask(Self.elevation(2), .elevationTile, log)
    fake.connectivity.set(online: false)
    scheduler.wentOffline()
    fake.settle()
    #expect(failures(log) == [.offline])
  }

  // MARK: A server's pause (NETW-9)

  private func pause(_ status: Int, _ headers: [String: String]) -> Int64? {
    ask(Self.elevation(0), .elevationTile)
    fake.http.open[0].answer(status, headers: headers)
    fake.settle()
    return scheduler.pausedUntil(host: "tiles.mapterhorn.com").map { $0 - fake.clock.now }
  }

  @Test(
    arguments: [
      (429, [:], 5000), (429, ["retry-after": "30"], 30_000), (503, ["Retry-After": "30"], 30_000),
      (503, ["Retry-After": "Sun, 21 Dec 2025 12:00:20 GMT"], 20_000), (429, ["Retry-After": "soon"], 5000),
      (503, [:], nil), (503, ["Retry-After": "soon"], nil), (500, ["Retry-After": "30"], nil),
      (429, ["Retry-After": "0"], nil), (429, ["Retry-After": "99999999999999999999"], 2_147_483_648_000),
    ] as [(Int, [String: String], Int64?)])
  func aServerIsPausedForAsLongAsItSays(_ status: Int, _ headers: [String: String], _ ms: Int64?) {
    #expect(pause(status, headers) == ms)
  }

  @Test func aPauseHoldsItsServerOnlyAndWhatWaitsHasNotFailed() {
    #expect(pause(429, [:]) == 5000)
    let log = Log()
    let dropped = ask(Self.elevation(1), .elevationTile, log)
    ask(Self.elevation(2), .regionTile, log)
    ask(Self.map(3), .mapTile, log)
    #expect(fake.http.calls.map { $0.request.url } == [Self.elevation(0), Self.map(3)])
    dropped.cancel.cancel()
    fake.advance(4999)
    #expect(fake.http.calls.count == 2)
    fake.advance(1)
    #expect(fake.http.calls.map { $0.request.url } == [Self.elevation(0), Self.map(3), Self.elevation(2)])
    #expect(log.results.isEmpty)
    #expect(scheduler.pausedUntil(host: "tiles.mapterhorn.com") == nil)
  }

  @Test func ofTwoPausesTheLaterEndCounts() {
    for x in 0..<2 { ask(Self.elevation(x), .elevationTile) }
    let calls = fake.http.open
    calls[0].answer(429, headers: ["Retry-After": "30"])
    calls[1].answer(429)
    fake.settle()
    #expect(scheduler.pausedUntil(host: "tiles.mapterhorn.com") == fake.clock.now + 30_000)
  }

  @Test func afterTheEndNothingCallsBackAndNoTimerIsLeft() {
    let log = Log()
    _ = pause(429, [:])
    for x in 0..<25 { ask(Self.map(x), .mapTile, log) }
    ask(Self.map(30), .regionTile, log)
    scheduler.shutDown()
    ask(Self.map(31), .mapTile, log)
    #expect(fake.clock.waiting.isEmpty)
    #expect(fake.http.open.isEmpty)
    fake.advance(60_000)
    #expect(log.results.isEmpty)
  }

  // MARK: Headers

  @Test(arguments: [
    "Sun, 06 Nov 1994 08:49:37 GMT", "Sunday, 06-Nov-94 08:49:37 GMT", "Sun Nov  6 08:49:37 1994",
  ])
  func aDateIsReadInEachFormOfHTTP(_ text: String) {
    #expect(httpDate(text) == Instant(ms: 784_111_777_000))
  }

  @Test(arguments: ["", "0", "-1", "Sun, 06 Nov 1994 25:49:37 GMT", "Sun, 06 Foo 1994 08:49:37 GMT", "tomorrow"])
  func whatIsNoDateIsNone(_ text: String) {
    #expect(httpDate(text) == nil)
  }

  /// NETW-5: `max-age` less `Age`, else `Expires`, else 7 days; in seconds from the receipt.
  @Test(
    arguments: [
      ([:], 7 * 86_400), (["cache-control": "public, max-age=60"], 60), (["Cache-Control": "Max-Age=\"60\""], 60),
      (["Cache-Control": "max-age=60", "Age": "30"], 30), (["Cache-Control": "max-age=60", "Age": "90"], -30),
      (["Cache-Control": "max-age=60", "Expires": "Mon, 22 Dec 2025 12:00:00 GMT"], 60),
      (["Cache-Control": "s-maxage=60"], 7 * 86_400), (["Cache-Control": "no-cache"], 7 * 86_400),
      (["Expires": "Sun, 21 Dec 2025 13:00:00 GMT"], 3600), (["Expires": "0"], 0),
      (["Cache-Control": "public", "Expires": "Sun, 21 Dec 2025 13:00:00 GMT", "Age": "30"], 3600),
    ] as [([String: String], Int64)])
  func anAnswerIsFreshForAsLongAsItSays(_ headers: [String: String], _ seconds: Int64) {
    let now = fake.clock.now
    let answer = Answer(status: 200, headers: headers, body: Data(), receivedAt: now)
    #expect(freshUntil(answer) - now == seconds * 1000)
  }
}
