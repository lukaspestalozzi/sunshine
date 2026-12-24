import Foundation
import SunshineAgent
import SunshineCore

// What the steps of STEPS 6.7 to 6.9 need of the world: the paths of a finger, the points of 3.5 on
// the screen, and the time tape's scale. Package 10. Trust-critical (QA-8).

/// The paths of one finger, for `Touch.path`. The lengths are in pt, the times in ms.
enum Finger {
  /// How fast a drag moves, in pt/s, and how long the finger rests at its end: so no fling follows.
  static let speed = 1000.0
  static let restMs = 200.0
  /// A list goes on by itself after a finger at `speed` that rested for `restMs`: each such drag then cost
  /// two more to come back (round 8).
  static let listSpeed = 500.0
  static let listRestMs = 500.0
  /// A slider's thumb: a list around it gives it the finger only after 150 ms, and iOS lets it go on by
  /// itself when it is let go in motion.
  static let sliderSpeed = 200.0
  static let sliderPressMs = 350.0
  static let sliderRestMs = 500.0
  /// How far a path with a bend swerves: far more than the few pt within which a touch is still a tap.
  static let swerve = 24.0

  /// A drag along a straight line that rests before the finger leaves.
  static func drag(
    from a: ScreenPoint, to b: ScreenPoint, speed: Double = Self.speed, rest: Double = Self.restMs
  ) -> [TimedPoint] {
    path([a, b], speed: speed, rest: rest)
  }

  /// A drag with the same two ends that swerves aside on its way. The simulator gives a path with a bend
  /// to the map or the tape as touch samples (design D6.3), so it ends exactly where it is stated, also
  /// where that is a fraction of a pt from its beginning or outside the window.
  static func swerving(from a: ScreenPoint, to b: ScreenPoint) -> [TimedPoint] {
    let length = hypot(b.x - a.x, b.y - a.y)
    let across = length > 0 ? ScreenPoint(x: -(b.y - a.y) / length, y: (b.x - a.x) / length) : ScreenPoint(x: 0, y: 1)
    let middle = ScreenPoint(
      x: (a.x + b.x) / 2 + across.x * swerve, y: (a.y + b.y) / 2 + across.y * swerve)
    return path([a, middle, b], speed: speed, rest: restMs)
  }

  /// A drag of a slider's thumb, which has the finger before it moves and stands before it leaves.
  static func slide(from a: ScreenPoint, to b: ScreenPoint, speed: Double) -> [TimedPoint] {
    path([a, b], speed: speed, rest: sliderRestMs, press: sliderPressMs)
  }

  /// A swipe whose finger leaves at full speed.
  static func fling(from a: ScreenPoint, to b: ScreenPoint, speed: Double) -> [TimedPoint] {
    path([a, b], speed: speed, rest: 0)
  }

  /// A place every 8 ms on the way through the corners, after `press` ms on the first one.
  private static func path(
    _ corners: [ScreenPoint], speed: Double, rest: Double, press: Double = 50
  ) -> [TimedPoint] {
    var ms = press
    var path = [
      TimedPoint(x: corners[0].x, y: corners[0].y, ms: 0), TimedPoint(x: corners[0].x, y: corners[0].y, ms: ms),
    ]
    for (a, b) in zip(corners, corners.dropFirst()) {
      let length = hypot(b.x - a.x, b.y - a.y)
      let count = max(3, Int((length / speed * 1000 / 8).rounded(.up)))
      let stepMs = max(length / speed * 1000, 1) / Double(count)
      for i in 1...count {
        let share = Double(i) / Double(count)
        ms += stepMs
        // The corner itself, not a sum that rounding has moved.
        let p = i == count ? b : ScreenPoint(x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share)
        path.append(TimedPoint(x: p.x, y: p.y, ms: ms))
      }
    }
    if rest > 0, let last = corners.last { path.append(TimedPoint(x: last.x, y: last.y, ms: ms + rest)) }
    return path
  }
}

/// `{dir}`: the direction in which the finger moves.
enum Direction: String {
  case left, right, up, down

  init(_ written: String) throws {
    guard let direction = Direction(rawValue: written) else { throw StepError("no direction: \(written)") }
    self = direction
  }
  var x: Double { self == .left ? -1 : self == .right ? 1 : 0 }
  var y: Double { self == .up ? -1 : self == .down ? 1 : 0 }
}

extension ScreenPoint {
  func moved(_ d: Direction, by n: Double) -> ScreenPoint { ScreenPoint(x: x + d.x * n, y: y + d.y * n) }
}

/// A device that knows by other means than its elements' places whether a finger reaches the map or the
/// tape: the model, whose lists stand where no app has put them (D6.4).
protocol DoorTouch: Touch {
  /// The fingers for gestures that begin at a point of `#map` or `#time-tape`; throws when something else
  /// lies over it there.
  @MainActor func door(_ id: String, at p: ScreenPoint) throws -> any Touch
}

/// The selected day on the time tape: its scale and its steps (INFO-5, CLOCK-4), as the app has them.
struct TapeReading: Sendable, Equatable {
  var ptPerHour: Double
  var stepMs: Int64
  var dayStart, dayEnd: Instant
  /// The time under the needle.
  var needle: Instant

  /// How far right of the needle an instant is drawn.
  func offset(of t: Instant) -> Double { Double(t - needle) / 3_600_000 * ptPerHour }
  /// The time that is drawn so far right of the needle.
  func instant(at offset: Double) -> Instant { needle + Int64((offset / ptPerHour * 3_600_000).rounded()) }

  /// The middle of the step that holds an instant (STEPS 3.5).
  func middleOfStep(holding t: Instant) -> Instant {
    let start = dayStart + (t - dayStart) / stepMs * stepMs
    return start + (min(start + stepMs, dayEnd) - start) / 2
  }

  /// CLOCK-4: the nearest step, an exact half goes to the later one, and after the last step the last.
  func nearestStep(to t: Instant) -> Instant {
    let last = (dayEnd - dayStart - 1) / stepMs
    let k = Int64((Double(t - dayStart) / Double(stepMs) + 0.5).rounded(.down))
    return dayStart + min(max(k, 0), last) * stepMs
  }
}

extension Snapshot {
  /// What the map itself draws: it takes no finger.
  private static let mapLayers: Set<String> = [
    "map-screen", "map", "overlay-layer", "crosshair", "sun-line", "sun-symbol", "position-dot", "position-accuracy",
  ]

  /// The test id of what lies over the map or the tape at a point (design G14); nil: nothing does.
  func cover(of door: Int, at p: ScreenPoint) -> String? {
    let i = elements.indices.last { i in
      let e = elements[i]
      guard i > 0, !e.id.isEmpty, !Self.mapLayers.contains(e.id), isShown(i) else { return false }
      // A row that is scrolled out of its list lies over nothing.
      let isSeen = scroller(of: i).flatMap { visibleArea(of: $0) }?.contains(p) ?? true
      return isSeen && (e.touchFrame ?? e.frame).contains(p) && !isInside(i, door) && !isInside(door, i)
    }
    return i.map { elements[$0].id }
  }
}

extension World {
  /// The closed loops of design D6.3: a drag, a reading, a correction. More rounds do not converge.
  static let rounds = 6
  /// Below this length a drag may count as a tap or lose its first pt: a path with a bend takes over.
  static let shortestDrag = 24.0

  // MARK: Points (STEPS 3.5)

  /// The map's centre, which is the window's (VIEW-7).
  func crosshair() async throws -> ScreenPoint {
    let window = try await device.screen.window()
    return ScreenPoint(x: window.width / 2, y: window.height / 2)
  }

  /// Where a `{point}` lies in the window now.
  public func point(_ written: WrittenPoint) async throws -> ScreenPoint {
    switch written {
    case .crosshair(let dx, let dy):
      let centre = try await crosshair()
      return ScreenPoint(x: centre.x + dx, y: centre.y + dy)
    case .position(let place): return try await point(of: place)
    case .tape(let time):
      let tape = try await tape()
      let middle = tape.middleOfStep(holding: try instant(try await selectedDate(), time))
      let needle = try await needlePoint()
      return ScreenPoint(x: needle.x + tape.offset(of: middle), y: needle.y)
    case .needle(let dx):
      let needle = try await needlePoint()
      return ScreenPoint(x: needle.x + dx, y: needle.y)
    case .centre(let target):
      let snapshot = try await Snapshot(of: self)
      return snapshot.elements[try snapshot.element(target)].frame.centre
    }
  }

  /// Where the map draws a position now.
  func point(of place: LatLon) async throws -> ScreenPoint {
    guard case .point(let point?) = try await device.side.read(.point(of: place)) else {
      throw StepError("the map does not say where it draws a position")
    }
    return point
  }

  /// The needle, which stands in the middle of the tape, at the height of the strip's middle.
  func needlePoint() async throws -> ScreenPoint {
    let snapshot = try await Snapshot(of: self)
    let tape = snapshot.elements[try snapshot.element(.id("time-tape"))].frame
    let strip = try snapshot.find(.id("time-tape-strip")).map { snapshot.elements[$0].frame } ?? tape
    return ScreenPoint(x: tape.centre.x, y: strip.centre.y)
  }

  /// The tape's scale, its day and the time under the needle.
  func tape() async throws -> TapeReading {
    guard case .texts(let texts) = try await device.side.read(.other(name: "tape", values: [])), texts.count == 4,
      let scale = Double(texts[0]), scale > 0, let step = Int64(texts[1]), step > 0, let start = Int64(texts[2]),
      let end = Int64(texts[3])
    else { throw StepError("the app does not give the time tape's scale and day") }
    guard case .states(let states) = try await device.side.read(.states(id: "time-tape")),
      let needle = states["needle-time"].flatMap({ Int64($0) })
    else { throw StepError("the time tape has no state needle-time") }
    return TapeReading(
      ptPerHour: scale, stepMs: step, dayStart: Instant(ms: start), dayEnd: Instant(ms: end),
      needle: Instant(ms: needle))
  }

  // MARK: Fingers on the map and the tape

  /// The fingers for a gesture that begins on the map or the tape at a point. A user cannot reach it
  /// under something else, so the step fails there (design G14).
  func door(_ id: String, at p: ScreenPoint) async throws -> any Touch {
    if let modelled = device.touch as? any DoorTouch { return try modelled.door(id, at: p) }
    let snapshot = try await Snapshot(of: self)
    let door = try snapshot.element(.id(id))
    if let cover = snapshot.cover(of: door, at: p) {
      throw StepError("#\(id) is covered by #\(cover) at (\(Self.short(p.x)), \(Self.short(p.y)))")
    }
    return device.touch
  }

  /// The fingers for a gesture of several on the map: the point that it is about and the place where each
  /// finger comes down are the map's own, and in the window.
  func door(about p: ScreenPoint, fingers: [[TimedPoint]]) async throws -> any Touch {
    var touch = try await door("map", at: p)
    let window = try await device.screen.window()
    for first in fingers.compactMap(\.first) {
      let place = ScreenPoint(x: first.x, y: first.y)
      guard ScreenRect(x: 0, y: 0, width: window.width, height: window.height).contains(place) else {
        throw StepError("a finger comes down outside the window, at (\(Self.short(place.x)), \(Self.short(place.y)))")
      }
      touch = try await door("map", at: place)
    }
    return touch
  }

  /// One drag without a fling. No finger goes further than the window: a drag that ends outside it goes
  /// to the map or the tape as touch samples.
  func drag(on id: String, from a: ScreenPoint, to b: ScreenPoint) async throws {
    let touch = try await door(id, at: a)
    let window = try await device.screen.window()
    let isInside = ScreenRect(x: 0, y: 0, width: window.width, height: window.height).contains(b)
    let isLong = hypot(b.x - a.x, b.y - a.y) >= Self.shortestDrag
    try await touch.path([isInside && isLong ? Finger.drag(from: a, to: b) : Finger.swerving(from: a, to: b)])
  }

  static func short(_ n: Double) -> String { String(format: "%.1f", n) }

  // MARK: The closed loops (steps 64 and 75)

  /// Drags the map until its centre is the position.
  func pan(to place: LatLon) async throws {
    let centre = try await crosshair()
    let window = try await device.screen.window()
    var at = LatLon(lat: 0, lon: 0)
    for round in 0...Self.rounds {
      try await settle()
      guard case .camera(let camera) = try await device.side.read(.camera) else { throw StepError("no camera") }
      at = camera.centre
      // Far inside the ±0.0001° of the step.
      if abs(at.lat - place.lat) < 0.000_01, abs(at.lon - place.lon) < 0.000_01 { return }
      guard round < Self.rounds else { break }
      let p = try await point(of: place)
      let way = ScreenPoint(x: centre.x - p.x, y: centre.y - p.y)
      guard hypot(way.x, way.y) >= Self.shortestDrag else {
        try await drag(on: "map", from: centre, to: ScreenPoint(x: centre.x + way.x, y: centre.y + way.y))
        continue
      }
      // Drags across the window where the map is free for that, else from the crosshair, whose
      // surroundings are always free (VIEW-11).
      let isWide = try await isFree(centre, minus: way, in: window)
      let (width, height) =
        isWide ? (window.width - 48, window.height * 0.6) : (window.width / 2 - 24, window.height * 0.3)
      let count = max(1, (max(abs(way.x) / width, abs(way.y) / height)).rounded(.up))
      let leg = ScreenPoint(x: way.x / count, y: way.y / count)
      let back = isWide ? 0.5 : 0
      let from = ScreenPoint(x: centre.x - leg.x * back, y: centre.y - leg.y * back)
      for _ in 0..<Int(count) {
        try await drag(on: "map", from: from, to: ScreenPoint(x: from.x + leg.x, y: from.y + leg.y))
        try await settle()
      }
    }
    throw StepError(
      "after \(Self.rounds) rounds of drags the map centre is \(at.lat)°, \(at.lon)°, not \(place.lat)°, \(place.lon)°")
  }

  /// Whether a drag through the crosshair can begin half its length before it.
  private func isFree(_ centre: ScreenPoint, minus way: ScreenPoint, in window: WindowMetrics) async throws -> Bool {
    let count = max(1, (max(abs(way.x) / (window.width - 48), abs(way.y) / (window.height * 0.6))).rounded(.up))
    let start = ScreenPoint(x: centre.x - way.x / count / 2, y: centre.y - way.y / count / 2)
    do {
      _ = try await door("map", at: start)
      return true
    } catch { return false }
  }

  /// Drags the tape until a time is under the needle when the finger leaves. The app then puts the
  /// needle on the nearest step (INFO-5), which is what can be read.
  func dragTape(to target: Instant) async throws {
    var reading = try await tape()
    guard target >= reading.dayStart, target < reading.dayEnd else {
      throw StepError("\(describe(target)) is not on the tape's day")
    }
    let needle = try await needlePoint()
    let snapshot = try await Snapshot(of: self)
    let width = snapshot.elements[try snapshot.element(.id("time-tape"))].frame.width - 32
    guard width > 2 * Self.shortestDrag else { throw StepError("the time tape is \(Self.short(width + 32)) pt wide") }
    // A drag that must end between two steps is made even where the needle stands on the nearest one.
    var isExact = target == reading.nearestStep(to: target)
    for round in 0...Self.rounds {
      let isThere = abs(reading.offset(of: target)) < 0.02
      if isThere || (isExact && reading.needle == reading.nearestStep(to: target)) { return }
      guard round < Self.rounds else { break }
      let way = -reading.offset(of: target)
      if abs(way) < Self.shortestDrag {
        try await drag(on: "time-tape", from: needle, to: ScreenPoint(x: needle.x + way, y: needle.y))
        isExact = true
      } else {
        let count = (abs(way) / width).rounded(.up)
        let leg = way / count
        for _ in 0..<Int(count) {
          try await drag(
            on: "time-tape", from: ScreenPoint(x: needle.x - leg / 2, y: needle.y),
            to: ScreenPoint(x: needle.x + leg / 2, y: needle.y))
          try await settle()
        }
      }
      try await settle()
      reading = try await tape()
    }
    throw StepError(
      "after \(Self.rounds) rounds of drags the needle is at \(describe(reading.needle)), not at \(describe(target))")
  }
}
