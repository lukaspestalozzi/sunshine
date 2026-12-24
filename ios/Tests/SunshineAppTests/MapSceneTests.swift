import Foundation
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshineState
import Testing

@testable import SunshineApp
@testable import SunshinePresentation

/// What the map draws, frame by frame (VIEW-5 to VIEW-7, EARTH-4).
@MainActor
struct MapSceneTests {
  private let fake = FakePlatform().withStatedHorizon()

  /// The frames of a PNG of 256 × 256 px.
  private nonisolated static let png: Data = {
    func chunk(_ type: String, _ body: [UInt8]) -> [UInt8] {
      [0, 0, 0, UInt8(body.count)] + Array(type.utf8) + body + [0, 0, 0, 0]
    }
    return Data(
      [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] + chunk("IHDR", [0, 0, 1, 0, 0, 0, 1, 0, 8, 2, 0, 0, 0])
        + chunk("IDAT", [1]) + chunk("IEND", []))
  }()

  /// The app at Interlaken in a window of 393 × 852 pt; `answer`: by the zoom of a map tile.
  private func launch(zoom: Double = 12, _ answer: @escaping @Sendable (Int) -> ScriptedAnswer?) -> AppGraph {
    fake.http.answer { request in
      guard request.url.hasPrefix("https://tile.opentopomap.org/") else { return nil }
      return answer(Int(request.url.split(separator: "/")[2])!)
    }
    Settings(platform: fake.platform).set(
      .lastView, StoredView(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: zoom))
    let graph = AppGraph(platform: fake.platform)
    graph.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets())
    graph.start(.launch)
    fake.settle()
    return graph
  }

  private func shutDown(_ graph: AppGraph) {
    graph.shutDown {}
    fake.settle()
    fake.cleanUp()
  }

  @Test func everyFrameSinceTheLaunchShowsTheStartView() throws {
    let graph = launch { _ in .answer(body: Self.png) }
    defer { shutDown(graph) }
    let frames = fake.hook.frames
    #expect(!frames.isEmpty)
    #expect(frames.allSatisfy { $0.centre == LatLon(lat: 46.6863, lon: 7.8632) && $0.zoom == 12 })
    let last = try #require(frames.last)
    #expect(last.tiles.count == graph.screen.map.scene.tiles.count && !last.tiles.isEmpty)
    #expect(last.tiles.allSatisfy { $0.key.z == 13 && $0.width == 256 })
    let crosshair = graph.screen.map.scene.crosshair
    #expect(crosshair.x == 196.5 && crosshair.y == 426)
    // A map that stands draws the same again at most.
    fake.advance(10_000)
    #expect(fake.hook.frames.last == last)
  }

  /// The map view of a page's return is a new one: it draws a frame, of the camera that was left (VIEW-3).
  @Test func theReturnFromAPageDrawsTheMapAsItWasLeft() throws {
    let graph = launch { _ in .answer(body: Self.png) }
    defer { shutDown(graph) }
    let left = try #require(fake.hook.frames.last)
    for page in [Page.settings, .search] {
      graph.router.open(page)
      fake.settle()
      let before = fake.hook.frames.count
      graph.router.back()
      fake.settle()
      let since = fake.hook.frames.dropFirst(before)
      #expect(!since.isEmpty && since.allSatisfy { $0.centre == left.centre && $0.zoom == left.zoom })
      #expect(since.last?.tiles == left.tiles)
    }
  }

  @Test func aLowerZoomStandsInWhileATileLoads() throws {
    let graph = launch { $0 == 13 ? .answer(body: Self.png) : nil }
    defer { shutDown(graph) }
    let scene = graph.screen.map.scene
    graph.camera.zoomIn()
    fake.advance(1000)
    #expect(scene.zoom == 13)
    #expect(!scene.tiles.isEmpty)
    for tile in scene.tiles {
      #expect(tile.place.z == 14 && tile.key == TileKey(z: 13, x: tile.place.x / 2, y: tile.place.y / 2))
      #expect(tile.frame.width == 256 && tile.part.width == 0.5)
      #expect(tile.part.x == Double(tile.place.x % 2) / 2 && tile.part.y == Double(tile.place.y % 2) / 2)
    }
    // The frame has each image once, at its whole size.
    let drawn = try #require(fake.hook.frames.last).tiles
    #expect(Set(drawn.map(\.key)).count == drawn.count && drawn.allSatisfy { $0.width == 512 })
  }

  @Test func nothingStandsInForATileThatFailed() {
    let graph = launch { $0 == 13 ? .answer(body: Self.png) : .failure(.network) }
    defer { shutDown(graph) }
    #expect(!graph.screen.map.scene.tiles.isEmpty)
    graph.camera.zoomIn()
    fake.advance(1000)
    #expect(graph.screen.map.scene.tiles.isEmpty)
  }

  @Test func aMotionAsksOnlyForTheTilesOfItsEnd() {
    let graph = launch { _ in .answer(body: Self.png) }
    defer { shutDown(graph) }
    let before = fake.http.calls.count
    graph.camera.set(Camera(centre: LatLon(lat: 46.6863, lon: 9.8632), zoom: 12), animated: true)
    fake.advance(1000)
    let scene = graph.screen.map.scene
    let sent = fake.http.calls.dropFirst(before).map(\.request.url).filter { $0.contains("opentopomap") }
    #expect(sent.count == scene.tiles.count)
  }

  @Test func aTileIsShownWithItsPicture() throws {
    let graph = launch { _ in .answer(body: Self.png) }
    defer { shutDown(graph) }
    let scene = graph.screen.map.scene
    scene.decode { $0.count }
    // Until the pictures are there, nothing is drawn.
    _ = fake.clock.fireNext()
    #expect(scene.tiles.isEmpty)
    fake.settle()
    let first = try #require(scene.tiles.first)
    #expect(scene.picture(of: first.key) as? Int == Self.png.count)
    #expect(fake.hook.frames.last?.tiles.count == scene.tiles.count)
  }

  // MARK: What the view's layers show (STEPS 4.6 item 9)

  /// With a view the frames are of its layers, one for each frame, and none while no view is on a screen.
  @Test func theFramesAreOfTheViewsLayers() throws {
    let graph = launch { _ in .answer(body: Self.png) }
    defer { shutDown(graph) }
    let scene = graph.screen.map.scene
    let own = try #require(fake.hook.frames.last)
    var layers: DrawnMap? = DrawnMap()
    layers?.motions = ["position"]
    layers?.attitude = MapAttitude(right: (0, 1, 0, 0), down: (-1, 0, 0, 0))
    layers?.tiles = [DrawnTile(key: TileKey(z: 1, x: 0, y: 0), x: 1, y: 2, width: 3, height: 3)]
    var reads = 0
    scene.drawn {
      reads += 1
      return layers
    }
    let before = fake.hook.frames.count
    scene.redraw()
    fake.settle()
    #expect(fake.hook.frames.count == before + 1 && reads == 1)
    let frame = try #require(fake.hook.frames.last)
    #expect(frame.motions == ["position"] && frame.bearing == -90 && frame.tilt == 0 && frame.tiles == layers?.tiles)
    #expect(frame.centre == own.centre && frame.widthPt == 393 && frame.heightPt == 852)
    // A turn needs no frame to be seen.
    layers?.attitude = MapAttitude(right: (1, 0, 0, 0), down: (0, 0.6, 0.8, 0))
    #expect(abs((scene.frameNow()?.tilt ?? 0) - 53.13) < 0.01 && fake.hook.frames.count == before + 1)
    layers = nil
    scene.redraw()
    fake.settle()
    #expect(fake.hook.frames.count == before + 1 && scene.frameNow() == nil)
  }

  /// The first frame of a new view is reported, and it is of the camera of that moment (VIEW-3, FIND-7).
  @Test func aNewViewBeginsWithTheMapAsItIs() throws {
    let graph = launch { _ in .answer(body: Self.png) }
    defer { shutDown(graph) }
    let scene = graph.screen.map.scene
    let there = LatLon(lat: 46.57763, lon: 8.00547)
    graph.camera.set(Camera(centre: there, zoom: 12), animated: false)
    #expect(scene.centre != there)
    let before = fake.hook.frames.count
    scene.viewBegins()
    #expect(scene.centre == there && fake.hook.frames.count == before)
    scene.viewIsNew()
    #expect(fake.hook.frames.count == before + 1 && fake.hook.frames.last?.centre == there)
  }

  @Test func aFlatMapIsNorthUpAndAPerspectiveIsATilt() {
    let flat = MapAttitude(right: (0.5, 0, 0, 0), down: (0, 2, 0, 0))
    #expect(flat.bearing == 0 && flat.tilt == 0)
    #expect(MapAttitude(right: (1, 0, 0, 0.001), down: (0, 1, 0, 0)).tilt > 0)
    let turned = MapAttitude(right: (cos(0.1), sin(0.1), 0, 0), down: (-sin(0.1), cos(0.1), 0, 0))
    #expect(abs(turned.bearing + 0.1 * 180 / .pi) < 1e-9 && turned.tilt == 0)
  }

  @Test func aPartOfATileSaysWhereAllOfItWouldLie() {
    let tile = SceneTile.drawn(
      TileKey(z: 12, x: 1, y: 1), LayoutRect(x: 0.5, y: 0, width: 0.25, height: 0.25),
      in: LayoutRect(x: 100, y: 50, width: 64, height: 64))
    #expect(tile.x == -28 && tile.y == 50 && tile.width == 256 && tile.height == 256 && tile.share == 0.25)
  }
}
