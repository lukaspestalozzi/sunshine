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

private let zurich = TableZone(
  id: "Europe/Zurich", initialOffset: 3600,
  rows: [
    TableZone.Transition(at: at(2025, 3, 30, 1), offset: 7200),
    TableZone.Transition(at: at(2025, 10, 26, 1), offset: 3600),
    TableZone.Transition(at: at(2026, 3, 29, 1), offset: 7200),
  ])
private let interlaken = Camera(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12)

/// The panel over a whole app (INFO-3 to INFO-5, INFO-9, INFO-11).
@MainActor
struct PanelTests {
  private let fake: FakePlatform
  private let graph: AppGraph
  private var panel: PanelModel { graph.screen.map.panel }
  private var chips: ChipsModel { panel.chips }
  private var details: DetailsModel { panel.details }
  private var tape: TapeModel { panel.tape }

  init() { (fake, graph) = Self.start(at(2025, 12, 21, 11)) }

  private static func start(
    _ now: Instant, _ zone: any ZoneRules = zurich, expanded: Bool = false
  ) -> (FakePlatform, AppGraph) {
    let fake = FakePlatform(now: now, zone: zone).withStatedHorizon()
    fake.platform.storage.local.set("details-expanded", .bool(expanded))
    let graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    graph.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    graph.camera.set(interlaken, animated: false)
    graph.tape.viewChanged(widthPt: 360)
    fake.settle()
    return (fake, graph)
  }

  private func tap(_ id: TestID) throws {
    try #require(graph.screen.shown(id)).activate()
    fake.settle()
  }

  // MARK: The chips

  @Test func theChipsShowTheSelectedDateAndTime() {
    defer { fake.cleanUp() }
    #expect(chips.date.text == "Sunday 21 Dec" && chips.time.text == "12:00" && chips.now.text == "Now")
    graph.selection.pick(date: CivilDate(year: 2024, month: 6, day: 5))
    #expect(chips.date.text == "Wednesday 5 Jun 2024")
  }

  /// C-R14 of the Android app's review: the chip kept the old year's choice until something else drew it.
  @Test func theDateChipFollowsTheYearAcrossNewYear() {
    let (fake, graph) = Self.start(at(2025, 12, 31, 22, 59))
    defer { fake.cleanUp() }
    let chips = graph.screen.map.panel.chips
    #expect(chips.date.text == "Wednesday 31 Dec")
    graph.selection.pick(date: CivilDate(year: 2026, month: 6, day: 21))
    #expect(chips.date.text == "Sunday 21 Jun 2026")
    fake.advance(59_999)
    #expect(chips.date.text == "Sunday 21 Jun 2026")
    fake.advance(1)
    #expect(chips.date.text == "Sunday 21 Jun")
    // And after a New Year in the background.
    _ = graph.enteredBackground()
    fake.advance(365 * 86_400_000)
    #expect(chips.date.text == "Sunday 21 Jun")
    graph.enteredForeground()
    #expect(chips.date.text == "Sunday 21 Jun 2026")
  }

  @Test func theTimeChipCarriesTheOffsetOnADayWhoseOffsetChanges() {
    let (fake, graph) = Self.start(at(2025, 3, 30, 10))
    defer { fake.cleanUp() }
    let time = graph.screen.map.panel.chips.time
    #expect(time.text == "12:00 UTC+2")
    graph.selection.pick(time: WallTime(hour: 1, minute: 30))
    #expect(time.text == "01:30 UTC+1")
    graph.selection.pick(date: CivilDate(year: 2025, month: 3, day: 31))
    #expect(time.text == "01:30")
  }

  @Test func aChangeAtTheStartOfTheDayIsNoneOfTheDay() {
    // The clocks go from 24:00 to 01:00: the day starts with the new offset and keeps it.
    let zone = TableZone(
      id: "Asia/Beirut", initialOffset: 7200, rows: [TableZone.Transition(at: at(2025, 3, 29, 22), offset: 10_800)])
    let day = day(of: CivilDate(year: 2025, month: 3, day: 30), in: zone)
    #expect(day.start == at(2025, 3, 29, 22) && zone.transitions(from: day.start, to: day.end).count == 1)
    #expect(!hasOffsetChange(day, in: zone))
    #expect(!hasOffsetChange(SunshineCore.day(of: CivilDate(year: 2025, month: 3, day: 29), in: zone), in: zone))
    #expect(hasOffsetChange(SunshineCore.day(of: CivilDate(year: 2025, month: 3, day: 30), in: zurich), in: zurich))
  }

  @Test func takesTheNewZoneAtTheReturnToTheFront() {
    defer { fake.cleanUp() }
    fake.clock.setDeviceZone(FixedZone(id: "America/New_York", offset: -5 * 3600))
    fake.settle()
    #expect(chips.time.text == "12:00")
    _ = graph.enteredBackground()
    graph.enteredForeground()
    #expect(chips.time.text == "06:00" && tape.tape.value == "06:00")
  }

  // MARK: The dialogs

  @Test func theDateDialogSetsTheDateOnlyWithOK() throws {
    defer { fake.cleanUp() }
    let picker = graph.screen.datePicker
    try tap(.dateButton)
    #expect(graph.screen.dialog == .date && picker.date == CivilDate(year: 2025, month: 12, day: 21))
    picker.pick(CivilDate(year: 2026, month: 6, day: 21))
    try tap(.dateDialogCancel)
    #expect(graph.screen.dialog == nil && chips.date.text == "Sunday 21 Dec")
    try tap(.dateButton)
    #expect(picker.date == CivilDate(year: 2025, month: 12, day: 21))
    picker.pick(CivilDate(year: 2026, month: 6, day: 21))
    graph.screen.dismissDialog()
    #expect(chips.date.text == "Sunday 21 Dec")
    try tap(.dateButton)
    picker.pick(CivilDate(year: 2026, month: 6, day: 21))
    try tap(.dateDialogOk)
    #expect(graph.screen.dialog == nil && chips.date.text == "Sunday 21 Jun 2026" && chips.time.text == "12:00")
    picker.pick(CivilDate(year: 1999, month: 12, day: 31))
    #expect(picker.date == picker.first)
    picker.pick(CivilDate(year: 2101, month: 1, day: 1))
    #expect(picker.date == picker.last)
  }

  @Test func theClockDialogSetsTheTimeOnlyWithOK() throws {
    let (fake, graph) = Self.start(at(2025, 10, 26, 1, 30))
    defer { fake.cleanUp() }
    let picker = graph.screen.clockPicker
    let time = graph.screen.map.panel.chips.time
    #expect(time.text == "02:30 UTC+1")
    time.activate()
    #expect(picker.time == WallTime(hour: 2, minute: 30))
    picker.ok.activate()
    #expect(time.text == "02:30 UTC+1")
    time.activate()
    picker.pick(WallTime(hour: 2, minute: 40))
    picker.cancel.activate()
    #expect(time.text == "02:30 UTC+1")
    time.activate()
    #expect(picker.time == WallTime(hour: 2, minute: 30))
    picker.pick(WallTime(hour: 2, minute: 40))
    picker.ok.activate()
    #expect(time.text == "02:40 UTC+2" && graph.screen.dialog == nil)
  }

  // MARK: The tape

  @Test func theTapeSaysItsStateAndMovesByItsActions() {
    defer { fake.cleanUp() }
    let element = tape.tape
    #expect(element.role == .adjustable && element.accessibleName == "Timeline" && element.value == "12:00")
    #expect(element.actions == ["Earlier", "Later"])
    #expect(element.states["hour-labels"] == (0...23).map(String.init).joined(separator: " "))
    #expect(element.states["needle-time"] == "\(at(2025, 12, 21, 11).ms)")
    element.onAction?("Later")
    #expect(element.value == "12:05" && chips.time.text == "12:05")
    #expect(element.states["needle-time"] == "\(at(2025, 12, 21, 11, 5).ms)")
    element.onAction?("Earlier")
    element.onAction?("Earlier")
    #expect(element.value == "11:55")
  }

  @Test func theTicksCarryTheHoursOfTheDay() {
    defer { fake.cleanUp() }
    #expect(tape.ticks.count == 24 && tape.ticks[12] == TapeTick(x: 0, label: "12"))
    #expect(tape.ticks[0].x == -720 && tape.dayStart == -720 && tape.dayEnd == 720)
    graph.selection.pick(time: WallTime(hour: 13, minute: 0))
    #expect(tape.ticks[12].x == -60)
    graph.selection.pick(date: CivilDate(year: 2025, month: 3, day: 30))
    #expect(tape.ticks.map(\.label).prefix(4) == ["0", "1", "3", "4"] && tape.ticks.count == 23)
    #expect(tape.ticks[2].x - tape.ticks[1].x == 60)
    graph.selection.pick(date: CivilDate(year: 2025, month: 10, day: 26))
    #expect(tape.ticks.map(\.label).prefix(5) == ["0", "1", "2", "2", "3"] && tape.ticks.count == 25)
  }

  @Test func aLabelThatTheEdgeWouldCutIsLeftOut() {
    defer { fake.cleanUp() }
    #expect(tape.showsLabel(of: TapeTick(x: 172, label: "15"), width: 16))
    #expect(!tape.showsLabel(of: TapeTick(x: 173, label: "15"), width: 16))
    #expect(!tape.showsLabel(of: TapeTick(x: -173, label: "9"), width: 16))
  }

  @Test func theTapeIsHighEnoughToTouch() {
    #expect(TapeMetrics.height(label: 1) == 48 && TapeMetrics.height(label: 60) == 100)
  }

  @Test func aDragShowsInTheChipAndTheDetails() {
    let (fake, graph) = Self.start(at(2025, 12, 21, 11), expanded: true)
    defer { fake.cleanUp() }
    let panel = graph.screen.map.panel
    let azimuth = panel.details.azimuth.detail.text
    for (phase, x, ms) in [(TouchPhase.began, 180.0, 0.0), (.moved, 120, 100)] {
      panel.tape.touches([panel.tape.sample(id: 1, phase: phase, x: x, y: 20, realMs: ms)])
    }
    #expect(panel.tape.isDragging && panel.chips.time.text == "13:00" && panel.tape.tape.value == "13:00")
    #expect(panel.details.azimuth.detail.text != azimuth && panel.details.azimuth.detail.text.hasSuffix("S"))
  }

  // MARK: The details

  @Test func theDetailsAreThoseOfTheCrosshairAndTheSelectedTime() {
    let (fake, graph) = Self.start(at(2025, 3, 30, 10), expanded: true)
    defer { fake.cleanUp() }
    let details = graph.screen.map.panel.details
    #expect(details.sunrise.visibleText.hasPrefix("Sunrise 07:1") && !details.sunrise.visibleText.contains("UTC"))
    #expect(details.timeZone.visibleText == "Time zone Europe/Zurich" && !details.wholeDay.isShown)
    graph.selection.pick(time: WallTime(hour: 1, minute: 0))
    #expect(details.sunrise.visibleText.hasSuffix(" UTC+2") && details.civilDusk.visibleText.hasSuffix(" UTC+2"))
    // Longyearbyen in the midnight sun, and back.
    graph.selection.pick(date: CivilDate(year: 2025, month: 6, day: 21))
    graph.camera.set(Camera(centre: LatLon(lat: 78.2232, lon: 15.6267), zoom: 12), animated: false)
    #expect(details.wholeDay.isShown && details.wholeDay.text == "Sun above the horizon all day")
    #expect(details.sunset.visibleText == "Sunset none this day" && details.dayLength.detail.text == "24 h 0 min")
    graph.selection.pick(date: CivilDate(year: 2025, month: 12, day: 21))
    #expect(details.wholeDay.text == "Sun below the horizon all day" && details.dayLength.detail.text == "0 h 0 min")
    graph.camera.set(interlaken, animated: false)
    #expect(!details.wholeDay.isShown && details.sunrise.visibleText.hasPrefix("Sunrise 08:"))
  }

  @Test func theDetailsShowTheStatedSun() {
    let (fake, graph) = Self.start(at(2025, 12, 21, 11), expanded: true)
    defer { fake.cleanUp() }
    let details = graph.screen.map.panel.details
    fake.hook.stateSun(StatedSun(azimuth: 126.6, geometricElevation: 23.33))
    graph.selection.move(steps: 1)
    #expect(details.azimuth.visibleText == "Azimuth 127° SE" && details.elevation.visibleText == "Elevation 23.4°")
    #expect(details.sunrise.visibleText.hasPrefix("Sunrise 08:"))
  }

  @Test func theToggleRemembersItsStateAndMovesThePanel() {
    defer { fake.cleanUp() }
    #expect(!details.details.isShown && details.share == 0 && details.toggle.symbol == "expand_more")
    let start = fake.clock.now
    details.toggle.activate()
    // The state is there at once; what is drawn follows it within 300 ms, without the clock's time.
    #expect(details.details.isShown && details.share == 0 && details.toggle.symbol == "expand_less")
    #expect(details.sunrise.detail.text.hasPrefix("08:") && graph.settings.values.detailsExpanded)
    fake.clock.drawFrame()
    #expect(details.share > 0 && details.share < 1)
    fake.settle()
    #expect(details.share == 1 && fake.clock.now == start)
    #expect(details.toggle.accessibleName == "Show details" && details.toggle.value == "Expanded")
    details.toggle.activate()
    #expect(!details.details.isShown && !graph.settings.values.detailsExpanded && details.toggle.value == "Collapsed")
    fake.settle()
    #expect(details.share == 0)
    fake.system.change(reduceMotion: true)
    details.toggle.activate()
    #expect(details.share == 1)
  }

  @Test func theValuesOfTheDetails() {
    #expect(azimuthText(359.6) == "0° N" && azimuthText(359.4) == "359° N" && azimuthText(0) == "0° N")
    #expect(azimuthText(22.4) == "22° N" && azimuthText(22.5) == "23° NE" && azimuthText(337.4) == "337° NW")
    #expect(azimuthText(113) == "113° SE" && azimuthText(202.6) == "203° SW" && azimuthText(292.4) == "292° W")
    #expect(elevationText(-12.34) == "-12.3°" && elevationText(-0.04) == "0.0°" && elevationText(-0.06) == "-0.1°")
    #expect(elevationText(23.37) == "23.4°" && elevationText(9.96) == "10.0°")
    #expect(dayLengthText(8 * 3600 + 33 * 60 + 29) == "8 h 33 min" && dayLengthText(3599) == "1 h 0 min")
    #expect(
      altitudeText(.known(499.6)) == "500 m" && altitudeText(.loading) == "…" && altitudeText(.unknown) == "unknown")
  }
}
