import Foundation
import SunshineApp
import SunshineCore
import SunshineEngine
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// One app per graph: it starts, is operated through its elements, and leaves nothing (design D4.6,
/// D6.5).
@MainActor
struct AppGraphTests {
  private static func shutDown(_ graph: AppGraph, _ fake: FakePlatform) async {
    var isDown = false
    graph.shutDown { isDown = true }
    await fake.settled()
    #expect(isDown)
  }

  @Test func opensTheMapAtALaunch() {
    let fake = FakePlatform().withStatedHorizon()
    defer { fake.cleanUp() }
    let graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    fake.settle()
    #expect(graph.screen.page == .map)
    #expect(graph.screen.roots.map(\.id) == [.mapScreen])
    #expect(graph.screen.shown(.settingsButton)?.accessibleName == "Settings")
    #expect(graph.screen.shown(.settingsPage) == nil)
    // Without a window there is no map to show: only the crosshair's altitude needs a tile (INFO-1).
    #expect(fake.http.calls.map(\.request.url) == ["https://tiles.mapterhorn.com/12/2141/1443.webp"])
    #expect(fake.location.questions == 0)
  }

  /// STATE-2, NETW-8: while the internet is missing, a check goes out only where the screen or a region
  /// waits for it: the map and the search, not `Settings`.
  @Test func asksForTheInternetOnlyWhereItIsAwaited() {
    let fake = FakePlatform().withStatedHorizon()
    defer { fake.cleanUp() }
    fake.http.answer { _ in .failure(.network) }
    let graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    graph.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    graph.screen.map.scene.viewChanged(widthPt: 393, heightPt: 852)
    fake.advance(1000)
    #expect(!graph.connectivity.isOnline)
    func asked(on page: Page) -> Int {
      graph.router.open(page)
      fake.settle()
      let before = fake.http.calls.count
      fake.advance(40_000)
      return fake.http.calls.count - before
    }
    #expect(asked(on: .settings) == 0 && asked(on: .customResolution) == 0 && asked(on: .offlineMaps) == 0)
    #expect((10...11).contains(asked(on: .search)))
    #expect((10...11).contains(asked(on: .map)))
    // A region that waits for the network goes on by itself (REG-5).
    graph.regionRecords.add(
      centre: LatLon(lat: 46.6863, lon: 7.8632), mapZoom: 12, widthPt: 393, heightPt: 852,
      plan: RegionPlan(mapTiles: [TileKey(z: 6, x: 33, y: 22)])
    ) { _ in }
    #expect((10...11).contains(asked(on: .offlineMaps)))
    graph.shutDown {}
    fake.settle()
  }

  @Test func leadsToEveryPageAndBack() throws {
    let fake = FakePlatform().withStatedHorizon()
    defer { fake.cleanUp() }
    let graph = AppGraph(platform: fake.platform)
    let screen = graph.screen
    graph.start(.launch)
    graph.settings.set(.shadeResolution, .custom)
    screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    for (from, button, page, back) in [
      (Page.map, TestID.coordinatesLabel, Page.search, TestID.searchBack),
      (.map, .settingsButton, .settings, .settingsBack),
      (.settings, .settingsOfflineMaps, .offlineMaps, .offlineBack),
    ] {
      if from == .settings { graph.router.open(.settings) }
      try #require(screen.shown(button)).activate()
      #expect(screen.page == page)
      try #require(screen.shown(back)).activate()
      #expect(screen.page == from)
    }
    #expect(graph.regions.area?.widthPt == 393)
    try #require(screen.shown(.settingsBack)).activate()
    #expect(screen.page == .map)
    #expect(screen.dialog == nil)
  }

  @Test func showsADialogOverItsPageUntilItIsDismissed() throws {
    let fake = FakePlatform().withStatedHorizon()
    defer { fake.cleanUp() }
    let graph = AppGraph(platform: fake.platform)
    let screen = graph.screen
    graph.start(.launch)
    for (button, cancel) in [
      (TestID.dateButton, TestID.dateDialogCancel), (.selectedTime, .timeDialogCancel),
    ] {
      try #require(screen.shown(button)).activate()
      #expect(screen.roots.count == 2)
      try #require(screen.shown(cancel)).activate()
      #expect(screen.roots.map(\.id) == [.mapScreen])
    }
  }

  @Test func returnsToWhereTheUserWas() async {
    let fake = FakePlatform().withStatedHorizon()
    defer { fake.cleanUp() }
    let first = AppGraph(platform: fake.platform)
    first.start(.launch)
    first.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets())
    first.camera.set(Camera(centre: LatLon(lat: 46.5, lon: 8), zoom: 12), animated: false)
    first.selection.choose(.sunShade)
    first.router.open(.settings)
    first.router.present(.choice(.coordinates))
    let saved = first.enteredBackground()
    await Self.shutDown(first, fake)

    let second = AppGraph(platform: fake.platform)
    second.start(.return(saved))
    #expect(second.enteredBackground() == saved)
    #expect(second.screen.dialog == .choice(.coordinates))
    #expect(saved.pageArea?.mapZoom == 12)
    await Self.shutDown(second, fake)
  }

  @Test func leavesNothingBehind() async throws {
    let threads = ThreadTasks(cores: 3)
    let fake = FakePlatform(threads: threads)
    defer { fake.cleanUp() }
    var paths: Set<String> = []
    for round in 1...100 {
      weak var weakGraph: AppGraph?
      weak var weakScreen: ScreenModel?
      weak var weakRouter: Router?
      weak var weakSelection: SunshineState.Selection?
      var graph: AppGraph? = AppGraph(platform: fake.platform)
      weakGraph = graph
      weakScreen = graph?.screen
      weakRouter = graph?.router
      weakSelection = graph?.selection
      graph?.start(.launch)
      graph?.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets())
      graph?.selection.choose(.sunShade)
      graph?.router.open(round.isMultiple(of: 2) ? .search : .settings)
      _ = graph?.enteredBackground()
      graph?.enteredForeground()
      let databases = [graph?.databases.tiles, graph?.databases.places].compactMap { $0 }
      #expect(databases.count == 2)
      paths.formUnion(databases.map(\.path))

      try await Self.shutDown(#require(graph), fake)
      graph = nil
      #expect(weakGraph == nil && weakScreen == nil && weakRouter == nil && weakSelection == nil, "round \(round)")
      #expect(threads.busyLabels == [])
      #expect(fake.clock.waiting == [])
      #expect(fake.http.open.isEmpty)
      #expect(!fake.location.isRunning)
      for database in databases {
        #expect(throws: SQLiteError.self) { try database.execute("SELECT 1") }
        #expect(!FileManager.default.fileExists(atPath: database.path + "-wal"))
      }
    }
    #expect(Self.openFiles(paths) == [])
    // The platform's own threads end with it, not with a graph.
    #expect(threads.end(timeoutMs: 5000) == [])
  }

  /// Those of the paths that this process holds open; only Linux names them.
  private static func openFiles(_ paths: Set<String>) -> [String] {
    let folder = "/proc/self/fd"
    let open = (try? FileManager.default.contentsOfDirectory(atPath: folder)) ?? []
    return open.compactMap { try? FileManager.default.destinationOfSymbolicLink(atPath: "\(folder)/\($0)") }
      .filter { file in paths.contains { file.hasPrefix($0) } }
  }
}
