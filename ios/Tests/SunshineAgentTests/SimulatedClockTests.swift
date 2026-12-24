import SunshineAgent
import SunshineCore
import SunshinePlatform
import Testing

/// The clock S (STEPS section 5, design D5.2).
@MainActor
struct SimulatedClockTests {
  private let start = Instant(ms: 1_766_314_800_000)
  private let clock: SimulatedClock

  init() {
    clock = SimulatedClock(now: start, zone: FixedZone(id: "Europe/Zurich", offset: 3600))
  }

  @Test func standsStillUntilTheDriverMovesIt() throws {
    var fired = false
    clock.after(1000, "timer") { fired = true }
    #expect(clock.now == start && clock.nextDue == start + 1000 && clock.isQuiet)
    try clock.advance(to: start + 999)
    #expect(!fired && clock.now == start + 999)
    try clock.advance(to: start + 1000)
    #expect(fired && clock.now == start + 1000 && clock.nextDue == nil)
  }

  @Test func firesInTheOrderOfSchedulingAtEachInstant() throws {
    var log: [String] = []
    let note = { (name: String) in { @MainActor in log.append("\(name) at \(self.clock.now - self.start)") } }
    clock.after(200, "c", note("c"))
    clock.after(100, "a", note("a"))
    clock.after(200, "d", note("d"))
    clock.after(100, "b") {
      note("b")()
      // Due at the same instant: it fires before S moves on, after what was scheduled before.
      self.clock.after(0, "b2", note("b2"))
      self.clock.after(100, "e", note("e"))
    }
    clock.after(100, "b3", note("b3"))
    #expect(clock.waiting == ["a", "b", "b3", "c", "d"])
    #expect(try clock.advance(to: start + 1000) == 7)
    #expect(log == ["a at 100", "b at 100", "b3 at 100", "b2 at 100", "c at 200", "d at 200", "e at 200"])
    #expect(clock.now == start + 1000)
  }

  @Test func neverGoesBack() throws {
    try clock.advance(to: start + 100)
    var fired = false
    clock.after(-10, "late") { fired = true }
    #expect(clock.nextDue == start + 100 && !clock.isQuiet && clock.overdue == ["late"])
    try clock.advance(to: start)
    #expect(fired && clock.now == start + 100)
  }

  @Test func whatIsDueNowFiresWithoutMovingS() throws {
    var log: [Int] = []
    clock.after(0, "one") {
      log.append(1)
      self.clock.after(0, "two") { log.append(2) }
    }
    #expect(!clock.isQuiet && clock.overdue == ["one"])
    #expect(try clock.fireDue() == 2)
    #expect(log == [1, 2] && clock.now == start && clock.isQuiet)
    #expect(try clock.fireDue() == 0)
  }

  @Test func aCancelledTimerNeitherFiresNorIsDue() throws {
    let cancel = clock.after(10, "gone") { Issue.record("it fired") }
    let other = clock.after(10, "other") {}
    clock.after(5, "cancels") { cancel.cancel() }
    try clock.advance(to: start + 5)
    #expect(clock.waiting == ["other"])
    other.cancel()
    #expect(clock.nextDue == nil)
    try clock.advance(to: start + 100)
  }

  @Test func aMotionOf300msEndsInsideTheSettleSecond() throws {
    var frames: [(Int64, Double)] = []
    _ = clock.animate(300, "pan") { frames.append((self.clock.now - self.start, $0)) }
    try clock.advance(to: start + 1000)
    #expect(frames.count == 18)
    #expect(frames.allSatisfy { abs($0.1 - Double($0.0) / 300) < 1e-12 })
    #expect(frames.last?.0 == 300 && frames.last?.1 == 1)
  }

  @Test func aMotionStopsWhenItIsCancelled() throws {
    var frames = 0
    var cancel: Cancel?
    cancel = clock.animate(300, "pan") { _ in
      frames += 1
      if frames == 3 { cancel?.cancel() }
    }
    try clock.advance(to: start + 1000)
    #expect(frames == 3 && clock.nextDue == nil)
  }

  @Test func redrawsComeWithTheNextFrameAndNeedNoTime() {
    var log: [String] = []
    _ = clock.onFrame {
      log.append("a")
      _ = self.clock.onFrame { log.append("again") }
    }
    clock.onFrame { Issue.record("it was cancelled") }.cancel()
    #expect(!clock.isQuiet && clock.overdue == ["a redraw at the next frame"])
    #expect(clock.runFrame() == 1)
    #expect(log == ["a"] && !clock.isQuiet, "a redraw that a redraw asks for waits for the next frame")
    #expect(clock.runFrame() == 1)
    #expect(log == ["a", "again"] && clock.isQuiet && clock.now == start)
    #expect(clock.runFrame() == 0)
  }

  @Test func aTransitionRunsOnFramesAndTakesNoTime() throws {
    var progress: [Double] = []
    _ = clock.transition(250, "page") { progress.append($0) }
    #expect(clock.nextDue == nil && !clock.isQuiet)
    #expect(clock.overdue == ["page"] && clock.waiting == ["page"])
    try clock.advance(to: start)
    #expect(progress.isEmpty, "S does not draw it")
    var frames = 0
    while clock.runFrame() > 0 { frames += 1 }
    #expect(frames == 15 && progress.count == 15 && progress.last == 1)
    #expect(progress == progress.sorted() && progress[0] > 0 && progress[0] < 0.1)
    #expect(clock.isQuiet && clock.waiting.isEmpty && clock.now == start)
  }

  @Test func aTransitionThatIsCancelledGetsNoFrameMore() {
    var log: [String] = []
    var second: Cancel?
    _ = clock.transition(50, "first") { _ in
      log.append("first")
      second?.cancel()
    }
    second = clock.transition(50, "second") { _ in log.append("second") }
    clock.runFrame()
    #expect(log == ["first"] && clock.waiting == ["first"])
    while clock.runFrame() > 0 {}
    #expect(log == ["first", "first", "first"] && clock.isQuiet)
    _ = clock.transition(50, "of the old world") { _ in Issue.record("it was drawn") }
    clock.reset(now: start, zone: FixedZone())
    #expect(clock.runFrame() == 0)
  }

  @Test func aTransitionThatAnotherStartsWaitsForTheNextFrame() {
    var log: [String] = []
    _ = clock.transition(0, "a") { _ in
      log.append("a")
      _ = self.clock.transition(0, "b") { _ in log.append("b") }
    }
    #expect(clock.runFrame() == 1 && log == ["a"])
    #expect(clock.runFrame() == 1 && log == ["a", "b"])
    #expect(clock.runFrame() == 0)
  }

  @Test func aDecorationIsDrawnAtEveryFrameAndNeverCounts() {
    var pulses = 0
    let cancel = clock.decorate { pulses += 1 }
    #expect(clock.isQuiet)
    #expect(clock.runFrame() == 0 && clock.runFrame() == 0)
    #expect(pulses == 2 && clock.isQuiet)
    cancel.cancel()
    _ = clock.runFrame()
    #expect(pulses == 2)
  }

  @Test func aTimerThatNeverEndsFailsTheAdvance() {
    @MainActor func again() { clock.after(0, "loop") { again() } }
    again()
    #expect(throws: SimulatedClock.Runaway(label: "loop", at: start, limit: 100_000)) { try clock.fireDue() }
    #expect(throws: SimulatedClock.Runaway.self) { try clock.advance(to: start + 1) }

    clock.reset(now: start, zone: FixedZone())
    @MainActor func tick() { clock.after(1, "tick") { tick() } }
    tick()
    let error = #expect(throws: SimulatedClock.Runaway.self) { try clock.advance(to: start + 1_000_000) }
    #expect(error?.label == "tick" && error?.at == start + 100_001)
  }

  @Test func anAdvanceMayPassAsManyInstantsAsTheLimit() throws {
    var left = SimulatedClock.runawayLimit
    @MainActor func tick() {
      left -= 1
      if left > 0 { clock.after(1, "tick") { tick() } }
    }
    clock.after(1, "tick") { tick() }
    #expect(try clock.advance(to: start + 1_000_000) == SimulatedClock.runawayLimit)
    #expect(left == 0)
  }

  @Test func theAppSeesANewZoneAfterItsReturn() {
    clock.setDeviceZone(FixedZone(id: "America/New_York", offset: -18000))
    #expect(clock.zone.id == "Europe/Zurich")
    clock.refreshZone()
    #expect(clock.zone.id == "America/New_York" && clock.zone.offsetSeconds(at: start) == -18000)
  }

  @Test func aResetLeavesNothingOfTheOldWorld() throws {
    let old = clock.after(10, "old") { Issue.record("old timer") }
    let oldFrame = clock.onFrame { Issue.record("old frame") }
    _ = clock.decorate { Issue.record("old decoration") }
    clock.reset(now: start - 5000, zone: FixedZone())
    #expect(clock.now == start - 5000 && clock.zone.id == "UTC" && clock.isQuiet && clock.waiting.isEmpty)
    var fired = false
    var drawn = false
    clock.after(10, "new") { fired = true }
    _ = clock.onFrame { drawn = true }
    // The old world's handles must not reach the new one's entries.
    old.cancel()
    oldFrame.cancel()
    _ = clock.runFrame()
    try clock.advance(to: start)
    #expect(fired && drawn)
  }

  @Test func theStopwatchIsRealTime() throws {
    let elapsed = clock.stopwatch()
    try clock.advance(to: start + 3_600_000)
    #expect(elapsed() < 60_000)
  }

  @Test func aHandleDoesNotKeepTheClock() {
    var own: SimulatedClock? = SimulatedClock(now: start, zone: FixedZone())
    weak let seen = own
    let cancel = own?.after(1, "a") {}
    own = nil
    #expect(seen == nil)
    cancel?.cancel()
  }
}
