import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// STATE-2: every part of the app hears of a change of the network, and only of a change.
@MainActor
struct ConnectivityTests {
  @Test func tellsEveryListenerOfEachChangeInOrder() {
    let fake = FakePlatform()
    let connectivity = Connectivity(platform: fake.platform)
    var log: [String] = []
    connectivity.onChange { log.append("first \($0)") }
    connectivity.onChange { log.append("second \($0) \(connectivity.isOnline)") }
    #expect(connectivity.isOnline && log.isEmpty)
    fake.connectivity.set(online: false)
    fake.connectivity.set(online: true)
    #expect(log == ["first false", "second false false", "first true", "second true true"])
    connectivity.shutDown()
    fake.connectivity.set(online: false)
    #expect(log.count == 4)
  }

  @Test func aReportOfTheSameStateIsNoChange() {
    final class Source: ConnectivitySource {
      let listener = Guarded<(@MainActor @Sendable (Bool) -> Void)?>(nil)
      var isOnline: Bool { true }
      func onChange(_ f: @escaping @MainActor (Bool) -> Void) { listener.with { $0 = f } }
    }
    let source = Source()
    var platform = FakePlatform().platform
    platform.connectivity = source
    let connectivity = Connectivity(platform: platform)
    var count = 0
    connectivity.onChange { _ in count += 1 }
    source.listener.with { $0 }?(true)
    #expect(count == 0)
  }
}

/// STATE-2 and decision I7: a network without internet behind it counts as offline, and the app learns
/// of the return by asking for one tile that it needs.
@MainActor
struct WithoutInternetTests {
  private let fake = FakePlatform()
  private let connectivity: Connectivity
  private let scheduler: Scheduler
  private let maps: MapTiles
  private let log = Log()

  private final class Log { var states: [Bool] = [] }

  init() {
    connectivity = Connectivity(platform: fake.platform)
    scheduler = Scheduler(platform: fake.platform)
    let tiles = TileStore(platform: fake.platform, database: try? fake.storage.database("tiles.sqlite"))
    maps = MapTiles(platform: fake.platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity)
    connectivity.onChange { [log] in log.states.append($0) }
  }

  private func elevation() -> Cancel {
    scheduler.request("https://tiles.mapterhorn.com/12/2137/1451.webp", .elevationTile) { _ in }
  }

  /// Shows three map tiles and asks for an elevation tile; everything fails without an answer.
  private func lose(_ failure: HttpFailure = .network) {
    fake.http.answer { _ in .failure(failure) }
    maps.setVisible((0..<3).map { TileKey(z: 12, x: 2137 + $0, y: 1451) })
    fake.settle()
    _ = elevation()
    fake.settle()
  }

  @Test func requestsThatFailAtTwoServersMeanNoInternet() {
    fake.http.answer { _ in .failure(.network) }
    maps.setVisible([TileKey(z: 12, x: 2137, y: 1451)])
    fake.settle()
    #expect(connectivity.isOnline && log.states.isEmpty, "one server may be down")
    _ = elevation()
    fake.settle()
    #expect(!connectivity.isOnline && log.states == [false])
    fake.cleanUp()
  }

  @Test func anAnswerBetweenSaysThatTheInternetIsThere() {
    fake.http.answer {
      $0.url.contains("opentopomap") ? .failure(.network) : .answer(status: 500, headers: [:], body: Data())
    }
    maps.setVisible([TileKey(z: 12, x: 2137, y: 1451)])
    fake.settle()
    _ = elevation()
    fake.settle()
    fake.http.answer { _ in .failure(.network) }
    _ = scheduler.request("https://photon.komoot.io/api/?q=eiger", .search) { _ in }
    fake.settle()
    #expect(connectivity.isOnline && log.states.isEmpty)
    fake.cleanUp()
  }

  /// A server that takes the connection and stays silent is slow, not away; one that cannot be reached
  /// may be.
  @Test(arguments: [true, false])
  func aTimeoutCountsWithoutAConnection(_ isConnected: Bool) {
    maps.setVisible([TileKey(z: 12, x: 2137, y: 1451)])
    fake.settle()
    _ = elevation()
    if isConnected { for call in fake.http.open { call.send(.connected) } }
    fake.advance(20_000)
    #expect(connectivity.isOnline == isConnected)
    fake.cleanUp()
  }

  @Test func oneTileAtATimeIsAskedForUntilOneIsAnswered() {
    lose()
    #expect(!connectivity.isOnline)
    fake.advance(2000)
    let before = fake.http.calls.count
    fake.advance(12_000)
    let asked = fake.http.calls.dropFirst(before).map(\.request.url)
    // Every 4 s, each time another tile.
    #expect(asked.count == 3 && Set(asked).count == 3 && asked.allSatisfy { $0.contains("opentopomap") })

    fake.http.answer { _ in .answer(status: 404, headers: [:], body: Data()) }
    fake.advance(5000)
    #expect(connectivity.isOnline && log.states == [false, true])
    let after = fake.http.calls.count
    #expect(after == before + 3 + 3, "each tile once: none is asked for only to see")
    fake.advance(20_000)
    #expect(fake.http.calls.count == after)
    fake.cleanUp()
  }

  @Test(arguments: [true, false])
  func nothingIsAskedForInTheBackground(_ isLostBefore: Bool) {
    if isLostBefore { lose() }
    connectivity.enteredBackground()
    maps.enteredBackground()
    if !isLostBefore {
      lose()
      _ = scheduler.request("https://photon.komoot.io/api/?q=eiger", .search) { _ in }
      fake.settle()
    }
    #expect(!connectivity.isOnline)
    let before = fake.http.calls.count
    fake.advance(60_000)
    #expect(fake.http.calls.count == before)
    fake.http.answer { _ in .answer(status: 404, headers: [:], body: Data()) }
    connectivity.enteredForeground()
    maps.enteredForeground()
    fake.advance(4000)
    #expect(connectivity.isOnline)
    fake.cleanUp()
  }

  /// Where nothing waits for the internet nothing is asked for; afterwards the checks go on, still at
  /// least 4 s apart.
  @Test func nothingIsAskedForWhileNothingWaitsForTheInternet() {
    lose()
    let isAwaited = Guarded(false)
    connectivity.isAwaited = { isAwaited.with { $0 } }
    connectivity.needChanged()
    let before = fake.http.calls.count
    fake.advance(60_000)
    #expect(fake.http.calls.count == before && !connectivity.isOnline)
    #expect(!fake.clock.waiting.contains("internet check"))
    isAwaited.with { $0 = true }
    connectivity.needChanged()
    fake.settle()
    fake.advance(0)
    #expect(fake.http.calls.count == before + 1, "the last check is long ago")
    for _ in 0..<5 {
      isAwaited.with { $0 = false }
      connectivity.needChanged()
      isAwaited.with { $0 = true }
      connectivity.needChanged()
      fake.advance(700)
    }
    #expect(fake.http.calls.count == before + 1, "not at every change")
    fake.advance(500)
    #expect(fake.http.calls.count == before + 2)
    fake.cleanUp()
  }

  @Test func withoutAPathNothingIsAskedForAndNoTimerRuns() {
    fake.connectivity.set(online: false)
    connectivity.heard(.noConnection, from: "a")
    connectivity.heard(.silence, from: "a")
    connectivity.heard(.silence, from: "b")
    #expect(!fake.clock.waiting.contains("internet check"))
    maps.setVisible([TileKey(z: 12, x: 2137, y: 1451)])
    fake.advance(60_000)
    #expect(fake.http.calls.isEmpty)
    fake.connectivity.set(online: true)
    #expect(connectivity.isOnline && log.states == [false, true])
    fake.cleanUp()
  }

  @Test func theSystemsWordBeginsAnew() {
    lose(.offline)
    #expect(!connectivity.isOnline && log.states == [false])
    fake.connectivity.set(online: false)
    #expect(log.states == [false])
    fake.connectivity.set(online: true)
    #expect(connectivity.isOnline && log.states == [false, true])
    connectivity.shutDown()
    fake.cleanUp()
  }
}

/// Decision I7: a server that is down, and one lost request to another one, do not keep the app offline
/// while any server works (STATE-2, PRIN-2).
@MainActor
struct OneServerDownTests {
  private let fake = FakePlatform()
  private let connectivity: Connectivity
  private let maps: MapTiles
  private let elevation: ElevationStore
  private let down = Guarded<Set<String>>([])
  private let log = Log()

  private final class Log { var states: [Bool] = [] }

  nonisolated private static let map = "opentopomap"
  nonisolated private static let heights = "mapterhorn"
  private static let near = (0..<3).map { TileKey(z: 12, x: 2137 + $0, y: 1445) }

  init() {
    connectivity = Connectivity(platform: fake.platform)
    let scheduler = Scheduler(platform: fake.platform)
    let tiles = TileStore(platform: fake.platform, database: try? fake.storage.database("tiles.sqlite"))
    maps = MapTiles(platform: fake.platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity)
    elevation = ElevationStore(
      platform: fake.platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity)
    connectivity.onChange { [log] in log.states.append($0) }
    // A 404 is an answer: the sea of an elevation tile, a map tile that is not published.
    fake.http.answer { [down] request in
      down.with { $0 }.contains { request.url.contains($0) } ? .failure(.network) : .answer(status: 404)
    }
  }

  private func fails(_ servers: String...) { down.with { $0 = Set(servers) } }

  private func calls(_ server: String) -> [String] {
    fake.http.calls.map(\.request.url).filter { $0.contains(server) }
  }

  /// Whether a need has the three tiles: the sea at each.
  private var hasHeights: Bool {
    var read: [TileHeights] = []
    elevation.read(Self.near, for: .altitude) { read = $0 }
    fake.settle()
    return read.count == 3 && read.allSatisfy { if case .sea = $0 { true } else { false } }
  }

  /// Both servers fail once each: the app is offline.
  private func lose() {
    fails(Self.map, Self.heights)
    maps.setVisible((0..<3).map { TileKey(z: 12, x: 2137 + $0, y: 1451) })
    fake.settle()
    #expect(!hasHeights)
    #expect(!connectivity.isOnline && log.states == [false])
  }

  /// The map's server is down, and one elevation tile was lost on the way: that server is asked first.
  @Test func aLostRequestBesideAServerThatIsDown() {
    lose()
    fails(Self.map)
    fake.advance(5000)
    #expect(connectivity.isOnline && log.states == [false, true], "within 5 s (STATE-2)")
    #expect(hasHeights)

    // The one that is down says nothing of the internet while another has answered since, and its tiles
    // wait longer each time (NETW-8): 1, 2, 4 s and so on in place of every 4 s.
    let before = calls(Self.map).count
    fake.advance(600_000)
    #expect(connectivity.isOnline && log.states == [false, true])
    #expect((21...30).contains(calls(Self.map).count - before))
    fake.cleanUp()
  }

  /// However long the internet was missing: within 5 s of its return, and where one server stays down as soon
  /// as it is the turn of the other.
  @Test(arguments: [(nil, 5000), (map, 9000), (heights, 9000)] as [(String?, Int64)])
  func theAnswerOfAnyServerEndsIt(_ stillDown: String?, _ within: Int64) {
    lose()
    fake.advance(60_000)
    #expect(!connectivity.isOnline)
    fails(stillDown ?? "none")
    fake.advance(within)
    #expect(connectivity.isOnline && log.states == [false, true])
    #expect(hasHeights == (stillDown != Self.heights))
    fake.advance(600_000)
    #expect(connectivity.isOnline && log.states == [false, true])
    fake.cleanUp()
  }

  /// One request every 4 s, of the servers and of their tiles each in turn, for what a need could not have.
  @Test func eachServerIsAskedForWhatWaitsForIt() {
    lose()
    let before = fake.http.calls.count
    fake.advance(24_000)
    let asked = fake.http.calls.dropFirst(before).map(\.request.url)
    #expect(asked.count == 6 && Set(asked).count == 6)
    #expect(asked.map { $0.contains(Self.heights) } == [true, false, true, false, true, false])
    // Nobody needs these heights any more.
    elevation.needChanged(.altitude)
    fake.advance(12_000)
    let after = fake.http.calls.dropFirst(before + 6).map(\.request.url)
    #expect(after.count == 3 && after.allSatisfy { $0.contains(Self.map) })
    fake.cleanUp()
  }

  /// A failure while the app asks for the internet leaves the tile with those who lack it.
  @Test func aTileThatFailedAgainIsStillMissed() {
    lose()
    fake.advance(20_000)
    #expect(!hasHeights)
    fails(Self.map)
    // Two servers take turns.
    fake.advance(9000)
    #expect(connectivity.isOnline && hasHeights)
    // The tile whose answer said so is kept: each was asked for once after the return at most.
    let asked = calls(Self.heights).count
    elevation.memoryWarning()
    #expect(hasHeights && calls(Self.heights).count == asked)
    fake.cleanUp()
  }
}
