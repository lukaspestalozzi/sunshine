import Foundation
import SunshineAgent
import SunshineCore

/// Real events by Hands (design D6.3, spike S1's option A). XCTest has no events for more fingers
/// than one along a path, nor for a path with a bend: those reach the element as touch samples through
/// the agent, as a pinch does, whose centre XCTest misses by 5 pt (spike S1), and a turn.
struct SimulatorTouch: Touch {
  let hands: HandsClient
  let side: SimulatorSide
  let screen: SimulatorScreen
  /// How long the app may take to hear of a typed text.
  var typedSeconds = 10.0
  /// How long a finger of XCTest may take to reach the app.
  var arrivalSeconds = 30.0

  /// A command with places of the window.
  @discardableResult
  private func send(_ command: HandsCommand) async throws -> HandsAnswer {
    try await hands.send(command.inWindow(at: screen.origin.with { $0 }))
  }

  /// One finger by XCTest, `times` times. XCTest may say that it is done before the app has the touch: 2.4 s
  /// before on a Mac that had just started, where the step had long gone on (round 10). And iOS may lose it:
  /// a tap 0.7 s after the app's return to the front never came (round 12). A touch of which the app's window
  /// has seen nothing is made once more; no code of the app can have had to do with it.
  private func touch(_ command: HandsCommand, times: Int = 1) async throws {
    let before = try await liftedFingers()
    let name = command.command
    try await send(command)
    let arrived = try await fingers(upTo: before + times)
    if arrived < before + times {
      guard arrived == before else {
        throw SideError(.broken, "only a part of the \(name) reached the app within \(arrivalSeconds) s")
      }
      print("note  the \(name) did not reach the app within \(arrivalSeconds) s and is made again")
      try await send(command)
      guard try await fingers(upTo: before + times) >= before + times else {
        throw SideError(.broken, "the \(name) did not reach the app within \(arrivalSeconds) s, made twice")
      }
      // The first one may still be on its way.
      if try await fingers(upTo: before + times + 1) > before + times {
        throw SideError(.broken, "the \(name) reached the app twice: the first one was late")
      }
    }
    // The control looks pressed from now on, not since XCTest's answer.
    screen.still?.touched()
  }

  /// How many fingers have left the app's window, once they are as many as expected or the time is over.
  private func fingers(upTo expected: Int) async throws -> Int {
    let end = Date(timeIntervalSinceNow: arrivalSeconds)
    while true {
      let isLast = end.timeIntervalSinceNow <= 0
      let n = try await liftedFingers()
      if n >= expected || isLast { return n }
      try await Task.sleep(for: .milliseconds(20))
    }
  }

  /// How many fingers have left the app's window since its start.
  private func liftedFingers() async throws -> Int {
    guard case .texts(let texts) = try await side.harness("harness-touches"), let n = texts.first.flatMap({ Int($0) })
    else { throw SideError(.broken, "harness-touches: the harness app gave no number") }
    return n
  }

  func tap(_ p: ScreenPoint, count: Int, fingers: Int) async throws {
    guard fingers == 1 else { return try await fingersOnMap(ModelTouch.taps(p, count: count, fingers: fingers)) }
    var command = HandsCommand("tap")
    command.x = p.x
    command.y = p.y
    command.count = count
    try await touch(command, times: count)
  }

  func path(_ fingers: [[TimedPoint]]) async throws {
    guard fingers.count == 1 else { return try await fingersOnMap(fingers) }
    if let drag = try Self.drag(fingers[0]) {
      try await touch(drag)
    } else {
      let start = ScreenPoint(x: fingers[0][0].x, y: fingers[0][0].y)
      try await side.touches(fingers, on: try Self.door(at: start, in: try await screen.snapshot()))
    }
  }

  /// The element that takes the samples of a finger that comes down at `p`: the map or the tape,
  /// which recognise their own gestures, where nothing else that a finger operates lies over them.
  static func door(at p: ScreenPoint, in all: [ElementSnapshot]) throws -> String {
    let doors: Set = ["map", "time-tape"]
    let operated: Set = ["button", "switch", "slider", "adjustable control", "link", "text field", "option"]
    let on = all.last { e in
      guard e.isShown, e.frame.contains(p) else { return false }
      return doors.contains(e.id) || operated.contains(e.role) || e.scroll != nil
    }
    guard let on, doors.contains(on.id) else {
      throw SideError(.refused, "a path with a bend begins on the map or the time tape, not on #\(on?.id ?? "")")
    }
    return on.id
  }

  /// One finger's path as XCTest performs it: a straight line at one speed, then a hold where the
  /// path ends in the same place for 100 ms or more. nil: the path has a bend.
  static func drag(_ path: [TimedPoint]) throws -> HandsCommand? {
    guard let first = path.first, let last = path.last, path.count > 1 else {
      throw SideError(.refused, "a path has two points or more")
    }
    let same = { (a: TimedPoint, b: TimedPoint) in a.x == b.x && a.y == b.y }
    let rest = path.last { !same($0, last) }
    guard let rest, let press = path.last(where: { same($0, first) && $0.ms <= rest.ms }) else {
      throw SideError(.refused, "the path does not move")
    }
    let arrival = path.first { $0.ms > rest.ms } ?? last
    let length = hypot(last.x - first.x, last.y - first.y)
    for p in path {
      let aside = abs((last.x - first.x) * (p.y - first.y) - (last.y - first.y) * (p.x - first.x))
      guard length > 0, aside / length <= 1 else { return nil }
    }
    var command = HandsCommand("drag")
    (command.x, command.y, command.toX, command.toY) = (first.x, first.y, last.x, last.y)
    command.press = (press.ms - first.ms) / 1000
    command.speed = length / max(arrival.ms - press.ms, 1) * 1000
    command.hold = (last.ms - arrival.ms) / 1000
    return command
  }

  func pinch(about p: ScreenPoint, scale: Double) async throws {
    guard scale > 0 else { throw SideError(.refused, "a pinch has a scale over 0") }
    try await fingersOnMap(Self.pinch(about: p, scale: scale))
  }

  /// Two fingers side by side whose middle stays at `p`. The nearer they come, the larger the share of
  /// a rounded place: they are 20 pt apart at the least. They rest before they leave.
  static func pinch(about p: ScreenPoint, scale: Double) -> [[TimedPoint]] {
    let nearest = min(max(320 / max(scale, 1 / scale), 20), 80) / 2
    let (from, to) = scale > 1 ? (nearest, nearest * scale) : (nearest / scale, nearest)
    return [-1.0, 1.0].map { side in
      var path = (0...20).map { i -> TimedPoint in
        let distance = from + (to - from) * Double(i) / 20
        return TimedPoint(x: p.x + side * distance, y: p.y, ms: Double(i) * 16)
      }
      for ms in [500.0, 520.0] { path.append(TimedPoint(x: p.x + side * to, y: p.y, ms: ms)) }
      return path
    }
  }

  /// Two fingers that go round `p` at one distance. XCTest's own turn brings them nearer on the way, which
  /// is a pinch as well (round 7), so a turn comes as touch samples as a pinch does.
  func rotate(about p: ScreenPoint, degrees: Double) async throws {
    try await fingersOnMap(Self.turn(about: p, degrees: degrees))
  }

  static func turn(about p: ScreenPoint, degrees: Double) -> [[TimedPoint]] {
    [0.0, .pi].map { side in
      (0...20).map { i in
        let angle = side + degrees * .pi / 180 * Double(i) / 20
        return TimedPoint(x: p.x + 80 * cos(angle), y: p.y + 80 * sin(angle), ms: Double(i) * 16)
      }
    }
  }

  func tilt(about p: ScreenPoint, by dy: Double) async throws {
    try await fingersOnMap(Self.tilt(about: p, by: dy))
  }

  /// Two fingers side by side that go up or down together.
  static func tilt(about p: ScreenPoint, by dy: Double) -> [[TimedPoint]] {
    [-40.0, 40].map { dx in
      (0...10).map { i in
        TimedPoint(x: p.x + dx, y: p.y + dy * Double(i) / 10, ms: Double(i) * 30)
      }
    }
  }

  private func fingersOnMap(_ fingers: [[TimedPoint]]) async throws { try await side.touches(fingers, on: "map") }

  func type(_ text: String) async throws {
    // XCTest waits for a focus before it says that there is none.
    guard try await side.harnessBool("harness-edits-text") else {
      throw SideError(.refused, "no text field has the focus")
    }
    let before: TypedReading = try await side.reading("harness-typed")
    var command = HandsCommand("type")
    command.text = text
    try await hands.send(command)
    // XCTest is done when it has sent the keys. On a slow Mac the app's model heard of them only after S had
    // moved on, and the search that they begin then never came (round 9). A field that takes nothing, or
    // less than was typed, is for the checks to judge.
    let end = Date(timeIntervalSinceNow: typedSeconds)
    while end.timeIntervalSinceNow > 0 {
      let now: TypedReading = try await side.reading("harness-typed")
      if now.hasTaken(text, since: before) { return }
      try await Task.sleep(for: .milliseconds(20))
    }
  }

  func track(ofSliderIn frame: ScreenRect) async throws -> SliderTrack? {
    let middle = [frame.centre.x, frame.centre.y]
    guard case .texts(let texts) = try await side.harness("harness-slider", middle) else { return nil }
    let n = texts.compactMap(Double.init)
    guard n.count == 4, n[1] > n[0] else { return nil }
    return SliderTrack(first: n[0], last: n[1], now: n[2], y: n[3])
  }

  /// In one change, as a paste over the selected text makes it: typing is a change per character.
  func replaceText(with text: String) async throws {
    _ = try await side.read(.other(name: "harness-replace-text", values: [text]))
  }

  func key(_ k: Key) async throws {
    // Spike S5: typeKey does not deliver these three. In a text field typed text does; elsewhere the
    // app gets them as a hardware keyboard's press.
    let typed: [Key: String] = [.enter: "\n", .escape: "\u{1b}", .backspace: "\u{8}"]
    if let text = typed[k] {
      if k != .escape, try await side.harnessBool("harness-edits-text") { return try await type(text) }
      _ = try await side.read(.other(name: "harness-key", values: [k.rawValue]))
      return
    }
    var command = HandsCommand("key")
    command.key = k == .shiftTab ? Key.tab.rawValue : k.rawValue
    command.shift = k == .shiftTab
    try await hands.send(command)
  }

  /// In the picker's own value and with its own event: a day by the calendar's buttons took up to
  /// 15 s (spike S5).
  func pick(date: CivilDate) async throws {
    _ = try await side.harness("harness-pick-date", [Double(date.year), Double(date.month), Double(date.day)])
  }

  /// The two wheels of the 24-hour form, by Hands.
  func pick(time: WallTime) async throws {
    let wanted = String(format: "%02d:%02d", time.hour, time.minute)
    var shown = try await pickedTime()
    // A wheel that still turns can lose the first try. One that stands at its value already is left alone:
    // a turn takes 2.8 s (round 8).
    for _ in 0..<2 where shown != wanted {
      let stands = shown.split(separator: ":").map { Int($0) }
      for (index, value) in [time.hour, time.minute].enumerated()
      where stands.count != 2 || stands[index] != value {
        var command = HandsCommand("wheel")
        command.index = index
        command.to = String(format: "%02d", value)
        try await hands.send(command)
      }
      shown = try await pickedTime()
    }
    guard shown == wanted else {
      throw SideError(.broken, "the clock's wheels show \(shown), not \(wanted)")
    }
  }

  private func pickedTime() async throws -> String {
    guard case .texts(let texts) = try await side.harness("harness-picked-time") else { return "" }
    return texts.first ?? ""
  }

  /// UIScrollView keeps the first 10 pt of a drag to itself.
  var listSlop: Double { 10 }
}
