import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshineState
import Testing

@testable import SunshinePresentation

/// The toggle, the status card and the overlay's image over the app's own state (OVL-1, OVL-2, OVL-5,
/// OVL-6). At the pole's night no step needs a tile.
@MainActor
struct OverlayModelTests {
  private let fake = FakePlatform().withStatedHorizon()
  /// The sun stays below the horizon there at the fake clock's 2025-12-21.
  private static let north = LatLon(lat: 78, lon: 15)

  private func launch(zoom: Double = 12, _ settings: (Settings) -> Void = { _ in }) -> AppGraph {
    let stored = Settings(platform: fake.platform)
    stored.set(.lastView, StoredView(centre: Self.north, zoom: zoom))
    stored.set(.shadeResolution, ShadeResolution.custom)
    stored.set(.customCellPt, 8.0)
    stored.set(.customStepMinutes, 30)
    settings(stored)
    stored.shutDown()
    let graph = AppGraph(platform: fake.platform)
    graph.screen.windowChanged(LayoutSize(width: 400, height: 850), insets: LayoutInsets())
    graph.start(.launch)
    fake.settle()
    return graph
  }

  private func shutDown(_ graph: AppGraph) {
    graph.shutDown {}
    fake.settle()
    fake.cleanUp()
  }

  @Test func theToggleDrawsAndRemovesTheOverlay() throws {
    let graph = launch()
    defer { shutDown(graph) }
    let (scene, chrome) = (graph.screen.map.scene, graph.screen.map.chrome)
    #expect(chrome.toggle.off.isSelected == true && chrome.toggle.sunShade.isSelected == false)
    #expect(scene.overlay.image == nil && !scene.overlay.element.isShown && !chrome.status.card.isShown)
    chrome.toggle.sunShade.activate()
    #expect(chrome.status.card.isShown && chrome.status.notice.text == "Computing sun and shade …")
    fake.settle()
    #expect(chrome.toggle.sunShade.isSelected == true && !chrome.status.card.isShown)
    #expect(scene.overlay.element.isShown)
    let frame = scene.overlay.frame
    #expect(frame.x <= 0 && frame.y <= 0 && frame.x + frame.width >= 400 && frame.y + frame.height >= 850)
    #expect(frame.width == scene.overlay.size.width && frame.width < 417)
    let drawn = try #require(fake.hook.frames.last?.overlays.first)
    #expect(drawn.opacity == 0.6 && drawn.hardEdges && drawn.width == frame.width)
    chrome.toggle.off.activate()
    fake.settle()
    #expect(scene.overlay.image == nil && !scene.overlay.element.isShown && !chrome.status.card.isShown)
    #expect(fake.hook.frames.last?.overlays == [])
  }

  @Test func anotherOpacityComputesNothing() {
    let graph = launch()
    defer { shutDown(graph) }
    graph.selection.choose(.sunShade)
    fake.settle()
    let computed = fake.hook.computations.count
    #expect(computed == 96)
    graph.settings.set(.overlayOpacityPercent, 20)
    fake.settle()
    #expect(graph.screen.map.scene.overlay.opacity == 0.2 && fake.hook.frames.last?.overlays.first?.opacity == 0.2)
    #expect(fake.hook.computations.count == computed)
  }

  @Test func belowZoom11TheOverlayIsGoneAtOnceAndTheCardSaysSo() {
    let graph = launch(zoom: 11)
    defer { shutDown(graph) }
    let (scene, status) = (graph.screen.map.scene, graph.screen.map.chrome.status)
    graph.selection.choose(.sunShade)
    fake.settle()
    #expect(scene.overlay.element.isShown && !status.card.isShown)
    graph.camera.set(Camera(centre: Self.north, zoom: 10.9), animated: false)
    // Before the camera is at rest.
    #expect(!graph.camera.isAtRest)
    #expect(status.notice.text == "Zoom in to see sun and shade" && status.card.isShown)
    fake.clock.drawFrame()
    #expect(scene.overlay.image == nil)
    fake.advance(1000)
    #expect(status.notice.isShown && !scene.overlay.element.isShown)
    let computed = fake.hook.computations.count
    graph.camera.set(Camera(centre: Self.north, zoom: 11), animated: false)
    fake.advance(1000)
    #expect(scene.overlay.element.isShown && !status.card.isShown)
    #expect(fake.hook.computations.count == computed)
  }

  @Test func whileTheMapMovesTheOverlayMovesWithItAndTheNewPartIsMissing() throws {
    let graph = launch()
    defer { shutDown(graph) }
    let (scene, status) = (graph.screen.map.scene, graph.screen.map.chrome.status)
    graph.selection.choose(.sunShade)
    fake.settle()
    let before = scene.overlay.frame
    let version = scene.overlay.image?.version
    let middle = worldPt(graph.camera.camera.centre, mapZoom: 12)
    let west = latLon(worldPtX: middle.x - 100, y: middle.y, mapZoom: 12)
    graph.camera.set(Camera(centre: west, zoom: 12), animated: false)
    #expect(status.notice.text == "Computing sun and shade …" && status.card.isShown)
    fake.clock.drawFrame()
    #expect(abs(scene.overlay.frame.x - before.x - 100) < 1e-6 && scene.overlay.image?.version == version)
    // A closer look needs no new cells until the camera is at rest.
    graph.camera.set(Camera(centre: Self.north, zoom: 13), animated: false)
    fake.clock.drawFrame()
    #expect(!status.card.isShown && abs(scene.overlay.frame.width - 2 * before.width) < 1e-6)
    // Away and back to the same place: there is nothing to compute, and no notice either.
    graph.camera.set(Camera(centre: west, zoom: 12), animated: false)
    graph.camera.set(Camera(centre: Self.north, zoom: 12), animated: false)
    fake.advance(1000)
    #expect(!status.card.isShown && scene.overlay.image?.version == version)
    graph.camera.set(Camera(centre: west, zoom: 12), animated: false)
    #expect(status.card.isShown)
    fake.advance(1000)
    #expect(!status.card.isShown && scene.overlay.image?.version != version)
  }

  /// INFO-6 and PRIN-2: the overlay's day begins when the camera rests; the strip does not show the day
  /// before in its place.
  @Test func anotherDateWhileTheMapMovesIsNotComputedYet() {
    let graph = launch()
    defer { shutDown(graph) }
    let strip = graph.screen.map.panel.strip
    graph.selection.choose(.sunShade)
    fake.settle()
    #expect(strip.pieces.map(\.state) == [.night] && strip.progress.text == "100 %")
    graph.camera.set(Camera(centre: LatLon(lat: 78, lon: 15.01), zoom: 12), animated: false)
    // There the sun does not set in June.
    graph.selection.pick(date: CivilDate(year: 2025, month: 6, day: 21))
    #expect(!graph.camera.isAtRest)
    #expect(strip.pieces.map(\.state) == [.notComputed] && strip.progress.text == "0 %")
  }

  @Test func thePatternGoesOnFromOneGridToTheNext() throws {
    let middle = worldPt(Self.north, mapZoom: 12)
    func isStripe(_ graph: AppGraph, at x: Double, _ y: Double) throws -> Bool {
      let overlay = graph.screen.map.scene.overlay
      let corner = try #require(overlay.image).cells.grid.cornerPt(column: 0, row: 0)
      return overlay.hatching.isStripe(x: x - corner.x, y: y - corner.y)
    }
    let graph = launch()
    defer { shutDown(graph) }
    graph.selection.choose(.sunShade)
    fake.settle()
    let places = (0..<50).map { (middle.x + Double($0) * 1.7, middle.y + Double($0) * 0.9) }
    let first = try places.map { try isStripe(graph, at: $0.0, $0.1) }
    #expect(first.contains(true) && first.contains(false))
    graph.camera.set(
      Camera(centre: latLon(worldPtX: middle.x + 37, y: middle.y + 11, mapZoom: 12), zoom: 12), animated: false)
    fake.advance(1000)
    #expect(try places.map { try isStripe(graph, at: $0.0, $0.1) } == first)
  }

  @Test func thePictureHasAPixelForEachCell() throws {
    let grid = OverlayGrid(centre: Self.north, mapZoom: 12, widthPt: 16, heightPt: 16, cellPt: 8)
    let count = grid.columns * grid.rows
    var states = [UInt8](repeating: SunState.sun.rawValue, count: count)
    states[1] = SunState.shade.rawValue
    #expect(OverlayPicture(OverlayCells(grid: grid, states: states)).unknown == nil)
    states[2] = SunState.unknown.rawValue
    let picture = OverlayPicture(OverlayCells(grid: grid, states: states))
    #expect(picture.width == grid.columns && picture.height == grid.rows && picture.shade.count == 4 * count)
    #expect(Array(picture.shade.prefix(12)) == [0, 0, 0, 0, 0x3A, 0x64, 0x96, 255, 0, 0, 0, 0])
    let unknown = try #require(picture.unknown)
    #expect(unknown[11] == 255 && unknown.enumerated().allSatisfy { $0.offset == 11 || $0.element == 0 })
  }
}
