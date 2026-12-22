import SunshineCore
import SunshineData
import SunshinePlatform
import SunshineState
import Testing

private let utc = FixedZone()

/// An instant by its date and time in UTC.
private func at(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 0, _ minute: Int = 0) -> Instant {
  resolve(CivilDate(year: year, month: month, day: day), WallTime(hour: hour, minute: minute), in: utc, keeping: nil)
}

private let zurich = TableZone(
  id: "Europe/Zurich", initialOffset: 3600,
  rows: [
    TableZone.Transition(at: at(2025, 3, 30, 1), offset: 7200),
    TableZone.Transition(at: at(2025, 10, 26, 1), offset: 3600),
  ])
/// Samoa went over the date line: it had no 30 December 2011.
private let apia = TableZone(
  id: "Pacific/Apia", initialOffset: -10 * 3600,
  rows: [TableZone.Transition(at: at(2011, 12, 30, 10), offset: 14 * 3600)])

/// The selected time, the day and the step size (INFO-4, INFO-5, CLOCK-1, CLOCK-2, STATE-3).
@MainActor
struct SelectionTests {
  private let fake: FakePlatform
  private let settings: Settings
  private let selection: Selection

  init() {
    fake = FakePlatform()
    settings = Settings(platform: fake.platform)
    selection = Selection(platform: fake.platform, settings: settings)
  }

  private func make(_ now: Instant, _ zone: any ZoneRules) -> (FakePlatform, Selection) {
    let fake = FakePlatform(now: now, zone: zone)
    let selection = Selection(platform: fake.platform, settings: Settings(platform: fake.platform))
    selection.now()
    return (fake, selection)
  }

  @Test func startsAtTheMinuteAndDoesNotFollowTheClock() {
    let (fake, selection) = make(at(2025, 12, 21, 12, 3) + 40_000, utc)
    #expect(selection.selected == at(2025, 12, 21, 12, 3))
    #expect(selection.day.date == CivilDate(year: 2025, month: 12, day: 21))
    fake.advance(90_000)
    #expect(selection.selected == at(2025, 12, 21, 12, 3))
    selection.now()
    #expect(selection.selected == at(2025, 12, 21, 12, 5))
  }

  @Test func setsADateAtTheSameTimeAndATimeOnTheSameDate() {
    selection.pick(date: CivilDate(year: 2026, month: 6, day: 21))
    #expect(selection.selected == at(2026, 6, 21, 12))
    selection.pick(time: WallTime(hour: 15, minute: 47))
    #expect(selection.selected == at(2026, 6, 21, 15, 47))
    #expect(selection.day.date == CivilDate(year: 2026, month: 6, day: 21))
  }

  @Test func keepsTheSecondOccurrenceWhenOKChangesNothing() {
    // 02:30 for the second time.
    let (_, selection) = make(at(2025, 10, 26, 1, 30), zurich)
    selection.pick(time: WallTime(hour: 2, minute: 30))
    #expect(selection.selected == at(2025, 10, 26, 1, 30))
    selection.pick(date: selection.day.date)
    #expect(selection.selected == at(2025, 10, 26, 1, 30))
    selection.pick(time: WallTime(hour: 2, minute: 40))
    #expect(selection.selected == at(2025, 10, 26, 0, 40))
  }

  @Test func movesASkippedTimeForwardByTheGap() {
    let (_, selection) = make(at(2025, 3, 29, 1, 30), zurich)
    selection.pick(date: CivilDate(year: 2025, month: 3, day: 30))
    #expect(selection.selected == at(2025, 3, 30, 1, 30))
  }

  @Test func passesOverADayThatDoesNotExist() {
    let (_, selection) = make(at(2011, 12, 29, 22), apia)
    #expect(selection.day.date == CivilDate(year: 2011, month: 12, day: 29))
    selection.pick(date: CivilDate(year: 2011, month: 12, day: 30))
    #expect(selection.day.date == CivilDate(year: 2011, month: 12, day: 31))
    #expect(wallTime(of: selection.selected, in: apia).0 == WallTime(hour: 12, minute: 0))
    #expect(selection.day.start < selection.day.end)
  }

  @Test func isOnAStepWhileSunAndShadeIsSelected() {
    settings.set(.shadeResolution, .fast)
    #expect(selection.stepMinutes == 5)
    selection.pick(time: WallTime(hour: 12, minute: 5))
    selection.choose(.sunShade)
    #expect(selection.stepMinutes == 10 && selection.selected == at(2025, 12, 21, 12, 10))
    selection.pick(time: WallTime(hour: 23, minute: 58))
    #expect(selection.selected == at(2025, 12, 21, 23, 50) && selection.lastStep == selection.selected)
    selection.choose(.off)
    #expect(selection.stepMinutes == 5 && selection.selected == at(2025, 12, 21, 23, 50))
    fake.advance(7 * 60_000)
    selection.choose(.sunShade)
    selection.now()
    #expect(selection.selected == at(2025, 12, 21, 12, 10))
  }

  @Test func followsTheResolution() {
    selection.choose(.sunShade)
    selection.pick(time: WallTime(hour: 12, minute: 5))
    var told = 0
    selection.onChange { told += 1 }
    settings.set(.overlayOpacityPercent, 80)
    #expect(told == 0)
    settings.set(.shadeResolution, .fast)
    #expect(told == 1 && selection.stepMinutes == 10 && selection.selected == at(2025, 12, 21, 12, 10))
  }

  @Test func movesByStepsWithinTheDay() {
    selection.move(steps: 1)
    #expect(selection.selected == at(2025, 12, 21, 12, 5))
    selection.move(steps: -2)
    #expect(selection.selected == at(2025, 12, 21, 11, 55))
    // Between two steps: to the next one in the direction.
    selection.pick(time: WallTime(hour: 12, minute: 3))
    selection.move(steps: 1)
    #expect(selection.selected == at(2025, 12, 21, 12, 5))
    selection.pick(time: WallTime(hour: 12, minute: 3))
    selection.move(steps: -1)
    #expect(selection.selected == at(2025, 12, 21, 12, 0))
    selection.move(steps: -1000)
    #expect(selection.selected == at(2025, 12, 21))
    selection.move(steps: -1)
    #expect(selection.selected == at(2025, 12, 21))
    // After the last step there is no later one.
    selection.pick(time: WallTime(hour: 23, minute: 58))
    selection.move(steps: 1)
    #expect(selection.selected == at(2025, 12, 21, 23, 58))
    selection.move(steps: -1)
    #expect(selection.selected == at(2025, 12, 21, 23, 55))
  }

  @Test func takesANewZoneAtTheReturnToTheFront() {
    let (fake, selection) = make(at(2025, 12, 21, 23, 30), utc)
    fake.clock.setDeviceZone(zurich)
    fake.platform.clock.refreshZone()
    #expect(selection.zone.id == "UTC")
    var told = 0
    selection.onChange { told += 1 }
    selection.enteredForeground()
    #expect(told == 1 && selection.zone.id == "Europe/Zurich")
    #expect(selection.selected == at(2025, 12, 21, 23, 30))
    #expect(selection.day.date == CivilDate(year: 2025, month: 12, day: 22))
  }

  @Test func restoresWhatTheUserHadSelected() {
    selection.restore(selected: at(2025, 6, 21, 8, 30), overlay: .sunShade)
    #expect(selection.selected == at(2025, 6, 21, 8, 30) && selection.overlay == .sunShade)
    #expect(selection.day.date == CivilDate(year: 2025, month: 6, day: 21) && selection.stepMinutes == 5)
  }

  @Test func knowsTheYearAcrossNewYear() {
    let (fake, selection) = make(at(2025, 12, 31, 22, 59), zurich)
    var years: [Int] = []
    selection.onChange { years.append(selection.currentYear) }
    fake.advance(59_999)
    #expect(selection.currentYear == 2025 && years == [])
    fake.advance(1)
    #expect(selection.currentYear == 2026 && years == [2026])
    // In the background nothing waits; the return reads the year again.
    selection.enteredBackground()
    #expect(fake.clock.waiting == [])
    fake.advance(366 * 86_400_000)
    #expect(selection.currentYear == 2026)
    selection.enteredForeground()
    selection.now()
    #expect(selection.currentYear == 2027 && fake.clock.waiting == ["new year"])
    selection.shutDown()
    #expect(fake.clock.waiting == [])
  }
}
