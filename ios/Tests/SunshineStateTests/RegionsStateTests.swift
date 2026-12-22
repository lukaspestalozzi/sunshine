import Foundation
import SunshineCore
import SunshineData
import SunshineEngine
import SunshinePlatform
import Testing

@testable import SunshineState

/// The offer of an area, the list and the sizes (REG-2, REG-3, REG-6, REG-7, KEEP-4).
@MainActor
struct RegionsStateTests {
  private static let interlaken = OverlayArea(
    centre: LatLon(lat: 46.6863, lon: 7.8632), mapZoom: 17, widthPt: 393, heightPt: 852)

  private let fake = FakePlatform()
  private let tiles: TileStore
  private let state: RegionsState

  init() throws {
    let platform = fake.platform
    let databases = Databases(platform: platform)
    let settings = Settings(platform: platform)
    let scheduler = Scheduler(platform: platform)
    tiles = TileStore(platform: platform, database: databases.tiles)
    let downloader = RegionDownloader(
      platform: platform, records: Regions(platform: platform, database: databases.tiles), tiles: tiles,
      scheduler: scheduler, connectivity: Connectivity(platform: platform))
    state = RegionsState(
      platform: platform, downloader: downloader, tiles: tiles, settings: settings,
      camera: CameraState(platform: platform))
    downloader.resume()
    fake.settle()
  }

  private func open(_ area: OverlayArea = interlaken) {
    state.settingsOpened(over: area)
    state.pageOpened()
    fake.settle()
  }

  private func area(zoom: Double, lon: Double = 7.8632) -> OverlayArea {
    OverlayArea(centre: LatLon(lat: 46.6863, lon: lon), mapZoom: zoom, widthPt: 393, heightPt: 852)
  }

  @Test func theOfferNamesTheAreaItsTilesAndTheTime() throws {
    #expect(state.offer == nil && state.sizes == nil)
    open()
    guard case .ready(let width, let height, let mapTiles, let elevationTiles, let minutes) = state.offer else {
      Issue.record("no offer: \(String(describing: state.offer))")
      return
    }
    let plan = try #require(regionPlan(centre: Self.interlaken.centre, mapZoom: 17, widthPt: 393, heightPt: 852))
    #expect(mapTiles == plan.mapTiles.count && elevationTiles == plan.elevationTiles.count)
    #expect(minutes == (max(mapTiles, elevationTiles) + 299) / 300)
    // 393 and 852 pt of 0.41 m each.
    #expect(abs(width - 0.1609) < 0.001 && abs(height - 0.3489) < 0.001)
    #expect(state.sizes == [.map: 0, .elevation: 0])
  }

  @Test func anAreaThatCannotBeDownloadedIsNoOffer() {
    open(area(zoom: 10.99))
    #expect(state.offer == .zoomIn)
    open(area(zoom: 11, lon: 179.999))
    #expect(state.offer == .acrossMeridian)
    state.addArea()
    fake.settle()
    #expect(state.regions.isEmpty)
    open(area(zoom: 11))
    guard case .ready = state.offer else { return #expect(Bool(false), "zoom 11 is enough") }
  }

  @Test func aTapAddsTheRegionOnceUntilThePageIsOpenedAgain() {
    open()
    state.addArea()
    #expect(state.offer == .added)
    state.addArea()
    fake.settle()
    #expect(state.regions.map(\.record.centre) == [Self.interlaken.centre])
    #expect(state.regions.map(\.status) == [.downloading(percent: 0)])
    #expect(state.isDownloading)
    state.pageOpened()
    fake.settle()
    guard case .ready = state.offer else { return #expect(Bool(false), "a new offer") }
    state.addArea()
    fake.settle()
    #expect(state.regions.map(\.status) == [.waiting, .downloading(percent: 0)])
  }

  @Test func aRegionThatCannotBeStoredGivesTheOfferBack() throws {
    open()
    let offer = state.offer
    let database = try fake.storage.database("tiles.sqlite")
    try database.execute("CREATE TRIGGER full BEFORE INSERT ON regions BEGIN SELECT RAISE(ABORT, 'full'); END")
    state.addArea()
    fake.settle()
    #expect(state.offer == offer && state.regions.isEmpty)
    #expect(fake.background.tasks[0].ended == true)
    try database.execute("DROP TRIGGER full")
    state.addArea()
    fake.settle()
    #expect(state.offer == .added && state.regions.count == 1)
  }

  @Test func theAreaStaysThatOfTheOpeningOfSettings() {
    open()
    #expect(state.area == Self.interlaken)
    state.pageOpened()
    #expect(state.area == Self.interlaken)
  }

  @Test func theSizesFollowTheDownloadTheDeletionAndTheClearing() {
    fake.http.answer { _ in .answer(status: 404) }
    let body = Data(count: 3000)
    let now = fake.clock.now
    tiles.keep(.map, TileKey(z: 7, x: 1, y: 1), Answer(status: 200, headers: [:], body: body, receivedAt: now)) { _ in }
    tiles.keep(
      .elevation, TileKey(z: 12, x: 2137, y: 1445), Answer(status: 200, headers: [:], body: body, receivedAt: now)
    ) {
      _ in
    }
    open()
    #expect(state.sizes == [.map: 3000, .elevation: 3000])
    state.addArea()
    fake.settle()
    var cleared: Bool?
    state.clearBrowsed { cleared = $0 }
    fake.settle()
    // The region needs the elevation tile.
    #expect(cleared == true && state.sizes == [.map: 0, .elevation: 3000])
    tiles.setLimit(mib: 0)
    state.delete(state.regions[0].id)
    #expect(state.regions.isEmpty)
    fake.settle()
    #expect(state.sizes == [.map: 0, .elevation: 0])
    #expect(!state.isDownloading)
  }
}
