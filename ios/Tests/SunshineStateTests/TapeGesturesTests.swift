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

  /// Draws so many display frames, 1/60 s each to the nearest ms: a glide moves with them. 3 are 50 ms.
  private func frames(_ count: Int) { for _ in 0..<count { fake.clock.drawFrame() } }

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
    while tape.isGliding, ways.count < 1000 {
      frames(3)
      ways.append(tape.needle - last)
      last = tape.needle
      #expect(selection.selected == nearestStep(to: tape.needle, of: selection.day, stepMinutes: 5))
    }
    #expect(ways == ways.sorted(by: >) && ways.last! >= 0)
    // As a list's: 1000 pt/s are 47.6 pt in the first 50 ms, a second later 0.998^1000 of that, and all the
    // way is half a second of the first speed, to the nearest step.
    #expect(abs(Double(ways[0]) / 60_000 - 47.6) < 0.3)
    #expect(abs(Double(ways[20]) / Double(ways[0]) - 0.135) < 0.001)
    #expect(abs(last - released - Int64(499.5 * 60_000)) <= 150_000)
    #expect(last == selection.selected && (56...70).contains(ways.count), "about 3 s: \(ways.count) × 50 ms")
  }

  /// At the end of the day the strip stops, and runs until there as if the day went on.
  @Test func aFlingEndsAtTheEndOfTheDay() {
    selection.pick(time: WallTime(hour: 20, minute: 0))
    drag(-100, rest: 0)
    let released = tape.needle
    frames(1)
    #expect(abs(Double(tape.needle - released) / 60_000 - 1000.0 / 60) < 0.6)
    var count = 1
    while tape.isGliding, count < 1000 {
      frames(1)
      count += 1
    }
    // 135 of 499.5 pt: 1 - 0.998^t of them after 157 ms.
    #expect(tape.needle == minutes(715) && selection.selected == minutes(715) && (9...11).contains(count))
  }

  /// Slow or fast, and with long steps: from the finger's speed, without a jump, onto a step.
  @Test(arguments: [15.5, 40, 100, 300, 480], [5, 30])
  func aGlideNeverJumps(_ pt: Double, _ stepMinutes: Int) {
    settings.set(.shadeResolution, .custom)
    settings.set(.customStepMinutes, stepMinutes)
    selection.choose(.sunShade)
    selection.pick(time: WallTime(hour: 0, minute: 0))
    drag(-pt, rest: 0)
    #expect(tape.isGliding)
    var (last, before) = (tape.needle, pt / 2 * 60_000 * 1.25)
    while tape.isGliding {
      frames(3)
      let way = Double(tape.needle - last)
      #expect(way >= 0 && way <= before + 1, "no faster than before")
      (last, before) = (tape.needle, way)
    }
    #expect(last == nearestStep(to: last, of: selection.day, stepMinutes: stepMinutes))
    #expect(before <= 60_000 || last == selection.lastStep, "it comes to rest, but at the end of the day")
  }

  @Test func aFingerHoldsAGlidingTapeAndIsNoTap() {
    drag(-100, rest: 0)
    frames(6)
    #expect(tape.isGliding)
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
    frames(6)
    #expect(tape.isGliding)
    selection.now()
    fake.advance(1000)
    #expect(selection.selected == noon && tape.needle == noon && !tape.isGliding)
  }

  @Test func standsOnAStepWhenTheAppLeavesTheFront() {
    drag(-100, rest: 0)
    frames(6)
    #expect(tape.isGliding)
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
