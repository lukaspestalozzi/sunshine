import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshineState
import Testing

@testable import SunshinePresentation

/// The lines of the debug box (CFG-4, overview decision 15).
@MainActor
struct DebugBoxTests {
  private let fake = FakePlatform().withStatedHorizon()

  private func launch(_ switches: [SettingKey<Bool>]) -> AppGraph {
    let stored = Settings(platform: fake.platform)
    for key in switches { stored.set(key, true) }
    stored.shutDown()
    let graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    return graph
  }

  private func shutDown(_ graph: AppGraph) {
    graph.shutDown {}
    fake.settle()
    fake.cleanUp()
  }

  private func names(_ rows: [Element]) -> [String] {
    rows.map { String($0.text.split(separator: ":")[0]) }
  }

  @Test func theBoxShowsOnlyWhileASwitchIsOn() {
    let graph = launch([])
    defer { shutDown(graph) }
    let box = graph.screen.map.chrome.debug.box
    #expect(!box.isShown && box.rows.isEmpty)
    graph.settings.set(.debugTiles, true)
    graph.settings.set(.debugDayState, true)
    #expect(box.isShown && box.rows.count == 8)
    graph.settings.set(.debugTiles, false)
    #expect(box.isShown && box.rows.count == 5)
    graph.settings.set(.debugDayState, false)
    #expect(!box.isShown && box.rows.isEmpty)
  }

  @Test func everyGroupHasItsLinesInOrder() {
    let graph = launch([.debugAgreement, .debugDayState, .debugTiles, .debugTimings])
    defer { shutDown(graph) }
    #expect(
      names(graph.screen.map.chrome.debug.box.rows) == [
        "Horizon", "Sun periods", "Overlay", "Whole day", "Overlay tiles", "Horizon tiles", "Memory", "Steps ready",
        "Cell and step", "Area and zoom", "Reused cells", "Kept days", "Agreement",
      ])
  }

  @Test func theDurationsAreTheLatest() {
    let graph = launch([.debugTimings])
    defer { shutDown(graph) }
    // The launch has computed the sun periods from the stated horizon.
    graph.stats.timings.sunPeriods = nil
    let rows = graph.screen.map.chrome.debug.box.rows
    #expect(rows.map(\.text) == ["Horizon", "Sun periods", "Overlay", "Whole day"].map { $0 + ": none yet" })
    graph.stats.timings.horizon = 123.4
    graph.stats.timings.sunPeriods = 2.06
    graph.stats.timings.overlay = 9.96
    graph.stats.timings.wholeDay = 4567.5
    #expect(
      rows.map(\.text) == ["Horizon: 123 ms", "Sun periods: 2.1 ms", "Overlay: 10 ms", "Whole day: 4568 ms"])
    graph.stats.timings.horizonTiles = 100
    #expect(rows[0].text == "Horizon: 123 ms, of it 100 ms on tiles")
    #expect(graph.screen.map.chrome.debug.box.rows.elementsEqual(rows) { $0 === $1 })
  }

  @Test func theLinesWithoutAValueGiveWayFirst() {
    let graph = launch([.debugTimings, .debugTiles])
    defer { shutDown(graph) }
    let model = graph.screen.map.chrome.debug
    graph.stats.timings.sunPeriods = nil
    graph.stats.timings.overlay = 80
    #expect(names(model.rows(in: 3)) == ["Horizon", "Overlay", "Memory"])
    #expect(names(model.rows(in: 1)) == ["Overlay"])
    #expect(model.rows(in: 0).isEmpty)
    #expect(model.rows(in: nil).count == 7 && model.rows(in: 9).count == 7)
  }
}
