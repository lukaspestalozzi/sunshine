import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshineState
import Testing

@testable import SunshinePresentation

/// What the screen shows of the user's location (POS-1 to POS-4, LOOK-4).
@MainActor
struct LocationTests {
  private let fake = FakePlatform().withStatedHorizon()
  private let interlaken = LatLon(lat: 46.6863, lon: 7.8632)

  private func launch(
    _ access: LocationAccess = .whenInUse(precise: true), startAt: SunshineData.StartAt = .lastView
  ) -> AppGraph {
    let stored = Settings(platform: fake.platform)
    stored.set(.lastView, StoredView(centre: interlaken, zoom: 12))
    stored.set(.startAt, startAt)
    stored.shutDown()
    fake.location.change(access: access)
    let graph = AppGraph(platform: fake.platform)
    graph.screen.windowChanged(LayoutSize(width: 400, height: 800), insets: LayoutInsets(top: 59, bottom: 34))
    graph.screen.map.scene.viewChanged(widthPt: 400, heightPt: 800)
    graph.start(.launch)
    fake.settle()
    return graph
  }

  private func shutDown(_ graph: AppGraph) {
    graph.shutDown {}
    fake.settle()
    fake.cleanUp()
  }

  private func report(_ place: LatLon, accuracy: Double = 10) {
    fake.location.report(Position(place: place, accuracy: accuracy, takenAt: fake.clock.now))
  }

  // MARK: The button

  @Test func theButtonShowsItsState() {
    let graph = launch()
    defer { shutDown(graph) }
    let model = graph.screen.map.chrome.location
    #expect(model.button.states == ["symbol": "location_searching", "icon": "steady"])
    model.button.activate()
    #expect(model.button.states == ["symbol": "location_searching", "icon": "pulsing"])
    report(interlaken)
    #expect(model.button.states == ["symbol": "my_location", "icon": "steady"])
    #expect(model.button.symbol == "my_location" && model.iconOpacity == 1)
    #expect(model.button.accessibleName == "My location")
  }

  /// The fake clock, which draws no decoration, counts those that run.
  private struct CountingClock: Clock {
    let inner: ManualClock
    let running = Guarded(0)
    var now: Instant { inner.now }
    var zone: any ZoneRules { inner.zone }
    func refreshZone() { inner.refreshZone() }
    func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
      inner.after(ms, label, fire)
    }
    func animate(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (Double) -> Void) -> Cancel {
      inner.animate(ms, label, frame)
    }
    func transition(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (Double) -> Void) -> Cancel {
      inner.transition(ms, label, frame)
    }
    func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel { inner.onFrame(f) }
    func decorate(_ f: @escaping @MainActor () -> Void) -> Cancel {
      running.with { $0 += 1 }
      return Cancel { [running] in running.with { $0 -= 1 } }
    }
    func stopwatch() -> @Sendable () -> Double { inner.stopwatch() }
  }

  /// No frame is drawn for a pulse that another page covers.
  @Test func thePulseRestsWhileAnotherPageCoversTheMap() {
    let clock = CountingClock(inner: fake.clock)
    fake.location.change(access: .whenInUse(precise: true))
    var platform = fake.platform
    platform.clock = clock
    let graph = AppGraph(platform: platform)
    defer { shutDown(graph) }
    graph.start(.launch)
    fake.settle()
    var pulses: Int { clock.running.with { $0 } }
    #expect(pulses == 0)
    graph.screen.map.chrome.location.button.activate()
    #expect(pulses == 1)
    graph.router.open(.settings)
    #expect(pulses == 0)
    graph.router.open(.map)
    #expect(graph.location.button == .waiting && pulses == 1)
    graph.screen.map.chrome.location.button.activate()
    #expect(pulses == 0)
  }

  @Test func withReducedMotionTheWaitingIconIsDimmed() {
    fake.system.change(reduceMotion: true)
    let graph = launch()
    defer { shutDown(graph) }
    let model = graph.screen.map.chrome.location
    model.button.activate()
    #expect(model.button.states["icon"] == "dimmed" && model.iconOpacity == Metrics.dimmed)
    model.button.activate()
    #expect(model.button.states["icon"] == "steady" && model.iconOpacity == 1)
  }

  /// `Zoom in` of assistive technology stands for a gesture: the user has moved the map (VIEW-9), and the
  /// launch's card goes (VIEW-13).
  @Test(arguments: ["Zoom in", "Zoom out"])
  func aNamedActionOfTheMapCountsAsAGesture(_ action: String) {
    let graph = launch(startAt: .myLocation)
    defer { shutDown(graph) }
    graph.settings.set(.hintDismissed, true)
    graph.screen.map.scene.map.onAction?(action)
    fake.advance(1000)
    #expect(graph.camera.camera.zoom == (action == "Zoom in" ? 13 : 11))
    #expect(!graph.screen.map.chrome.topCard.attribution.card.isShown)
    report(LatLon(lat: 46.5935, lon: 7.9091))
    #expect(graph.camera.camera.centre == interlaken)
  }

  // MARK: The notice

  @Test(arguments: [
    (LocationAccess.denied, true, "Location access is off for Sunshine."),
    (.denied, false, "Location is switched off."),
    (
      .whenInUse(precise: false), true,
      "Approximate location only. Allow precise location for your exact position."
    ),
  ])
  func theNoticeHasItsTextAndItsAction(_ access: LocationAccess, _ isOn: Bool, _ text: String) {
    let graph = launch(access)
    defer { shutDown(graph) }
    fake.location.change(servicesEnabled: isOn)
    let model = graph.screen.map.chrome.notice
    #expect(!model.notice.isShown)
    graph.screen.map.chrome.location.button.activate()
    let hasAction = access == .denied
    #expect(model.notice.isShown && model.notice.visibleText == text + (hasAction ? " Settings" : ""))
    #expect(graph.screen.announcements.contains(Announcement(id: .unnamed, text: text)))
    #expect(graph.router.dialog == nil)
    guard hasAction else { return }
    model.action.activate()
    #expect(!model.notice.isShown && fake.system.appSettingsOpened == 1)
  }

  /// Each path: the pt to the side and the time of each sample in ms.
  @Test(arguments: [
    ([(100.0, 200.0), (190, 400)], true), ([(-190.0, 400.0)], true), ([(30.0, 50.0)], true),
    ([(30.0, 400.0)], false), ([(100.0, 50.0), (90, 60)], false), ([(5.0, 5.0)], false),
  ])
  func aSwipeToTheSideTakesTheNoticeAway(_ path: [(Double, Double)], _ isAway: Bool) throws {
    let graph = launch(.denied)
    defer { shutDown(graph) }
    graph.screen.map.chrome.location.button.activate()
    let model = graph.screen.map.chrome.notice
    let touch = { (phase: TouchPhase, x: Double, ms: Double) in
      model.touches([model.sample(id: 7, phase: phase, x: 200 + x, y: 600, realMs: ms)], width: 384)
    }
    touch(.began, 0, 0)
    for (x, ms) in path {
      touch(.moved, x, ms)
      #expect(model.pulled == x)
    }
    let last = try #require(path.last)
    touch(.ended, last.0, last.1)
    #expect(model.notice.isShown == !isAway && model.pulled == 0)
  }

  @Test func assistiveTechnologyDismissesTheNotice() {
    let graph = launch(.denied)
    defer { shutDown(graph) }
    graph.screen.map.chrome.location.button.activate()
    let model = graph.screen.map.chrome.notice
    #expect(model.text.actions == ["Dismiss"])
    model.text.onAction?("Dismiss")
    #expect(!model.notice.isShown && graph.location.notice == nil)
  }

  // MARK: The dot

  @Test func theDotLiesAtThePositionWithItsAccuracy() throws {
    let graph = launch()
    defer { shutDown(graph) }
    let dot = graph.screen.map.scene.position
    #expect(!dot.dot.isShown && !dot.accuracy.isShown && dot.centre == nil)
    report(interlaken, accuracy: 300)
    #expect(dot.dot.isShown && dot.accuracy.isShown && dot.isFresh && dot.dot.states["age"] == "fresh")
    let centre = try #require(dot.centre)
    #expect(abs(centre.x - 200) < 0.001 && abs(centre.y - 400) < 0.001)
    // On EARTH-3's sphere: 2π × 6 371 000 m × cos 46.6863° ÷ (512 × 2^12) is 13.094 m per pt.
    #expect(abs(dot.accuracyRadiusPt - 22.911) < 0.001)
    fake.advance(30_000)
    #expect(!dot.isFresh && dot.dot.states["age"] == "old" && dot.dot.isShown)
  }

  @Test func theDotMovesWithTheMapAndLeavesTheView() throws {
    let graph = launch()
    defer { shutDown(graph) }
    let dot = graph.screen.map.scene.position
    report(interlaken, accuracy: 2000)
    let map = Camera(centre: interlaken, zoom: 12)
    graph.camera.set(Camera(centre: map.position(right: 150, below: 0), zoom: 12), animated: false)
    fake.settle()
    #expect(abs(try #require(dot.centre).x - 50) < 0.001 && dot.dot.isShown)
    // The circle of 152.6 pt is still seen when the dot is not.
    graph.camera.set(Camera(centre: map.position(right: 300, below: 0), zoom: 12), animated: false)
    fake.settle()
    #expect(!dot.dot.isShown && dot.accuracy.isShown)
    graph.camera.set(Camera(centre: map.position(right: 400, below: 0), zoom: 12), animated: false)
    fake.settle()
    #expect(!dot.dot.isShown && !dot.accuracy.isShown)
  }

  // MARK: `Start at` `My location` (POS-1, POS-2, VIEW-9)

  @Test func afterALaunchTheFirstPositionMovesTheMapOnce() {
    let graph = launch(startAt: .myLocation)
    defer { shutDown(graph) }
    let grindelwald = LatLon(lat: 46.6242, lon: 8.0414)
    #expect(graph.camera.camera == Camera(centre: interlaken, zoom: 12))
    report(grindelwald)
    fake.advance(1000)
    #expect(graph.camera.camera == Camera(centre: grindelwald, zoom: 12))
    fake.advance(2000)
    report(interlaken)
    fake.advance(1000)
    #expect(graph.camera.camera.centre == grindelwald && graph.location.position?.place == interlaken)
  }

  @Test func choosingMyLocationAsksAndTheNoteFollowsTheAnswer() throws {
    let graph = launch(.notDetermined)
    defer { shutDown(graph) }
    let note = graph.screen.settings.startAtNote
    graph.router.open(.settings)
    #expect(!note.isShown)
    graph.router.present(.choice(.startAt))
    #expect(fake.location.questions == 0)
    try #require(graph.screen.choice.options.rows.first { $0.text == "My location" }).activate()
    fake.settle()
    #expect(fake.location.questions == 1 && note.isShown)
    fake.location.change(access: .denied)
    fake.settle()
    #expect(note.isShown && note.text == "Location access is off: the map opens at the last view.")
    #expect(graph.settings.values.startAt == .myLocation)
    fake.location.change(access: .whenInUse(precise: true))
    fake.settle()
    #expect(!note.isShown)
  }

  @Test func theNoteStandsWhileAccessIsNotDecided() {
    let graph = launch(.notDetermined, startAt: .myLocation)
    defer { shutDown(graph) }
    graph.router.open(.settings)
    fake.settle()
    #expect(graph.screen.settings.startAtNote.isShown && fake.location.questions == 0)
  }
}
