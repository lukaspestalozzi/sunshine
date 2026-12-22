import Foundation
import SunshineCore
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

@testable import SunshineApp

/// APPLE-3 and VIEW-4: one app in the process, whatever the system does with its scene.
@MainActor
struct AppHostTests {
  private let fake = FakePlatform().withStatedHorizon()
  private let host: AppHost
  private let shown = Shown()

  private final class Shown { var graphs: [AppGraph] = [] }

  init() { host = AppHost(platform: fake.platform) }

  private func connect(_ scene: String, restoring data: Data? = nil) {
    host.connect(scene: scene, restoring: data) { [shown] in shown.graphs.append($0) }
  }

  /// The app in its first scene, with a page open and another time selected.
  private func begin() -> AppGraph {
    connect("one")
    let graph = shown.graphs[0]
    graph.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    graph.selection.pick(date: CivilDate(year: 2025, month: 6, day: 21))
    graph.router.open(.search)
    graph.search.type("wengen")
    fake.settle()
    return graph
  }

  @Test func theSameSceneThatConnectsAgainShowsTheAppThatStillRuns() {
    let graph = begin()
    let selected = graph.selection.selected
    host.enteredBackground()
    let saved = host.savedState()
    host.disconnected()
    #expect(saved != nil && host.savedState() == saved)
    fake.settle()
    connect("one", restoring: saved)
    host.enteredForeground()
    fake.settle()
    #expect(shown.graphs.count == 2 && shown.graphs[1] === graph, "no second graph")
    #expect(graph.router.page == .search && graph.search.text == "wengen" && graph.selection.selected == selected)
    end()
  }

  /// POS-5: without a scene there is no map screen, also where the system did not tell of the background.
  @Test func aSceneThatIsTakenAwayPutsTheAppInTheBackground() {
    fake.location.change(access: .whenInUse(precise: true))
    connect("one")
    fake.settle()
    #expect(fake.location.isRunning)
    host.disconnected()
    #expect(!fake.location.isRunning)
    connect("one")
    #expect(!fake.location.isRunning, "it connects before it comes to the front")
    host.enteredForeground()
    #expect(fake.location.isRunning && shown.graphs[0] === shown.graphs[1])
    end()
  }

  /// STATE-3: a start after the user closed the app is a launch, also in the same process.
  @Test(arguments: [true, false])
  func afterTheUserClosedTheAppANewSceneIsALaunch(_ isToldBefore: Bool) {
    let old = begin()
    host.enteredBackground()
    host.disconnected()
    if isToldBefore { host.discarded(scenes: ["one"]) }
    connect("two")
    #expect(shown.graphs.count == 1, "the old graph has not closed its databases yet")
    fake.settle()
    if !isToldBefore { host.discarded(scenes: ["one"]) }
    fake.settle()
    #expect(shown.graphs.count == 2 && shown.graphs[1] !== old)
    let graph = shown.graphs[1]
    #expect(graph.router.page == .map && graph.selection.selected == fake.clock.now)
    #expect(throws: SQLiteError.self) { try old.databases.tiles?.execute("SELECT 1") }
    // Only the new one hears of the device.
    fake.location.change(access: .whenInUse(precise: true))
    #expect(fake.location.isRunning && !graph.location.isAccessMissing && old.location.isAccessMissing)
    end()
  }

  @Test func aNewProcessReturnsWithWhatTheSystemKept() throws {
    _ = begin()
    host.enteredBackground()
    let saved = try #require(host.savedState())
    end()
    let next = AppHost(platform: fake.platform)
    var graph: AppGraph?
    next.connect(scene: "one", restoring: saved) { graph = $0 }
    // The system tells of older scenes after the new one has connected.
    next.discarded(scenes: ["zero", "one"])
    #expect(graph?.router.page == .search)
    #expect(graph?.selection.day.date == CivilDate(year: 2025, month: 6, day: 21))
    var isDown = false
    graph?.shutDown { isDown = true }
    fake.settle()
    #expect(isDown)
    next.connect(scene: "three", restoring: Data("no state".utf8)) { graph = $0 }
    fake.settle()
    #expect(graph?.router.page == .map)
    graph?.shutDown {}
    fake.cleanUp()
  }

  @Test func aSceneThatLeavesWhileTheLastAppEndsBeginsInTheBackground() {
    fake.location.change(access: .whenInUse(precise: true))
    _ = begin()
    host.disconnected()
    connect("two")
    host.enteredBackground()
    #expect(host.savedState() == nil)
    fake.settle()
    #expect(shown.graphs.count == 2 && host.savedState() != nil && !fake.location.isRunning)
    host.enteredForeground()
    #expect(fake.location.isRunning)
    end()
  }

  private func end() {
    shown.graphs.last?.shutDown {}
    fake.settle()
    fake.cleanUp()
  }
}
