import SunshineCore
import SunshineData
import SunshinePlatform
import SunshineState
import Testing

/// What a finger does on the time tape (INFO-5). 60 pt are an hour, 5 pt a step of 5 min.
@MainActor
struct TapeGesturesTests {
  private let fake = FakePlatform()
  private let settings: Settings
  private let selection: Selection
  private let tape: TapeGestures
  private let noon = Instant(ms: 1_766_318_400_000)

  init() {
    settings = Settings(platform: fake.platform)
    selection = Selection(platform: fake.platform, settings: settings)
    tape = TapeGestures(platform: fake.platform, selection: selection)
    tape.viewChanged(widthPt: 360)
  }

  private func minutes(_ n: Double) -> Instant { noon + Int64(n * 60_000) }

  private func event(_ phase: TouchPhase, _ ms: Double, _ x: Double, _ y: Double = 20, id: Int = 1) {
    tape.touches([TouchSample(id: id, phase: phase, x: x, y: y, at: fake.clock.now, realMs: ms)])
  }

  /// A drag of 100 ms that rests before the finger leaves, unless it flings.
  private func drag(_ way: Double, rest: Double = 200, by phase: TouchPhase = .ended) {
    event(.began, 0, 180)
    for i in 1...10 { event(.moved, Double(i) * 10, 180 + way * Double(i) / 10) }
    event(phase, 100 + rest, 180 + way)
  }

  @Test func followsTheFingerFromItsFirstPtAndSelectsTheNearestStep() {
    event(.began, 0, 180)
    event(.moved, 10, 187)
    #expect(tape.needle == noon && !tape.isDragging)
    event(.moved, 20, 168)
    #expect(tape.isDragging && tape.needle == minutes(12) && selection.selected == minutes(10))
    event(.moved, 30, 167)
    #expect(tape.needle == minutes(13) && selection.selected == minutes(15))
    event(.moved, 500, 167)
    event(.ended, 510, 167)
    #expect(tape.needle == minutes(15) && selection.selected == minutes(15) && !tape.isDragging && !tape.isGliding)
  }

  @Test func movesToLaterTimesLeftAndToEarlierOnesRight() {
    drag(-100)
    #expect(selection.selected == minutes(100))
    drag(200)
    #expect(selection.selected == minutes(-100))
  }

  @Test func stopsAtTheEndsOfTheDayAndTurnsBackAtOnce() {
    selection.pick(time: WallTime(hour: 23, minute: 50))
    event(.began, 0, 180)
    event(.moved, 10, 0)
    #expect(tape.needle == minutes(715) && selection.selected == minutes(715))
    event(.moved, 20, 10)
    #expect(tape.needle == minutes(705))
    event(.cancelled, 30, 10)
    drag(-300, rest: 0)
    fake.advance(1000)
    #expect(selection.selected == minutes(715) && selection.day.date.day == 21)
    selection.pick(time: WallTime(hour: 0, minute: 5))
    drag(300, rest: 0)
    fake.advance(1000)
    #expect(selection.selected == minutes(-720) && tape.needle == minutes(-720))
  }

  @Test func aFlingSlowsDownAndStopsOnAStep() {
    drag(-100, rest: 0)
    let released = tape.needle
    #expect(tape.isGliding)
    var last = released
    var ways: [Int64] = []
    for _ in 1...10 {
      fake.advance(50)
      ways.append(tape.needle - last)
      last = tape.needle
      #expect(selection.selected == nearestStep(to: tape.needle, of: selection.day, stepMinutes: 5))
    }
    #expect(ways == ways.sorted(by: >) && ways.last! > 0)
    // 1000 pt/s for 0.5 s, slowing down to the third power: a third of the way of the speed.
    #expect(!tape.isGliding && abs(last - released - Int64(500.0 / 3 * 60_000)) <= 150_000)
    #expect(last == selection.selected)
  }

  @Test func aFingerHoldsAGlidingTapeAndIsNoTap() {
    drag(-100, rest: 0)
    fake.advance(100)
    event(.began, 1000, 20)
    let held = tape.needle
    fake.advance(1000)
    #expect(tape.needle == held && !tape.isGliding)
    event(.ended, 1050, 20)
    #expect(tape.needle == nearestStep(to: held, of: selection.day, stepMinutes: 5))
  }

  @Test func aFlingIsThereAtOnceWithReducedMotion() {
    fake.system.change(reduceMotion: true)
    drag(-100, rest: 0)
    #expect(!tape.isGliding && selection.selected > minutes(200) && tape.needle == selection.selected)
  }

  @Test func aTapSelectsTheStepNearestTheTappedPoint() {
    event(.began, 0, 191)
    event(.ended, 50, 191)
    #expect(selection.selected == minutes(10) && tape.needle == minutes(10))
    // Beyond the end of the day: its last step.
    selection.pick(time: WallTime(hour: 23, minute: 0))
    event(.began, 0, 350)
    event(.ended, 50, 350)
    #expect(selection.selected == minutes(715))
  }

  @Test func whatIsNoTapSelectsNothing() {
    selection.pick(time: WallTime(hour: 12, minute: 2))
    // Held too long.
    event(.began, 0, 250)
    event(.ended, 900, 250)
    #expect(selection.selected == minutes(2) && tape.needle == minutes(2))
    // The panel scrolled with it.
    event(.began, 1000, 250)
    event(.cancelled, 1050, 250)
    #expect(selection.selected == minutes(2))
    // A second finger counts for nothing.
    event(.began, 2000, 180)
    event(.began, 2010, 300, id: 2)
    event(.ended, 2020, 300, id: 2)
    #expect(selection.selected == minutes(2))
  }

  @Test func aFingerThatGoesUpDoesNotMoveTheTape() {
    event(.began, 0, 180, 20)
    event(.moved, 20, 184, -40)
    event(.ended, 40, 186, -80)
    #expect(selection.selected == noon && tape.needle == noon)
  }

  @Test func showsATimeAtItsPlaceAndOneAfterTheLastStepThere() {
    var told = 0
    tape.onChange { told += 1 }
    selection.pick(time: WallTime(hour: 12, minute: 2))
    #expect(tape.needle == minutes(2) && told == 1)
    selection.pick(time: WallTime(hour: 23, minute: 58))
    #expect(tape.needle == minutes(715) && selection.selected == minutes(718))
  }

  @Test func anotherSelectionEndsTheFling() {
    drag(-100, rest: 0)
    fake.advance(100)
    selection.now()
    fake.advance(1000)
    #expect(selection.selected == noon && tape.needle == noon && !tape.isGliding)
  }

  @Test func standsOnAStepWhenTheAppLeavesTheFront() {
    drag(-100, rest: 0)
    fake.advance(100)
    tape.enteredBackground()
    #expect(!tape.isGliding && tape.needle == selection.selected)
    fake.advance(1000)
    #expect(tape.needle == selection.selected)
    // One that nothing moves stays where it is.
    selection.pick(time: WallTime(hour: 12, minute: 2))
    tape.enteredBackground()
    #expect(tape.needle == minutes(2))
  }

  @Test func theStepsAreThoseOfTheOverlay() {
    settings.set(.shadeResolution, .custom)
    settings.set(.customStepMinutes, 30)
    selection.choose(.sunShade)
    drag(-40)
    #expect(selection.selected == minutes(30) && tape.needle == minutes(30))
  }
}
