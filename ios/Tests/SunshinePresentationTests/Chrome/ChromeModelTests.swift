import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshineState
import Testing

@testable import SunshinePresentation

/// The floating elements over the app's own state (VIEW-10 to VIEW-13, STATE-2, STATE-3).
@MainActor
struct ChromeModelTests {
  private let fake = FakePlatform().withStatedHorizon()

  private func launch(hintDismissed: Bool = true, _ settings: (Settings) -> Void = { _ in }) -> AppGraph {
    let stored = Settings(platform: fake.platform)
    stored.set(.lastView, StoredView(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12))
    stored.set(.hintDismissed, hintDismissed)
    settings(stored)
    stored.shutDown()
    let graph = AppGraph(platform: fake.platform)
    graph.screen.windowChanged(LayoutSize(width: 400, height: 850), insets: LayoutInsets(top: 59, bottom: 34))
    graph.start(.launch)
    return graph
  }

  private func shutDown(_ graph: AppGraph) {
    graph.shutDown {}
    fake.settle()
    fake.cleanUp()
  }

  private func tapMap(_ graph: AppGraph) {
    let scene = graph.screen.map.scene
    scene.touches([scene.sample(id: 1, phase: .began, x: 260, y: 425, realMs: 0)])
    scene.touches([scene.sample(id: 1, phase: .ended, x: 260, y: 425, realMs: 50)])
    fake.advance(400)
  }

  @Test func theLaunchedCardStays5Seconds() {
    let graph = launch()
    defer { shutDown(graph) }
    let top = graph.screen.map.chrome.topCard
    #expect(top.attribution.card.isShown && !top.hint.isShown)
    fake.advance(4999)
    #expect(top.attribution.card.isShown)
    fake.advance(1)
    #expect(!top.attribution.card.isShown && !top.hint.isShown)
  }

  @Test func theFirstTapOnTheMapCollapsesTheLaunchedCard() {
    let graph = launch()
    defer { shutDown(graph) }
    let card = graph.screen.map.chrome.topCard.attribution
    card.mapLine.onOpen?("https://opentopomap.org")
    #expect(card.card.isShown)
    tapMap(graph)
    #expect(!card.card.isShown)
    #expect(!fake.clock.waiting.contains("attribution card"))
  }

  @Test func nothingButItsButtonClosesTheCardThatItOpened() {
    let graph = launch()
    defer { shutDown(graph) }
    let chrome = graph.screen.map.chrome
    let card = chrome.topCard.attribution
    chrome.buttons.attribution.activate()
    #expect(!card.card.isShown && !card.isOpenedByButton)
    chrome.buttons.attribution.activate()
    #expect(card.card.isShown && card.isOpenedByButton)
    fake.advance(60_000)
    tapMap(graph)
    #expect(card.card.isShown)
    chrome.buttons.attribution.activate()
    #expect(!card.card.isShown)
  }

  @Test func theButtonOpensACardThatHasNoRoom() {
    let graph = launch()
    defer { shutDown(graph) }
    let chrome = graph.screen.map.chrome
    chrome.measured(.overlayToggle, LayoutSize(width: 300, height: 280))
    chrome.measured(.topCard, LayoutSize(width: 384, height: 200))
    #expect(chrome.layout.hidden == [.topCard])
    #expect(chrome.topCard.attribution.card.isShown, "a hidden card keeps its state")
    chrome.buttons.attribution.activate()
    #expect(chrome.topCard.attribution.isOpenedByButton && chrome.layout.hidden.isEmpty)
    #expect(chrome.layout.scrolling == [.topCard])
    chrome.buttons.attribution.activate()
    #expect(!chrome.topCard.attribution.card.isShown)
  }

  /// A phone on its side at the largest text: with 24 pt around them, 8 pt and a line of 73 pt under them the
  /// chips of 226 pt need 331 pt.
  @Test func thePanelScrollsWholeWhereItsChipsHaveNoRoom() {
    let graph = launch()
    defer { shutDown(graph) }
    graph.screen.windowChanged(LayoutSize(width: 667, height: 375), insets: LayoutInsets())
    let chrome = graph.screen.map.chrome
    chrome.measured(.searchPill, LayoutSize(width: 225.5, height: 210))
    chrome.measured(.overlayToggle, LayoutSize(width: 279, height: 20))
    #expect(!chrome.layout.panelScrollsWhole, "nothing is known of the chips")
    chrome.measuredChips(226, line: 73)
    #expect(chrome.layout.panelRoom == 359 && !chrome.layout.panelScrollsWhole)
    chrome.measured(.overlayToggle, LayoutSize(width: 279, height: 160))
    #expect(chrome.layout.panelRoom == 191 && chrome.layout.panelScrollsWhole)
    // The part of the window under the safe area belongs to the docked panel, not to its room.
    graph.screen.windowChanged(LayoutSize(width: 400, height: 850), insets: LayoutInsets(top: 59, bottom: 34))
    chrome.measuredChips(226, line: 73)
    #expect(chrome.layout.panelRoom == 389 && !chrome.layout.panelScrollsWhole)
    chrome.measuredChips(270, line: 73)
    #expect(chrome.layout.panelScrollsWhole)
  }

  /// The keyboard of the search takes 336 pt from below while the chips are measured. Once it is gone they
  /// have room again, and the row stays in place (INFO-3).
  @Test func theChipsStayInPlaceAfterTheKeyboardHasGone() {
    let graph = launch()
    defer { shutDown(graph) }
    let window = LayoutSize(width: 402, height: 874)
    let chrome = graph.screen.map.chrome
    graph.screen.windowChanged(window, insets: LayoutInsets(top: 62, bottom: 336))
    chrome.measuredChips(48, line: 21)
    graph.screen.windowChanged(window, insets: LayoutInsets(top: 62, bottom: 34))
    #expect(!chrome.layout.panelScrollsWhole)
  }

  /// The sizes that the simulator showed on an iPhone 17: at the first start the hint leaves 39 pt over the
  /// crosshair. The latest horizon's counts, a line of two rows, have to stand there (CFG-4, VIEW-11).
  @Test func theDebugBoxHasRoomUnderTheHint() throws {
    let graph = launch(hintDismissed: false)
    defer { shutDown(graph) }
    graph.screen.windowChanged(LayoutSize(width: 402, height: 874), insets: LayoutInsets(top: 62, bottom: 34))
    let chrome = graph.screen.map.chrome
    chrome.measured(.searchPill, LayoutSize(width: 330, height: 48))
    chrome.measured(.settingsButton, LayoutSize(width: 48, height: 48))
    chrome.measured(.overlayToggle, LayoutSize(width: 180, height: 48))
    chrome.measured(.topCard, LayoutSize(width: 386, height: 172))
    // `Overlay tiles` without a value has given way before.
    chrome.debug.box.rows = [
      "Horizon tiles: network 12, storage 0, memory 0, unavailable 0", "Memory: 12.0 MiB of elevation tiles",
    ].map { Element(.unnamed, .text, text: $0) }
    chrome.debug.box.isShown = true
    let row = TypeStyle.mono.size * Typeface.lineShare
    // As the views do it: what has room is drawn, and what is drawn is measured.
    var drawn: [Element] = chrome.debug.box.rows
    for _ in 0..<5 {
      let rows = drawn.reduce(0) { $0 + ($1.text.count > 48 ? 2 : 1) }
      chrome.measured(
        .debugBox, LayoutSize(width: 386, height: 2 * Metrics.debugPadding + Double(rows) * row), lines: drawn.count)
      drawn = chrome.debug.rows(in: chrome.layout.debugLines)
    }
    #expect(drawn.map { String($0.text.prefix(13)) } == ["Horizon tiles"])
    let box = try #require(chrome.layout.frames[.debugBox])
    #expect(box.y + box.height <= 401.5 && box.height >= 2 * row)
    #expect(!chrome.layout.hidden.contains(.debugBox) && !chrome.layout.scrolling.contains(.topCard))
  }

  @Test func theOpenedCardStandsInTheHintsPlace() {
    let graph = launch(hintDismissed: false)
    defer { shutDown(graph) }
    let chrome = graph.screen.map.chrome
    let top = chrome.topCard
    #expect(top.hint.isShown && !top.attribution.card.isShown)
    chrome.buttons.attribution.activate()
    #expect(!top.hint.isShown && top.attribution.card.isShown)
    chrome.buttons.attribution.activate()
    #expect(top.hint.isShown && !top.attribution.card.isShown)
  }

  @Test func theHintLeavesWithSunAndShadeAndComesBackWithOff() {
    // Below zoom 11, where the overlay computes nothing: this platform has no thread that could wait
    // for an elevation tile.
    let graph = launch(hintDismissed: false) {
      $0.set(.lastView, StoredView(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 10))
    }
    defer { shutDown(graph) }
    let top = graph.screen.map.chrome.topCard
    fake.advance(20_000)
    #expect(top.hint.isShown)
    // The launch's card takes the place, for 5 s from then on (overview A14).
    graph.selection.choose(.sunShade)
    #expect(!top.hint.isShown && top.attribution.card.isShown)
    fake.advance(5000)
    #expect(!top.hint.isShown && !top.attribution.card.isShown)
    graph.selection.choose(.off)
    #expect(top.hint.isShown && !top.attribution.card.isShown)
  }

  @Test func gotItDismissesTheHintForGoodAndLeavesTheCardCollapsed() {
    let graph = launch(hintDismissed: false)
    let top = graph.screen.map.chrome.topCard
    top.gotIt.activate()
    #expect(!top.hint.isShown && !top.attribution.card.isShown)
    graph.selection.choose(.sunShade)
    graph.selection.choose(.off)
    #expect(!top.hint.isShown && !top.attribution.card.isShown)
    #expect(graph.settings.values.hintDismissed)
    graph.shutDown {}
    fake.settle()
    let second = AppGraph(platform: fake.platform)
    defer { shutDown(second) }
    #expect(!second.screen.map.chrome.topCard.hint.isShown)
    #expect(second.screen.map.chrome.topCard.attribution.card.isShown)
  }

  @Test func thePillFollowsTheCrosshairAndTheFormat() {
    let graph = launch()
    defer { shutDown(graph) }
    let text = graph.screen.map.chrome.buttons.coordinates
    #expect(text.text == "46.6863° N, 7.8632° E")
    graph.settings.set(.coordinates, .lv95)
    #expect(text.text == "2'632'479, 1'170'652")
    graph.settings.set(.coordinates, .dms)
    let first = text.text
    tapMap(graph)
    #expect(text.text != first && text.text.contains("′"))
    #expect(text.text == coordinatesText(graph.camera.camera.centre, format: .dms))
  }

  @Test func theOfflineNoticeFollowsTheNetworkAndHasAPlaceWhileItIsShown() {
    let graph = launch()
    defer { shutDown(graph) }
    let chrome = graph.screen.map.chrome
    chrome.measured(.offlineNotice, LayoutSize(width: 300, height: 34))
    #expect(!chrome.offline.isShown && chrome.layout.frames[.offlineNotice] == nil)
    fake.connectivity.set(online: false)
    fake.settle()
    #expect(chrome.offline.isShown && chrome.layout.frames[.offlineNotice] != nil)
    fake.connectivity.set(online: true)
    fake.settle()
    #expect(!chrome.offline.isShown && chrome.layout.frames[.offlineNotice] == nil)
  }

  @Test func theDebugBoxTakesTheHeightOfItsLines() {
    let graph = launch()
    defer { shutDown(graph) }
    let chrome = graph.screen.map.chrome
    chrome.debug.box.rows = (1...10).map { Element(.unnamed, .text, text: "Line \($0)") }
    chrome.debug.box.isShown = true
    chrome.measured(.debugBox, LayoutSize(width: 384, height: 246), lines: 10)
    #expect(chrome.layout.debugLines == nil && chrome.layout.frames[.debugBox]?.height == 246)
    chrome.measured(.overlayToggle, LayoutSize(width: 300, height: 200))
    // 114 pt are left over the crosshair: four lines of 24 pt and the box around them.
    #expect(chrome.layout.debugLines == 4 && chrome.layout.frames[.debugBox]?.height == 102)
    // The box that is drawn with fewer lines still counts as the whole one.
    chrome.measured(.debugBox, LayoutSize(width: 384, height: 102), lines: 4)
    #expect(chrome.layout.debugLines == 4)
    chrome.measured(.overlayToggle, LayoutSize(width: 300, height: 48))
    #expect(chrome.layout.debugLines == nil)
  }
}
