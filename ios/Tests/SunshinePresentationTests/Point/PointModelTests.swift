import SunshineApp
import SunshineCore
import SunshinePlatform
import SunshineState
import Testing

@testable import SunshinePresentation

private func at(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 0, _ minute: Int = 0) -> Instant {
  resolve(
    CivilDate(year: year, month: month, day: day), WallTime(hour: hour, minute: minute), in: FixedZone(), keeping: nil)
}

/// The strip, the badge, the headline and the sun line over a whole app with stated horizons (INFO-6 to
/// INFO-8, INFO-10, PRIN-2).
@MainActor
struct PointModelTests {
  private static let place = LatLon(lat: 46.6863, lon: 7.8632)
  private let fake: FakePlatform
  private let graph: AppGraph
  private var panel: PanelModel { graph.screen.map.panel }
  private var line: SunLineModel { graph.screen.map.scene.sunLine }

  init() { (fake, graph) = Self.start(at(2025, 12, 21, 11), horizon: 0) }

  /// `horizon`: its angle in every direction.
  private static func start(
    _ now: Instant, horizon: Float, upper: Float? = nil, zoom: Double = 12
  ) -> (FakePlatform, AppGraph) {
    let fake = FakePlatform(now: now, zone: zone)
    state(fake, horizon, upper: upper)
    let graph = launch(fake, zoom: zoom)
    // Until the camera rests.
    fake.settle()
    fake.advance(300)
    return (fake, graph)
  }

  /// The computations wait for their tiles on threads of their own.
  private static func startLoading(horizon: Float? = nil) async -> (FakePlatform, AppGraph) {
    let fake = FakePlatform(now: at(2025, 12, 21, 11), zone: zone, threads: ThreadTasks(cores: 3))
    if let horizon { state(fake, horizon) }
    let graph = launch(fake, zoom: 12)
    await fake.settled()
    fake.clock.set(fake.clock.now + 300)
    await fake.settled()
    return (fake, graph)
  }

  private static let zone = FixedZone(id: "Europe/Zurich", offset: 3600)

  private static func launch(_ fake: FakePlatform, zoom: Double) -> AppGraph {
    let graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    graph.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    graph.camera.set(Camera(centre: place, zoom: zoom), animated: false)
    return graph
  }

  private static func end(_ fake: FakePlatform, _ graph: AppGraph) async {
    await withCheckedContinuation { done in graph.shutDown { done.resume() } }
    fake.cleanUp()
  }

  private static func state(_ fake: FakePlatform, _ angle: Float, upper: Float? = nil) {
    let all = { (angle: Float) in [Float](repeating: angle, count: Horizon.azimuths) }
    let stated = StatedHorizon(lower: all(angle), upper: upper.map(all))
    fake.hook.stateHorizon { _ in stated }
  }

  // MARK: The strip and the progress

  @Test func theStripHasOneStatePerStepAndItsPieces() throws {
    defer { fake.cleanUp() }
    let strip = panel.strip
    #expect(strip.pieces.map(\.state) == [.night, .sun, .night])
    #expect(strip.pieces.first?.start == at(2025, 12, 20, 23) && strip.pieces.last?.end == at(2025, 12, 21, 23))
    for (a, b) in zip(strip.pieces, strip.pieces.dropFirst()) { #expect(a.end == b.start) }
    let steps = try #require(strip.strip.states["steps"]).split(separator: ",")
    #expect(steps.count == 288 && steps.first == "\(at(2025, 12, 20, 23).ms) night")
    #expect(steps[144] == "\(at(2025, 12, 21, 11).ms) sun")
    #expect(strip.progress.text == "100 %")
  }

  /// VIEW-8: while the finger moves the map no elevation tile of the overlay is asked for.
  @Test func theOverlayAsksForNothingWhileTheMapMoves() async {
    let (fake, graph) = await Self.startLoading(horizon: 0)
    graph.selection.choose(.sunShade)
    await fake.settled()
    let elevation = { fake.http.calls.count { $0.request.url.contains("mapterhorn") } }
    let before = elevation()
    #expect(before >= 5)
    graph.camera.set(
      Camera(centre: LatLon(lat: Self.place.lat, lon: Self.place.lon + 0.0001), zoom: 12), animated: false)
    for call in fake.http.open where call.request.url.contains("mapterhorn") { call.answer(500) }
    await fake.settled()
    #expect(!graph.camera.isAtRest && elevation() == before)
    fake.clock.set(fake.clock.now + 300)
    await fake.settled()
    #expect(graph.camera.isAtRest && elevation() > before)
    await Self.end(fake, graph)
  }

  @Test func theProgressCountsTheStepsThatAreKnownRoundedDown() async {
    let (fake, graph) = await Self.startLoading()
    let strip = graph.screen.map.panel.strip
    #expect(strip.pieces.map(\.state) == [.night, .notComputed, .night])
    let steps = (strip.strip.states["steps"] ?? "").split(separator: ",")
    let night = steps.count { $0.hasSuffix(" night") }
    #expect(night + steps.count { $0.hasSuffix(" not computed") } == 288)
    #expect(strip.progress.text == "\(night * 100 / 288) %")
    #expect(graph.screen.map.panel.badge.badge.text == "…" && graph.screen.map.panel.headline.parts.last == "…")
    await Self.end(fake, graph)
  }

  @Test func theStripKeepsItsStatesUntilTheCameraRests() {
    defer { fake.cleanUp() }
    let before = panel.strip.pieces
    Self.state(fake, 80)
    graph.camera.set(Camera(centre: LatLon(lat: 46.7, lon: 7.9), zoom: 12), animated: false)
    #expect(panel.strip.pieces == before && panel.badge.badge.text == "…" && panel.headline.parts == ["Sunshine", "…"])
    #expect(line.style == .dotted && line.fill == .fog)
    fake.advance(300)
    #expect(panel.strip.pieces.map(\.state) == [.night, .shade, .night])
    #expect(panel.badge.badge.text == "Shade" && panel.headline.headline.text == "Sunshine none this day")
  }

  @Test func withTheOverlayItsCellsCountFromZoom11On() async {
    let (fake, graph) = await Self.startLoading(horizon: 0)
    #expect(graph.screen.map.panel.strip.pieces.map(\.state) == [.night, .sun, .night])
    graph.selection.choose(.sunShade)
    await fake.settled()
    // The night is the crosshair's own; the overlay waits for its tiles.
    #expect(graph.screen.map.panel.strip.pieces.map(\.state) == [.night, .notComputed, .night])
    await Self.end(fake, graph)
  }

  @Test func withTheOverlayBelowZoom11TheCrosshairsOwnStatesCount() {
    let (fake, graph) = Self.start(at(2025, 12, 21, 11), horizon: 0, zoom: 10.9)
    defer { fake.cleanUp() }
    graph.selection.choose(.sunShade)
    #expect(graph.screen.map.panel.strip.pieces.map(\.state) == [.night, .sun, .night])
    #expect(graph.screen.map.panel.strip.progress.text == "100 %")
  }

  // MARK: The badge

  @Test func theBadgeFollowsTheSelectedTime() {
    defer { fake.cleanUp() }
    let badge = panel.badge
    #expect(badge.badge.text == "Sun" && badge.badge.states["state"] == "sun" && badge.ground == Palette.sun)
    graph.selection.pick(time: WallTime(hour: 2, minute: 0))
    #expect(badge.badge.text == "Night" && badge.badge.states["state"] == "night" && badge.tone == .onDark)
    let (fake, open) = Self.start(at(2025, 12, 21, 11), horizon: -1, upper: 80)
    defer { fake.cleanUp() }
    #expect(open.screen.map.panel.badge.badge.text == "Unknown")
    #expect(open.screen.map.panel.badge.ground == nil)
    #expect(BadgeModel.texts == ["Sun", "Shade", "Night", "Unknown", "…"])
  }

  // MARK: The headline

  /// The end of a day is `00:00` also where the clocks skip that time (INFO-8, CLOCK-3).
  @Test func aDayWhoseMidnightIsSkippedEndsAtMidnight() {
    let zone = TableZone(
      id: "Africa/Cairo", initialOffset: 2 * 3600,
      rows: [TableZone.Transition(at: at(2025, 4, 24, 22), offset: 3 * 3600)])
    let day = day(of: CivilDate(year: 2025, month: 4, day: 24), in: zone)
    #expect(day.end == at(2025, 4, 24, 22))
    let periods = Loadable.known(SunPeriods(periods: [(at(2025, 4, 24, 10), day.end)]))
    #expect(periodParts(periods, in: zone, selected: at(2025, 4, 24, 10), day: day) == ["12:00–00:00"])
    let next = SunshineCore.day(of: CivilDate(year: 2025, month: 4, day: 25), in: zone)
    let later = Loadable.known(SunPeriods(periods: [(next.start, next.end)]))
    #expect(periodParts(later, in: zone, selected: at(2025, 4, 25, 10), day: next) == ["01:00–00:00"])
  }

  @Test func theHeadlineGivesThePeriodsWithTheirOffsets() {
    // The clocks go forward at 02:00 of this day.
    let zone = TableZone(
      id: "America/New_York", initialOffset: -5 * 3600,
      rows: [TableZone.Transition(at: at(2025, 3, 9, 7), offset: -4 * 3600)])
    let periods = Loadable.known(
      SunPeriods(periods: [
        (at(2025, 3, 9, 5, 56), at(2025, 3, 9, 17, 23)), (at(2025, 3, 9, 18), at(2025, 3, 10, 4)),
      ]))
    #expect(
      periodParts(periods, in: zone, selected: at(2025, 3, 9, 16)) == ["00:56 UTC-5–13:23,", "14:00–00:00"])
    #expect(
      periodParts(periods, in: zone, selected: at(2025, 3, 9, 6))
        == ["00:56–13:23 UTC-4,", "14:00 UTC-4–00:00 UTC-4"])
    #expect(periodParts(.known(SunPeriods()), in: zone, selected: at(2025, 3, 9)) == ["none this day"])
    #expect(periodParts(.unknown, in: zone, selected: at(2025, 3, 9)) == ["unknown"])
    #expect(periodParts(.loading, in: zone, selected: at(2025, 3, 9)) == ["…"])
  }

  @Test func aChangeOfDateGivesTheOtherDaysPeriodsAtOnce() {
    defer { fake.cleanUp() }
    let winter = panel.headline.headline.text
    graph.selection.pick(time: WallTime(hour: 8, minute: 30))
    #expect(panel.headline.headline.text == winter)
    var texts: [String] = []
    graph.selection.onChange { [panel] in texts.append(panel.headline.headline.text) }
    graph.selection.pick(date: CivilDate(year: 2025, month: 6, day: 21))
    #expect(texts.count == 1 && texts[0] != winter && !texts[0].contains("…"))
    #expect(panel.headline.parts.count == 2)
  }

  // MARK: The sun line

  @Test func theLinePointsToTheSunAndItsSymbolSaysTheState() throws {
    defer { fake.cleanUp() }
    fake.hook.stateSun(StatedSun(azimuth: 90, geometricElevation: 20))
    graph.selection.pick(time: WallTime(hour: 12, minute: 5))
    fake.settle()
    let end = try #require(line.end)
    #expect(abs(end.x - line.start.x - 393 * 2 / 9) < 1e-9 && abs(end.y - line.start.y) < 1e-9)
    #expect(line.line.states["azimuth"] == "90.0" && line.line.states["style"] == "solid")
    #expect(line.symbol.states["fill"] == "sun" && line.line.isShown && line.symbol.isShown)
    #expect(line.symbolFrame == LayoutRect(x: end.x - 10, y: end.y - 10, width: 20, height: 20))
    fake.hook.stateSun(StatedSun(azimuth: 180, geometricElevation: -0.3))
    graph.selection.pick(time: WallTime(hour: 12, minute: 10))
    #expect(line.style == .dashed && line.fill == .night && line.end!.y > line.start.y)
  }

  @Test func theLineFollowsAControlThatComesNearer() throws {
    defer { fake.cleanUp() }
    fake.hook.stateSun(StatedSun(azimuth: 180, geometricElevation: 20))
    graph.selection.pick(time: WallTime(hour: 12, minute: 5))
    let chrome = graph.screen.map.chrome
    chrome.measured(.panel, LayoutSize(width: 393, height: 200))
    fake.settle()
    let whole = try #require(line.end).y
    chrome.measured(.panel, LayoutSize(width: 393, height: 380))
    fake.settle()
    let panel = try #require(chrome.layout.frames[.panel])
    #expect(line.symbolFrame.y + line.symbolFrame.height + SunLineModel.clear <= panel.y + 1e-9)
    #expect(try #require(line.end).y < whole)
  }

  @Test func theLengthEndsBeforeTheFirstControlInItsWay() {
    let controls = [
      LayoutRect(x: 60, y: -50, width: 10, height: 100), LayoutRect(x: 40, y: 20, width: 10, height: 10),
      LayoutRect(x: -80, y: -5, width: 10, height: 10),
    ]
    let length = { (x: Double, y: Double) in
      SunLineModel.length(100, from: (0, 0), towards: (x, y), before: controls)
    }
    // 14 pt before the wall; the box beside the way leaves the symbol its room.
    #expect(abs(length(1, 0) - 46) < 1e-9)
    #expect(abs(length(-1, 0) - 56) < 1e-9)
    #expect(length(0, 1) == 100 && length(0, -1) == 100)
    #expect(length(0.6, 0.8) < 46)
  }

  @Test func theLookOfEveryState() {
    let looks = [StepState.sun, .shade, .night, .unknown, .notComputed].map(SunLineModel.look)
    #expect(looks.map(\.0) == [.solid, .dashed, .dashed, .dotted, .dotted])
    #expect(looks.map(\.1) == [.sun, .empty, .night, .hatched, .fog])
  }
}
