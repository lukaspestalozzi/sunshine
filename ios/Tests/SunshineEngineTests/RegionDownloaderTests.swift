import Foundation
import SunshineCore
import SunshineData
import SunshinePlatform
import Synchronization
import Testing

@testable import SunshineEngine

/// The regions' records, the tiles and the downloader over a fake platform and a real database.
@MainActor
final class DownloadRig {
  let fake = FakePlatform()
  private(set) var tiles: TileStore
  private(set) var records: Regions
  private(set) var connectivity: Connectivity
  private(set) var downloader: RegionDownloader
  private var scheduler: Scheduler
  /// Internal to the data layer: `MapTiles` joins the requests' signs and `Connectivity`.
  private var mapTiles: MapTiles

  nonisolated static let elevationTile = EngineRig.tile(500)
  nonisolated static let mapTile: Data = {
    func chunk(_ type: String, _ body: [UInt8]) -> [UInt8] {
      [0, 0, 0, UInt8(body.count)] + Array(type.utf8) + body + [0, 0, 0, 0]
    }
    return Data(
      [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] + chunk("IHDR", [0, 0, 1, 0, 0, 0, 1, 0, 8, 2, 0, 0, 0])
        + chunk("IDAT", [1, 2, 3]) + chunk("IEND", []))
  }()

  init() throws {
    (tiles, records, connectivity, scheduler, mapTiles, downloader) = try Self.build(fake)
    fake.http.answer { Self.normally($0) }
  }

  private static func build(
    _ fake: FakePlatform
  ) throws -> (TileStore, Regions, Connectivity, Scheduler, MapTiles, RegionDownloader) {
    let database = try fake.storage.database("tiles.sqlite")
    let connectivity = Connectivity(platform: fake.platform)
    let scheduler = Scheduler(platform: fake.platform)
    let tiles = TileStore(platform: fake.platform, database: database)
    let records = Regions(platform: fake.platform, database: database)
    let mapTiles = MapTiles(platform: fake.platform, tiles: tiles, scheduler: scheduler, connectivity: connectivity)
    let downloader = RegionDownloader(
      platform: fake.platform, records: records, tiles: tiles, scheduler: scheduler, connectivity: connectivity)
    return (tiles, records, connectivity, scheduler, mapTiles, downloader)
  }

  nonisolated static func normally(_ request: HttpRequest) -> ScriptedAnswer {
    .answer(body: request.url.hasSuffix(".webp") ? elevationTile : mapTile)
  }

  /// The process ends without a word to the app, and the app starts again.
  func restart() throws {
    downloader.shutDown()
    scheduler.shutDown()
    connectivity.shutDown()
    fake.settle()
    fake.storage.closeAll()
    (tiles, records, connectivity, scheduler, mapTiles, downloader) = try Self.build(fake)
    downloader.resume()
    fake.settle()
  }

  static func plan(_ map: Range<Int>, _ elevation: Range<Int> = 0..<0) -> RegionPlan {
    RegionPlan(
      mapTiles: map.map { TileKey(z: 13, x: $0, y: 2891) },
      elevationTiles: elevation.map { TileKey(z: 12, x: $0, y: 1445) })
  }

  /// The user adds a region.
  func add(_ map: Range<Int>, _ elevation: Range<Int> = 0..<0) {
    let area = OverlayArea(centre: LatLon(lat: 46.6863, lon: 7.8632), mapZoom: 13, widthPt: 393, heightPt: 852)
    downloader.add(area: area, plan: Self.plan(map, elevation))
    fake.settle()
  }

  func returnToTheFront() {
    connectivity.enteredForeground()
    downloader.enteredForeground()
    fake.settle()
  }

  func goToTheBackground() {
    connectivity.enteredBackground()
    downloader.enteredBackground()
    fake.settle()
  }

  var statuses: [RegionStatus] { downloader.regions.map(\.status) }
  /// `map 7`, `elevation 7`: the columns of the requested tiles, in order.
  var requests: [String] {
    fake.http.calls.map { call in
      (call.request.url.contains("mapterhorn") ? "elevation " : "map ") + call.request.url.split(separator: "/")[3]
    }
  }
  func sizes() -> [TileKind: Int64] {
    var sizes: [TileKind: Int64] = [:]
    tiles.sizes { sizes = $0 }
    fake.settle()
    return sizes
  }

  /// When the tile was requested, in seconds from now on, while the time passes.
  func times(of tile: String, for seconds: Int) -> [Double] {
    var times: [Double] = []
    var count = requests.count
    for tenth in 1...seconds * 10 {
      fake.advance(100)
      let new = requests[count...]
      count += new.count
      times += new.filter { $0 == tile }.map { _ in Double(tenth) / 10 }
    }
    return times
  }
}

/// REG-5, NETW-4, NETW-6, NETW-8, KEEP-3 and APPLE-3.
@MainActor
struct RegionDownloaderTests {
  private static let today = CivilDate(year: 2025, month: 12, day: 21)
  private static let map = Int64(DownloadRig.mapTile.count)
  private static let elevation = Int64(DownloadRig.elevationTile.count)

  private let rig: DownloadRig
  private var fake: FakePlatform { rig.fake }

  init() throws { rig = try DownloadRig() }

  // MARK: Progress

  @Test func aRegionDownloadsItsMapThenItsElevationUntilItIsComplete() {
    var told = 0
    rig.downloader.observe { told += 1 }
    rig.add(0..<10, 0..<4)
    // 5 requests in a second.
    #expect(rig.requests == (0..<5).map { "map \($0)" })
    #expect(rig.statuses == [.downloading(percent: 35)])
    #expect(rig.downloader.isDownloading)
    fake.advance(999)
    #expect(rig.requests.count == 5)
    fake.advance(1)
    #expect(rig.requests == (0..<10).map { "map \($0)" } + (0..<4).map { "elevation \($0)" })
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 10 * Self.map + 4 * Self.elevation)])
    #expect(!rig.downloader.isDownloading)
    #expect(rig.requests.count == 14 && Set(rig.requests).count == 14)
    #expect(told > 3)
  }

  @Test func atMostTwoRequestsAreInProgressAtAServer() {
    fake.http.answer { $0.url.hasSuffix(".png") ? nil : DownloadRig.normally($0) }
    rig.add(0..<10, 0..<10)
    fake.advance(9900)
    #expect(rig.requests == ["map 0", "map 1"])
    #expect(rig.statuses == [.downloading(percent: 0)])
    // NETW-6: the map's server has given no answer for 10 s.
    fake.advance(200)
    #expect(rig.requests.count { $0.hasPrefix("map") } == 4 && rig.requests.contains("elevation 0"))
  }

  /// NETW-9: the other server's requests go on.
  @Test func theElevationDoesNotWaitForAMapServerThatHasTrouble() {
    fake.http.answer { request in
      request.url.hasSuffix(".png")
        ? .answer(status: 429, headers: ["Retry-After": "60"]) : DownloadRig.normally(request)
    }
    rig.add(0..<20, 0..<20)
    fake.advance(10_000)
    // Two were in progress when the first answer came.
    #expect(rig.requests.filter { $0.hasPrefix("map") } == ["map 0", "map 1"])
    #expect(rig.requests.filter { $0.hasPrefix("elevation") }.count == 20)
    #expect(rig.statuses == [.downloading(percent: 50)])
  }

  @Test func aStoredTileCountsWithoutARequestAlsoOneThatTheMapStoresMeanwhile() {
    let old = Answer(status: 200, headers: [:], body: DownloadRig.mapTile, receivedAt: fake.clock.now - 30 * 86_400_000)
    rig.tiles.keep(.map, TileKey(z: 13, x: 3, y: 2891), old) { _ in }
    fake.http.answer { _ in nil }
    rig.add(0..<8)
    #expect(rig.statuses == [.downloading(percent: 12)])
    rig.tiles.keep(.map, TileKey(z: 13, x: 6, y: 2891), old) { _ in }
    fake.http.answer { DownloadRig.normally($0) }
    for call in fake.http.open { call.answer(body: DownloadRig.mapTile) }
    fake.advance(5000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 8 * Self.map)])
    #expect(!rig.requests.contains("map 3") && !rig.requests.contains("map 6"))
  }

  @Test func aTileThatIsNotPublishedCountsAndAMissingOneKeepsTheRegionBelow100() {
    fake.http.answer { request in
      if request.url.contains("/12/2/") { return .answer(status: 404) }
      return request.url.contains("/13/7/") ? .answer(status: 500) : DownloadRig.normally(request)
    }
    rig.add(0..<300, 0..<3)
    fake.advance(70_000)
    #expect(rig.statuses == [.downloading(percent: 99)])
    #expect(rig.downloader.isDownloading)
  }

  @Test func regionsDownloadOneAtATimeInTheOrderAdded() {
    rig.add(0..<10)
    rig.add(20..<30)
    #expect(rig.statuses == [.waiting, .downloading(percent: 50)])
    fake.advance(1000)
    // The next one begins when the first is complete: within the same limits.
    #expect(rig.statuses == [.downloading(percent: 0), .complete(on: Self.today, bytes: 10 * Self.map)])
    fake.advance(3000)
    #expect(rig.requests == (Array(0..<10) + Array(20..<30)).map { "map \($0)" })
  }

  // MARK: Failures (NETW-6, NETW-8)

  @Test func aFailedTileIsTriedAgainAfterWaitsThatDoubleUpToFiveMinutes() {
    fake.http.answer { $0.url.contains("/13/0/") ? .answer(status: 500) : DownloadRig.normally($0) }
    rig.add(0..<3)
    #expect(rig.requests == ["map 0", "map 1", "map 2"])
    #expect(rig.times(of: "map 0", for: 1300) == [5, 15, 35, 75, 155, 315, 615, 915, 1215])
    fake.http.answer { DownloadRig.normally($0) }
    fake.advance(300_000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 3 * Self.map)])
  }

  @Test func aFailedElevationTileDoesNotWaitForTheMapThatCameBack() {
    let mapFails = Mutex(true)
    fake.http.answer { request in
      if request.url.contains("/12/0/") { return .answer(status: 500) }
      let fails = request.url.hasSuffix(".png") && mapFails.withLock { $0 }
      return fails ? .answer(status: 500) : DownloadRig.normally(request)
    }
    rig.add(0..<100, 0..<100)
    #expect(rig.requests.contains("elevation 0"))
    mapFails.withLock { $0 = false }
    #expect(rig.times(of: "elevation 0", for: 40) == [5, 15, 35])
    fake.http.answer { DownloadRig.normally($0) }
    fake.advance(60_000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 100 * Self.map + 100 * Self.elevation)])
  }

  /// The other app counted any 200: its region was complete with tiles of no use offline (C-R8).
  @Test(arguments: [
    Data(), Data("<html>Sign in to this network</html>".utf8), DownloadRig.mapTile.dropLast(10),
    DownloadRig.elevationTile.prefix(40),
  ])
  func anUnreadableAnswerIsAFailure(_ body: Data) {
    fake.http.answer { _ in .answer(body: body) }
    rig.add(0..<1, 0..<1)
    fake.advance(4900)
    #expect(rig.requests.count == 2)
    #expect(rig.statuses == [.downloading(percent: 0)])
    #expect(rig.sizes() == [.map: 0, .elevation: 0])
    fake.http.answer { DownloadRig.normally($0) }
    fake.advance(200)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: Self.map + Self.elevation)])
  }

  // MARK: The network

  @Test func withoutANetworkItWaitsAndGoesOnByItselfWithoutFetchingAnythingAgain() {
    rig.add(0..<20)
    rig.add(30..<31)
    fake.advance(1000)
    #expect(rig.statuses == [.waiting, .downloading(percent: 50)])
    fake.http.answer { _ in nil }
    fake.advance(1000)
    fake.connectivity.set(online: false)
    for call in fake.http.open { call.fail(.offline) }
    fake.settle()
    #expect(rig.statuses == [.waiting, .waitingForNetwork(percent: 50)])
    #expect(!rig.downloader.isDownloading)
    let count = rig.requests.count
    fake.advance(600_000)
    #expect(rig.requests.count == count)
    fake.http.answer { DownloadRig.normally($0) }
    fake.connectivity.set(online: true)
    fake.advance(4000)
    #expect(rig.statuses.first == .complete(on: Self.today, bytes: Self.map))
    #expect(rig.requests.filter { $0 == "map 3" }.count == 1)
    // Only what was on its way when the network went is asked for again.
    #expect(rig.requests.count == 21 + 2)
  }

  @Test func aRegionThatStartsOfflineShowsWhatItHas() throws {
    rig.add(0..<20)
    fake.advance(100)
    fake.connectivity.set(online: false)
    try rig.restart()
    #expect(rig.statuses == [.waitingForNetwork(percent: 25)])
  }

  /// In the background nothing but the download asks whether the internet is back.
  @Test func inTheBackgroundItAsksForTheReturnOfTheInternetItselfLessAndLessOften() {
    fake.http.answer { _ in .failure(.network) }
    rig.add(0..<9, 0..<9)
    #expect(!rig.connectivity.isOnline && fake.connectivity.isOnline)
    #expect(rig.statuses == [.waitingForNetwork(percent: 0)])
    // What had to wait for the limit of 5 in a second fails too.
    fake.advance(2000)
    rig.goToTheBackground()
    var count = rig.requests.count
    var times: [Int] = []
    for second in 1...160 {
      fake.advance(1000)
      if rig.requests.count > count { times.append(second) }
      #expect(rig.requests.count <= count + 1)
      count = rig.requests.count
    }
    #expect(times == [5, 15, 35, 75, 155])
    fake.http.answer { DownloadRig.normally($0) }
    fake.advance(320_000)
    #expect(rig.connectivity.isOnline)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 9 * Self.map + 9 * Self.elevation)])
  }

  // MARK: Storage (KEEP-3, APPLE-3)

  @Test func itWaitsWhileLessThan500MiBAreFree() {
    fake.storage.setFreeBytes(499 << 20)
    rig.downloader.resume()
    rig.add(0..<20)
    #expect(rig.statuses == [.waitingForStorage(percent: 0)])
    fake.advance(60_000)
    #expect(rig.requests == [])
    #expect(!rig.downloader.isDownloading)
    fake.storage.setFreeBytes(500 << 20)
    fake.advance(5000)
    #expect(rig.statuses == [.downloading(percent: 25)])
    // It becomes low while the region downloads, and nobody looks.
    fake.storage.setFreeBytes((500 << 20) - 1)
    fake.advance(1000)
    let count = rig.requests.count
    #expect(count <= 10)
    fake.advance(60_000)
    #expect(rig.requests.count == count)
    fake.storage.setFreeBytes(nil)
    fake.advance(10_000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
    #expect(Set(rig.requests).count == 20)
  }

  @Test func aPageThatOpensSeesLowStorageAtOnce() {
    rig.add(0..<20)
    fake.storage.setFreeBytes(100 << 20)
    rig.downloader.refresh()
    fake.settle()
    #expect(rig.statuses == [.waitingForStorage(percent: 25)])
    fake.advance(30_000)
    #expect(rig.requests.count == 5)
  }

  @Test func aFailedWriteMakesTheStorageLowUntilThereIsSpaceAgain() {
    fake.storage.onCheckpoint { if case .keepTile = $0 { throw SQLiteError.diskFull } }
    rig.add(0..<20)
    // The system still counts what it could purge.
    #expect(rig.statuses == [.waitingForStorage(percent: 0)])
    fake.storage.setFreeBytes(0)
    fake.advance(30_000)
    let count = rig.requests.count
    #expect(count <= 3)
    #expect(rig.statuses == [.waitingForStorage(percent: 0)])
    fake.storage.onCheckpoint(nil)
    fake.storage.setFreeBytes(510 << 20)
    fake.advance(15_000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
  }

  /// Every write fails though the system counts enough space: no loop.
  @Test func aWriteThatFailsAgainAndAgainIsTriedLessAndLessOften() {
    fake.storage.onCheckpoint { if case .keepTile = $0 { throw SQLiteError.diskFull } }
    rig.add(0..<1)
    #expect(rig.times(of: "map 0", for: 100).count <= 4)
  }

  // MARK: The background (APPLE-3)

  @Test func theTaskBeginsWithTheTapAndShowsTheProgressUntilTheEnd() throws {
    rig.downloader.add(
      area: OverlayArea(centre: LatLon(lat: 46, lon: 8), mapZoom: 13, widthPt: 1, heightPt: 1),
      plan: DownloadRig.plan(0..<20))
    // Before anything else has run: the system takes it only at an act of the user.
    let task = try #require(fake.background.tasks.first)
    #expect(task.title == "Downloading offline map")
    rig.goToTheBackground()
    fake.advance(1000)
    #expect(task.reports.last.map { [$0.done, $0.total] } == [10, 20])
    #expect(task.reports.last?.subtitle == "50 %")
    #expect(rig.statuses == [.downloading(percent: 50)])
    #expect(task.ended == nil)
    fake.advance(3000)
    #expect(task.ended == true)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
    let done = task.reports.map(\.done)
    #expect(done == done.sorted())
    rig.returnToTheFront()
    #expect(fake.background.tasks.count == 1)
  }

  @Test func whenTheSystemStopsTheTaskItPausesUntilTheReturn() throws {
    rig.add(0..<20)
    rig.add(30..<32)
    rig.goToTheBackground()
    fake.http.answer { _ in nil }
    fake.advance(1000)
    #expect(fake.http.open.count == 2)
    try #require(fake.background.tasks.first).stop()
    fake.settle()
    #expect(rig.statuses == [.waiting, .paused])
    #expect(!rig.downloader.isDownloading)
    #expect(fake.http.open.isEmpty)
    let count = rig.requests.count
    fake.advance(600_000)
    fake.connectivity.set(online: false)
    fake.connectivity.set(online: true)
    fake.advance(60_000)
    #expect(rig.requests.count == count)
    #expect(rig.statuses == [.waiting, .paused])

    fake.http.answer { DownloadRig.normally($0) }
    rig.returnToTheFront()
    #expect(rig.statuses == [.waiting, .downloading(percent: 50)])
    #expect(fake.background.tasks.count == 2)
    fake.advance(5000)
    #expect(rig.requests.filter { $0 == "map 0" }.count == 1)
    #expect(rig.requests.count == 22 + 2)
    #expect(fake.background.tasks[1].ended == true)
  }

  @Test func whenTheSystemRefusesTheTaskItRunsInFrontOnly() {
    fake.background.setRefuses(true)
    rig.add(0..<20)
    #expect(rig.statuses == [.downloading(percent: 25)])
    rig.goToTheBackground()
    #expect(rig.statuses == [.paused])
    fake.advance(60_000)
    #expect(rig.requests.count == 5)
    rig.returnToTheFront()
    fake.advance(4000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
    #expect(rig.requests.count == 20)
  }

  @Test func aTaskThatIsStoppedInFrontStopsNothingAndIsNotBegunAgainBeforeTheNextReturn() {
    rig.add(0..<20)
    fake.background.tasks[0].stop()
    fake.advance(1000)
    #expect(rig.statuses == [.downloading(percent: 50)])
    #expect(fake.background.tasks.count == 1)
    rig.goToTheBackground()
    #expect(rig.statuses == [.paused])
    rig.returnToTheFront()
    #expect(fake.background.tasks.count == 2)
  }

  @Test func afterTheProcessEndedTheNextStartGoesOn() throws {
    rig.add(0..<20)
    fake.advance(1000)
    try rig.restart()
    #expect(fake.background.tasks.count == 2)
    fake.advance(5000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
    #expect(rig.requests.count == 20)
    // And once more: nothing is left to do.
    try rig.restart()
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
    #expect(fake.background.tasks.count == 2)
    #expect(rig.requests.count == 20)
  }

  /// The process ended between the last tile and the region's date.
  @Test func aRegionWhoseTilesAreAllStoredBecomesCompleteAtTheStart() throws {
    rig.add(0..<5)
    let database = try fake.storage.database("tiles.sqlite")
    _ = try database.run("UPDATE regions SET completed_on = NULL")
    try rig.restart()
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 5 * Self.map)])
    #expect(rig.requests.count == 5)
  }

  // MARK: Deleting (REG-6; the other app's C-R5, C-R13 and C-R16)

  @Test func aDeletedRegionIsGoneAtOnceAndTheNextOneDownloads() {
    fake.http.answer { _ in nil }
    rig.add(0..<20)
    rig.add(10..<30)
    let first = rig.downloader.regions[1].id
    rig.downloader.delete(first)
    // Before anything is written.
    #expect(rig.downloader.regions.count == 1)
    let late = fake.http.calls[0]
    #expect(late.isCancelled)
    late.answer(body: DownloadRig.mapTile)
    fake.http.answer { DownloadRig.normally($0) }
    fake.advance(6000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
    #expect(rig.sizes()[.map] == 20 * Self.map)
    #expect(fake.background.tasks.allSatisfy { $0.ended == true })
  }

  @Test func anAnswerThatIsBeingStoredWhileItsRegionGoesClaimsNothing() throws {
    rig.tiles.setLimit(mib: 0)
    fake.http.answer { _ in nil }
    rig.add(0..<1, 0..<1)
    let region = rig.downloader.regions[0].id
    // The deletion comes while the tile is being written.
    let hasDeleted = Mutex(false)
    fake.storage.onCheckpoint { [downloader = rig.downloader] point in
      guard case .keepTile = point, !hasDeleted.withLock({ $0 }) else { return }
      hasDeleted.withLock { $0 = true }
      MainActor.assumeIsolated { downloader.delete(region) }
    }
    for call in fake.http.open { call.answer(body: DownloadRig.mapTile) }
    fake.settle()
    #expect(hasDeleted.withLock { $0 } && rig.downloader.regions.isEmpty)
    #expect(rig.sizes() == [.map: 0, .elevation: 0])
    let database = try fake.storage.database("tiles.sqlite")
    #expect(try database.query("SELECT COUNT(*) FROM claims") { $0[0].integer } == [0])
  }

  private func run() -> Bool { fake.tasks?.runNext() == true }

  @Test func aListReadBeforeADeletionDoesNotBringTheRegionBack() {
    rig.add(0..<5)
    fake.advance(1000)
    let region = rig.downloader.regions[0].id
    rig.downloader.refresh()
    // The read has its result, but nobody has heard it yet.
    while fake.tasks?.busyLabels.contains("the regions: then") != true, run() {}
    rig.downloader.delete(region)
    fake.settle()
    #expect(rig.downloader.regions.isEmpty)
    #expect(fake.background.tasks[0].ended == true)
  }

  @Test func aRegionThatCouldNotBeRemovedComesBackAndGoesOnInItsTask() throws {
    rig.add(0..<20)
    rig.goToTheBackground()
    fake.storage.onCheckpoint { if case .removeRegion = $0 { throw SQLiteError.diskFull } }
    let region = rig.downloader.regions[0].id
    rig.downloader.delete(region)
    #expect(rig.downloader.regions.isEmpty)
    #expect(fake.background.tasks[0].ended == nil)
    fake.settle()
    #expect(rig.downloader.regions.map(\.id) == [region])
    fake.advance(5000)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 20 * Self.map)])
    #expect(fake.background.tasks.count == 1 && fake.background.tasks[0].ended == true)
  }

  @Test func aCompleteRegionKeepsItsTilesAndADeletedOneLeavesThemBrowsed() {
    rig.add(0..<5)
    rig.add(3..<8)
    fake.advance(5000)
    rig.tiles.setLimit(mib: 0)
    rig.tiles.clearBrowsed { _ in }
    #expect(rig.sizes()[.map] == 8 * Self.map)
    rig.downloader.delete(rig.downloader.regions[0].id)
    fake.settle()
    // Those that the other region needs too stay with it.
    #expect(rig.sizes()[.map] == 5 * Self.map)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 5 * Self.map)])
  }

  @Test func theNextRegionTakesNothingOverFromADeletedOne() {
    fake.http.answer { _ in nil }
    rig.add(0..<5)
    let old = rig.downloader.regions[0].id
    rig.downloader.delete(old)
    rig.add(0..<5)
    #expect(rig.downloader.regions.count == 1 && rig.downloader.regions[0].id != old)
    #expect(rig.statuses == [.downloading(percent: 0)])
  }

  // MARK: Reads that fail

  /// Lets every read of the tiles fail, or work again.
  private func hideTiles(_ isHidden: Bool) throws {
    let database = try fake.storage.database("tiles.sqlite")
    defer { database.close() }
    try database.execute("ALTER TABLE \(isHidden ? "tiles RENAME TO hidden" : "hidden RENAME TO tiles")")
  }

  @Test func aFailedReadOfWhatIsMissingDoesNotCompleteARegion() throws {
    // The regions are read; what the first one misses is not.
    var isHidden = false
    rig.downloader.observe {
      guard !isHidden, rig.downloader.regions.count == 1 else { return }
      isHidden = true
      #expect(throws: Never.self) { try self.hideTiles(true) }
    }
    rig.add(0..<10)
    #expect(isHidden && rig.requests.isEmpty)
    #expect(rig.statuses == [.waiting])
    fake.advance(60_000)
    #expect(rig.requests.isEmpty && rig.statuses == [.waiting])
    try hideTiles(false)
    fake.advance(80_000)
    #expect(rig.requests.count == 10)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 10 * Self.map)])
  }

  @Test func aFailedReadOfTheRegionsDoesNotSayThatThereIsNone() throws {
    rig.add(0..<3)
    try hideTiles(true)
    rig.downloader.refresh()
    fake.settle()
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 3 * Self.map)], "the list stays as it was")
    try rig.restart()
    #expect(!rig.downloader.areRead && rig.downloader.regions.isEmpty)
    try hideTiles(false)
    fake.advance(5000)
    #expect(rig.downloader.areRead)
    #expect(rig.statuses == [.complete(on: Self.today, bytes: 3 * Self.map)])
  }

  // MARK: The end

  @Test func afterTheEndNothingIsAskedForAndNoTimerIsLeft() {
    rig.add(0..<20)
    rig.downloader.shutDown()
    let count = rig.requests.count
    #expect(!fake.clock.waiting.contains("region download"))
    fake.advance(60_000)
    #expect(rig.requests.count == count)
    #expect(fake.background.tasks[0].ended == false)
  }
}
