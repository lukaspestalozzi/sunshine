import Foundation
import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// The page `Offline maps` with its dialog, and `Clear browsed tiles`, over a whole app (REG-2, REG-3,
/// REG-6, REG-7, KEEP-4).
@MainActor
struct OfflineMapsPageTests {
  private let fake = FakePlatform().withStatedHorizon()
  private let graph: AppGraph
  private var screen: ScreenModel { graph.screen }
  private var page: OfflineMapsPageModel { graph.screen.offlineMaps }

  nonisolated private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  nonisolated private static let lauterbrunnen = LatLon(lat: 46.5935, lon: 7.9091)
  /// The one tile of each stored region.
  private static let tiles = [TileKey(z: 17, x: 68398, y: 46268), TileKey(z: 17, x: 68415, y: 46317)]

  init() {
    // No server answers: a download stays where it is.
    graph = AppGraph(platform: fake.platform)
    graph.screen.windowChanged(LayoutSize(width: 400, height: 850), insets: LayoutInsets())
  }

  /// Stores a region with one map tile, before the app starts.
  private func store(_ centre: LatLon, _ tile: TileKey, completeOn date: CivilDate? = nil) throws {
    var region: Int64?
    graph.regionRecords.add(
      centre: centre, mapZoom: 17, widthPt: 400, heightPt: 850, plan: RegionPlan(mapTiles: [tile])
    ) { region = $0 }
    fake.settle()
    let id = try #require(region)
    guard let date else { return }
    try keep(tile, bytes: 20 << 20)
    graph.regionRecords.complete(id, on: date)
    fake.settle()
  }

  /// Stores a map tile that is as large as the store believes.
  private func keep(_ tile: TileKey, bytes: Int64) throws {
    let answer = Answer(status: 200, headers: [:], body: Data([1]), receivedAt: fake.clock.now)
    graph.tiles.keep(.map, tile, answer) { _ in }
    fake.settle()
    try #require(graph.databases.tiles).run(
      "UPDATE tiles SET bytes = ? WHERE x = ?", [.integer(bytes), .integer(Int64(tile.x))])
  }

  /// Starts the app over a position and opens the page.
  private func open(at centre: LatLon = interlaken, zoom: Double = 12) throws {
    graph.start(.launch)
    graph.camera.set(Camera(centre: centre, zoom: zoom), animated: false)
    fake.settle()
    try tap(.settingsButton)
    try tap(.settingsOfflineMaps)
    fake.settle()
  }

  private func text(_ id: TestID) -> String? { screen.shown(id)?.visibleText }

  private func tap(_ id: TestID) throws {
    try #require(screen.shown(id), "\(id.raw)").activate()
    fake.settle()
  }

  // MARK: The button (REG-3)

  @Test func offersTheAreaAndSaysThatNothingIsStored() throws {
    try open()
    #expect(screen.page == .offlineMaps && text(.offlineTitle) == "Offline maps")
    #expect(screen.shown(.downloadButton)?.isEnabled == true)
    let info = try #require(text(.downloadInfo))
    #expect(info.hasPrefix("5.2 × 11 km, ") && info.hasSuffix(" min") && info.contains(" map tiles and "), "\(info)")
    #expect(text(.regionsHeading) == "Regions" && text(.noRegions) == "No offline regions yet")
    #expect(text(.region(1)) == nil)
    #expect(text(.storageMap) == "Map tiles: 0 MiB" && text(.storageElevation) == "Elevation tiles: 0 MiB")
    // The line that comes with the page is not read out as news.
    #expect(screen.announcements.isEmpty)
    fake.cleanUp()
  }

  @Test(arguments: [
    (interlaken, 10.9, "Zoom in to map zoom 11 or more to download an area"),
    (LatLon(lat: 46, lon: 179.99), 12, "Areas across the 180° meridian cannot be downloaded"),
  ])
  func saysWhyTheAreaCannotBeAdded(_ centre: LatLon, _ zoom: Double, _ reason: String) throws {
    try open(at: centre, zoom: zoom)
    #expect(screen.shown(.downloadButton)?.isEnabled == false && text(.downloadInfo) == reason)
    try tap(.downloadButton)
    #expect(text(.region(1)) == nil)
    fake.cleanUp()
  }

  @Test func addsTheAreaAtTheTopOnceUntilThePageOpensAgain() throws {
    try store(Self.lauterbrunnen, Self.tiles[1], completeOn: CivilDate(year: 2025, month: 12, day: 20))
    try open(zoom: 17)
    try tap(.downloadButton)
    #expect(text(.regionName(1)) == "46.6863° N, 7.8632° E" && text(.regionName(2)) == "46.5935° N, 7.9091° E")
    #expect(screen.shown(.downloadButton)?.isEnabled == false && text(.downloadInfo) == "Added to the list below.")
    #expect(screen.announcements.map(\.text) == ["Added to the list below."])
    try tap(.downloadButton)
    #expect(page.regions.rows.count == 2)
    try tap(.offlineBack)
    try tap(.settingsOfflineMaps)
    #expect(screen.shown(.downloadButton)?.isEnabled == true && screen.announcements.isEmpty)
    fake.cleanUp()
  }

  // MARK: The list (REG-6)

  @Test func listsTheRegionsWithTheLastAddedFirst() throws {
    try store(Self.interlaken, Self.tiles[0], completeOn: CivilDate(year: 2025, month: 12, day: 18))
    try store(Self.lauterbrunnen, Self.tiles[1])
    graph.settings.set(.coordinates, .lv95)
    // The rows are there before the page has been opened.
    graph.start(.launch)
    fake.settle()
    #expect(page.regions.rows.map(\.status.text) == ["Downloading 0 %", "2025-12-18 · 20 MiB"])
    try tap(.settingsButton)
    try tap(.settingsOfflineMaps)
    #expect(text(.noRegions) == nil && text(.regionName(2)) == "2'632'479, 1'170'652")
    let row = try #require(page.regions.rows.last)
    graph.settings.set(.coordinates, .decimal)
    #expect(text(.regionName(2)) == "46.6863° N, 7.8632° E" && page.regions.rows.last === row)
    #expect(screen.shown(.regionDelete(2))?.accessibleName == "Delete region")
    fake.connectivity.set(online: false)
    fake.settle()
    #expect(text(.regionStatus(1)) == "Incomplete (0 %) · waiting for network")
    fake.cleanUp()
  }

  @Test func asksBeforeItDeletesTheRegionOfTheRow() throws {
    try store(Self.interlaken, Self.tiles[0], completeOn: CivilDate(year: 2025, month: 12, day: 18))
    try store(Self.lauterbrunnen, Self.tiles[1], completeOn: CivilDate(year: 2025, month: 12, day: 19))
    try open()
    try tap(.regionDelete(2))
    #expect(text(.deleteDialogText) == "Delete the offline region 46.6863° N, 7.8632° E?")
    try tap(.deleteDialogCancel)
    #expect(screen.dialog == nil && page.regions.rows.count == 2)
    try tap(.regionDelete(2))
    try #require(screen.shown(.deleteDialogConfirm)).activate()
    // The dialog keeps its question while it leaves.
    #expect(screen.dialog == nil && screen.delete.question.isShown)
    fake.settle()
    #expect(text(.regionName(1)) == "46.5935° N, 7.9091° E" && text(.region(2)) == nil)
    try tap(.regionDelete(1))
    #expect(text(.deleteDialogText) == "Delete the offline region 46.5935° N, 7.9091° E?")
    try tap(.deleteDialogConfirm)
    #expect(text(.region(1)) == nil && text(.noRegions) == "No offline regions yet")
    fake.cleanUp()
  }

  /// VIEW-4: a return may show the dialog before the stored regions are read.
  @Test func asksNothingBeforeItKnowsTheRegion() throws {
    try store(Self.interlaken, Self.tiles[0], completeOn: CivilDate(year: 2025, month: 12, day: 18))
    try open()
    try tap(.regionDelete(1))
    let saved = graph.savedState()
    let next = AppGraph(platform: fake.platform)
    next.start(.return(saved))
    #expect(next.screen.shown(.deleteDialogText) == nil)
    #expect(next.screen.shown(.deleteDialogConfirm)?.isEnabled == false)
    fake.settle()
    #expect(
      next.screen.shown(.deleteDialogText)?.text == "Delete the offline region 46.6863° N, 7.8632° E?")
    try #require(next.screen.shown(.deleteDialogConfirm)).activate()
    fake.settle()
    #expect(next.screen.shown(.region(1)) == nil)
    fake.cleanUp()
  }

  // MARK: The storage (KEEP-4, REG-7)

  @Test func countsTheStorageWhenThePageOpens() throws {
    try keep(Self.tiles[0], bytes: 2560 * 1024)
    try open()
    #expect(text(.storageMap) == "Map tiles: 3 MiB" && text(.storageElevation) == "Elevation tiles: 0 MiB")
    try tap(.offlineBack)
    try keep(Self.tiles[0], bytes: 1535 * 1024)
    try tap(.settingsOfflineMaps)
    #expect(text(.storageMap) == "Map tiles: 1 MiB")
    fake.cleanUp()
  }

  @Test func clearsNoBrowsedTilesWhileARegionDownloads() throws {
    try store(Self.interlaken, Self.tiles[0])
    graph.start(.launch)
    fake.settle()
    try tap(.settingsButton)
    #expect(screen.shown(.clearBrowsedButton)?.isEnabled == false)
    #expect(text(.clearBrowsedMessage) == "Not available while a region is downloading")
    // A download that only waits lets the user free space.
    fake.connectivity.set(online: false)
    fake.settle()
    #expect(screen.shown(.clearBrowsedButton)?.isEnabled == true && text(.clearBrowsedMessage) == nil)
    fake.connectivity.set(online: true)
    fake.advance(5000)
    #expect(screen.shown(.clearBrowsedButton)?.isEnabled == false)
    for call in fake.http.open { call.answer(404) }
    fake.settle()
    #expect(screen.shown(.clearBrowsedButton)?.isEnabled == true && text(.clearBrowsedMessage) == nil)
    fake.cleanUp()
  }
}
