import Foundation
import SunshineAgent
import SunshineCore

/// Real events by Hands (design D6.3, spike S1's option A). XCTest has no events for more fingers
/// than one along a path: those reach the element as touches through the agent, and a pinch or a turn
/// goes to an anchor that the agent lays on its place.
struct SimulatorTouch: Touch {
  let hands: HandsClient
  let side: SimulatorSide

  func tap(_ p: ScreenPoint, count: Int, fingers: Int) async throws {
    guard fingers == 1 else { return try await fingersOnMap(ModelTouch.taps(p, count: count, fingers: fingers)) }
    var command = HandsCommand("tap")
    command.x = p.x
    command.y = p.y
    command.count = count
    try await hands.send(command)
  }

  func path(_ fingers: [[TimedPoint]]) async throws {
    guard fingers.count == 1 else { return try await fingersOnMap(fingers) }
    try await hands.send(try Self.drag(fingers[0]))
  }

  /// One finger's path as XCTest performs it: a straight line at one speed, then a hold where the
  /// path ends in the same place for 100 ms or more.
  static func drag(_ path: [TimedPoint]) throws -> HandsCommand {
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
      guard length > 0, aside / length <= 1 else { throw ConnectedSimulator.missing("a path with a bend") }
    }
    var command = HandsCommand("drag")
    (command.x, command.y, command.toX, command.toY) = (first.x, first.y, last.x, last.y)
    command.press = (press.ms - first.ms) / 1000
    command.speed = length / max(arrival.ms - press.ms, 1) * 1000
    command.hold = (last.ms - arrival.ms) / 1000
    return command
  }

  func pinch(about p: ScreenPoint, scale: Double) async throws {
    var command = HandsCommand("pinch")
    command.scale = scale
    // XCTest's sign: a pinch that makes the distance smaller has a negative velocity.
    command.speed = scale < 1 ? -1 : 1
    try await atAnchor(p, command)
  }

  func rotate(about p: ScreenPoint, degrees: Double) async throws {
    var command = HandsCommand("turn")
    command.degrees = degrees
    command.speed = degrees < 0 ? -1 : 1
    try await atAnchor(p, command)
  }

  /// The anchor: 200 pt wide where the window has the room, so that both fingers find a place.
  private func atAnchor(_ p: ScreenPoint, _ command: HandsCommand) async throws {
    let size = 200.0
    _ = try await side.harness("harness-anchor", [p.x - size / 2, p.y - size / 2, size, size])
    var command = command
    command.named = "harness-anchor"
    let result: Result<HandsAnswer, any Error>
    do { result = .success(try await hands.send(command)) } catch { result = .failure(error) }
    _ = try await side.harness("harness-anchor")
    _ = try result.get()
  }

  func tilt(about p: ScreenPoint, by dy: Double) async throws {
    let paths = [-40.0, 40].map { dx in
      (0...10).map { i in
        TimedPoint(x: p.x + dx, y: p.y + dy * Double(i) / 10, ms: Double(i) * 30)
      }
    }
    try await fingersOnMap(paths)
  }

  private func fingersOnMap(_ fingers: [[TimedPoint]]) async throws { try await side.touches(fingers, on: "map") }

  func type(_ text: String) async throws {
    var command = HandsCommand("type")
    command.text = text
    try await hands.send(command)
  }

  func replaceText(with text: String) async throws { throw ConnectedSimulator.missing("replacing a field's text") }

  func key(_ k: Key) async throws {
    // Spike S5: typeKey does not deliver these three; typed text does.
    let typed: [Key: String] = [.enter: "\n", .escape: "\u{1b}", .backspace: "\u{8}"]
    if let text = typed[k] { return try await type(text) }
    var command = HandsCommand("key")
    command.key = k == .shiftTab ? Key.tab.rawValue : k.rawValue
    command.shift = k == .shiftTab
    try await hands.send(command)
  }

  func pick(date: CivilDate) async throws { throw ConnectedSimulator.missing("picking a date") }
  func pick(time: WallTime) async throws { throw ConnectedSimulator.missing("picking a time") }
}
