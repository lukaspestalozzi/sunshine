import SunshineAgent
import SunshineCore
import Testing

@testable import SunshineHarness

@Suite("The paths of a finger")
struct GesturesControlsFingersTests {
  let a = ScreenPoint(x: 200, y: 400)
  let b = ScreenPoint(x: 100, y: 400)

  @Test("a drag is a straight line for Hands, and rests before the finger leaves")
  func drag() throws {
    let command = try #require(try SimulatorTouch.drag(Finger.drag(from: a, to: b)))
    #expect(command.x == 200 && command.toX == 100 && command.toY == 400)
    #expect(try abs(#require(command.speed) - 1000) < 1 && abs(#require(command.hold) - 0.2) < 1e-6)
  }

  @Test("a fling leaves at the speeds that STEPS 65 and 77 ask for", arguments: [3000.0, 2500, 1500])
  func fling(_ speed: Double) throws {
    let path = Finger.fling(from: a, to: b, speed: speed)
    let command = try #require(try SimulatorTouch.drag(path))
    #expect(try abs(#require(command.speed) - speed) < 1 && command.hold == 0)
    let last = path.suffix(2).map { $0 }
    #expect(abs((last[0].x - last[1].x) / (last[1].ms - last[0].ms) * 1000 - speed) < 1)
  }

  @Test("a drag with a swerve goes to the door as samples and ends exactly", arguments: [0.004, 3, 1200])
  func swerving(_ length: Double) throws {
    let end = ScreenPoint(x: a.x - length, y: a.y)
    let path = Finger.swerving(from: a, to: end)
    #expect(try SimulatorTouch.drag(path) == nil)
    #expect(path.last?.x == end.x && path.last?.y == end.y)
    #expect(path.map { abs($0.y - a.y) }.max()! >= 20)
    #expect(zip(path, path.dropFirst()).allSatisfy { $0.ms < $1.ms })
  }
}

@Suite("The tape as the harness reads it")
struct GesturesControlsTapeTests {
  /// A day of 23 h with steps of 30 min and the needle at 12 h.
  let tape = TapeReading(
    ptPerHour: 60, stepMs: 1_800_000, dayStart: Instant(ms: 0), dayEnd: Instant(ms: 23 * 3_600_000),
    needle: Instant(ms: 12 * 3_600_000))
  func hours(_ h: Double) -> Instant { Instant(ms: Int64(h * 3_600_000)) }

  @Test("offsets from the needle and back")
  func offsets() {
    #expect(tape.offset(of: hours(13.5)) == 90 && tape.offset(of: hours(11)) == -60)
    #expect(tape.instant(at: -60) == hours(11))
  }

  @Test("the nearest step: a half goes to the later one, the day's ends hold")
  func nearest() {
    #expect(tape.nearestStep(to: hours(1.24)) == hours(1))
    #expect(tape.nearestStep(to: hours(1.25)) == hours(1.5))
    #expect(tape.nearestStep(to: hours(22.99)) == hours(22.5))
    #expect(tape.nearestStep(to: hours(0)) == hours(0))
  }

  @Test("the middle of the step that holds a time, the last step's too")
  func middle() {
    #expect(
      tape.middleOfStep(holding: hours(1)) == hours(1.25) && tape.middleOfStep(holding: hours(1.49)) == hours(1.25))
    #expect(tape.middleOfStep(holding: hours(22.9)) == hours(22.75))
  }
}

@Suite("What a gesture finds on the screen")
struct GesturesControlsSnapshotTests {
  func element(_ id: String, _ role: String, _ frame: (Double, Double, Double, Double)) -> ElementSnapshot {
    var e = ElementSnapshot()
    (e.id, e.role) = (id, role)
    e.frame = ScreenRect(x: frame.0, y: frame.1, width: frame.2, height: frame.3)
    return e
  }

  @Test("only what lies over the map covers it")
  func cover() throws {
    var all = [
      element("", "window", (0, 0, 400, 850)), element("map-screen", "page", (0, 0, 400, 850)),
      element("map", "image", (0, 0, 400, 850)), element("crosshair", "image", (180, 405, 40, 40)),
      element("", "group", (0, 0, 400, 850)), element("sun-panel", "group", (0, 600, 400, 250)),
      element("time-tape", "adjustable control", (16, 700, 368, 60)),
      element("time-tape-needle", "image", (199, 700, 2, 60)),
    ]
    all[0].children = [1]
    all[1].children = [2, 3, 4, 5]
    all[5].children = [6]
    all[6].children = [7]
    let snapshot = Snapshot(all)
    #expect(snapshot.cover(of: 2, at: ScreenPoint(x: 200, y: 425)) == nil)
    #expect(snapshot.cover(of: 2, at: ScreenPoint(x: 10, y: 620)) == "sun-panel")
    #expect(snapshot.cover(of: 6, at: ScreenPoint(x: 200, y: 730)) == nil)
  }

  @Test("the place beside a dialog: over a sheet, beside a card, none where it fills the window")
  func outside() {
    let window = WindowMetrics(width: 400, height: 850, top: 59, bottom: 34)
    let sheet = Snapshot.place(outside: ScreenRect(x: 0, y: 450, width: 400, height: 400), in: window)
    #expect(sheet == ScreenPoint(x: 200, y: 254.5))
    let low = WindowMetrics(width: 667, height: 375)
    #expect(Snapshot.place(outside: ScreenRect(x: 100, y: 0, width: 467, height: 375), in: low)?.y == 187.5)
    #expect(Snapshot.place(outside: ScreenRect(x: 0, y: 55, width: 400, height: 795), in: window) == nil)
  }

  @Test("an entry is found by its label, as rows with parts and as one line")
  func entries() throws {
    var all = [
      element("", "window", (0, 0, 400, 850)), element("settings-page", "page", (0, 0, 400, 850)),
      element("settings-section-map", "heading", (0, 0, 400, 40)),
      element("setting-start-at", "button", (0, 40, 400, 44)),
      element("setting-coordinates", "button", (0, 84, 400, 44)), element("", "text", (0, 84, 400, 20)),
      element("", "text", (0, 104, 400, 20)),
    ]
    all[0].children = [1]
    all[1].children = [2, 3, 4]
    all[4].children = [5, 6]
    all[2].text = "Map"
    all[3].text = "Start at, Alps overview"
    (all[5].text, all[6].text) = ("Coordinates", "Decimal degrees")
    let snapshot = Snapshot(all)
    #expect(try snapshot.settingsEntry("Start at") == "setting-start-at")
    #expect(try snapshot.settingsEntry("Coordinates") == "setting-coordinates")
    #expect(throws: StepError.self) { try snapshot.settingsEntry("Map") }
    #expect(throws: StepError.self) { try snapshot.settingsEntry("Colour") }
  }

  @Test("a list scrolls as little as shows an element")
  func distances() {
    let area = ScreenRect(x: 0, y: 100, width: 400, height: 500)
    let all = [
      element("", "window", (0, 0, 400, 850)), element("in", "text", (0, 100, 400, 500)),
      element("above", "text", (0, 40, 400, 44)), element("below", "text", (0, 580, 400, 44)),
      element("tall", "text", (0, 700, 400, 900)), element("around", "text", (0, 50, 400, 700)),
    ]
    let snapshot = Snapshot(all)
    #expect((1...5).map { snapshot.distance(toShow: $0, in: area) } == [0, -60, 24, 600, 0])
  }

  @Test("a finger on a list keeps off what moves by itself")
  func freeX() {
    let area = ScreenRect(x: 0, y: 0, width: 400, height: 800)
    var all = [element("", "window", (0, 0, 400, 850)), element("a", "slider", (150, 300, 250, 44))]
    #expect(Snapshot(all).freeX(y: 320, in: area) == 100 && Snapshot(all).freeX(y: 100, in: area) == 200)
    // At the largest text the slider of the overlay's opacity takes the whole line.
    all[1].frame = ScreenRect(x: 0, y: 600, width: 400, height: 48)
    #expect(Snapshot(all).freeX(y: 620, in: area) == nil)
    let from = Snapshot(all).start(of: 440, in: area)
    #expect(from == ScreenPoint(x: 200, y: 596))
    #expect(Snapshot(all).start(of: 300, in: area) == ScreenPoint(x: 200, y: 550))
    all[1].isShown = false
    #expect(Snapshot(all).freeX(y: 620, in: area) == 200)
  }
}
