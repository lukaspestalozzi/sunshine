import Foundation
import SunshineCore

/// The stub's map, tape, pages and dialogs under the gestures and controls of STEPS 6.7 to 6.9: as
/// little of Sunshine's behaviour as the self-test of these steps needs, and what an app may do that
/// makes the harness work for its result. What was recognised is in the log. Trust-critical (QA-8).
///
///     slop <n>                  a drag of the map or the tape loses its first n pt, and a straight touch
///                               shorter than that is a tap
///     stiff                     the map, the tape and the slider do not move
///     controls                  adds `date-button`, `selected-time` and `coordinates-label`, which open
///                               their dialogs and give the field the focus, and `stub-changes`, which
///                               counts the changes of the field's text
///     page <id>                 opens a page, which the way back closes
///     entry <id> <label>        an entry of the open page with the value `Low`, whose dialog has the
///                               options `Low` and `High`
///     pick <date or time>       what the pickers' own controls do on the model
extension StubApp {
  struct Gestures {
    var slop = 0.0
    var isStiff = false
    var page: StubElement?
    var picked = ""
    var changes = 0
  }

  func gesturesCommand(_ words: [String]) throws -> Bool {
    let rest = words.dropFirst(2).joined(separator: " ")
    switch words.first ?? "" {
    case "slop" where words.count == 2: gestures.slop = Double(words[1]) ?? 0
    case "stiff":
      gestures.isStiff = true
      find("stub-slider").isStiff = true
    case "controls": addControls()
    case "page" where words.count == 2: gestures.page = StubElement(words[1], "page")
    case "entry" where words.count > 2: addEntry(words[1], rest)
    case "pick" where words.count == 2:
      guard dialog?.hostedID == (words[1].contains(":") ? "time-dialog" : "date-dialog") else {
        throw SideError(.refused, "the dialog is not open")
      }
      gestures.picked = words[1]
    default: return false
    }
    return true
  }

  // MARK: The map

  /// The finger's way without the slop; nil: it was a tap.
  private func way(of path: [TimedPoint]) -> (x: Double, y: Double)? {
    guard let first = path.first, let last = path.last else { return nil }
    let furthest = path.map { hypot($0.x - first.x, $0.y - first.y) }.max() ?? 0
    guard furthest > max(gestures.slop, 0.001) else { return nil }
    let length = hypot(last.x - first.x, last.y - first.y)
    // A path that swerves has left the slop before it comes back to its line.
    let isStraight = path.allSatisfy {
      abs((last.x - first.x) * ($0.y - first.y) - (last.y - first.y) * ($0.x - first.x)) <= max(length, 0.001)
    }
    let kept = isStraight && length > 0 ? (length - gestures.slop) / length : 1
    return ((last.x - first.x) * kept, (last.y - first.y) * kept)
  }

  /// The speed at which the finger left, in pt/s.
  private static func speed(of path: [TimedPoint]) -> Double {
    guard let last = path.last, let before = path.last(where: { $0.ms <= last.ms - 40 }) else { return 0 }
    return hypot(last.x - before.x, last.y - before.y) / (last.ms - before.ms) * 1000
  }

  private static func direction(_ way: (x: Double, y: Double)) -> String {
    abs(way.x) > abs(way.y) ? (way.x < 0 ? "left" : "right") : (way.y < 0 ? "up" : "down")
  }

  func touchedMap(_ fingers: [[TimedPoint]]) {
    guard let first = fingers.first, let start = first.first, let end = first.last else { return }
    if fingers.count == 2, let second = fingers[1].first {
      // XCTest gives the end of the first tap and the start of the second the same time.
      return second.ms >= end.ms ? tappedTwice(start) : twoFingers(first, fingers[1])
    }
    guard let way = way(of: first) else {
      let (x, y) = Self.world(camera.centre, camera.zoom)
      camera.centre = Self.place(x + start.x - window.width / 2, y + start.y - window.height / 2, camera.zoom)
      moved()
      return log("tapped the map")
    }
    guard !gestures.isStiff else { return log("the map does not move") }
    let speed = Self.speed(of: first)
    // After a fling the map moves on.
    let further = speed >= 2000 ? 1.5 : 1
    let (x, y) = Self.world(camera.centre, camera.zoom)
    camera.centre = Self.place(x - way.x * further, y - way.y * further, camera.zoom)
    moved()
    log("\(speed >= 2000 ? "flung" : "dragged") the map \(Self.direction(way))")
  }

  private func tappedTwice(_ p: TimedPoint) {
    zoom(by: 1, about: ScreenPoint(x: p.x, y: p.y))
    log("double-tapped to zoom \(Self.rounded(camera.zoom))")
  }

  private func twoFingers(_ a: [TimedPoint], _ b: [TimedPoint]) {
    guard let a0 = a.first, let a1 = a.last, let b0 = b.first, let b1 = b.last else { return }
    let levels = log2(hypot(b1.x - a1.x, b1.y - a1.y) / hypot(b0.x - a0.x, b0.y - a0.y))
    let turned = (atan2(b1.y - a1.y, b1.x - a1.x) - atan2(b0.y - a0.y, b0.x - a0.x)) * 180 / .pi
    if abs(levels) > 0.05 {
      zoom(by: levels, about: ScreenPoint(x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2))
      log("pinched to zoom \(Self.rounded(camera.zoom))")
    } else if abs(turned) > 5 {
      log("two fingers turned by \(Self.rounded((turned + 360).truncatingRemainder(dividingBy: 360)))")
    } else {
      log("two fingers moved by \(Self.rounded(a1.y - a0.y))")
    }
  }

  /// The place under the point stays there.
  private func zoom(by levels: Double, about p: ScreenPoint) {
    let (dx, dy) = (p.x - window.width / 2, p.y - window.height / 2)
    let (x, y) = Self.world(camera.centre, camera.zoom)
    let focus = Self.place(x + dx, y + dy, camera.zoom)
    camera.zoom += levels
    let (fx, fy) = Self.world(focus, camera.zoom)
    camera.centre = Self.place(fx - dx, fy - dy, camera.zoom)
    moved()
  }

  private static func rounded(_ n: Double) -> String { String(format: "%.1f", n) }

  // MARK: The tape: 60 pt per hour, steps of 5 min

  private static let ptPerHour = 60.0
  private static let stepMinutes = 5

  private var needle: Instant { Instant(ms: Int64(find("time-tape").states["needle-time"] ?? "") ?? 0) }
  private var tapeDay: Day {
    let zone = platform.clock.zone
    return day(of: civilDate(of: needle, in: zone), in: zone)
  }

  var tapeReading: SideAnswer {
    let day = tapeDay
    return .texts(["\(Self.ptPerHour)", "\(Self.stepMinutes * 60_000)", "\(day.start.ms)", "\(day.end.ms)"])
  }

  func touchedTape(_ fingers: [[TimedPoint]]) {
    guard let path = fingers.first, let first = path.first else { return }
    guard let way = way(of: path) else {
      let tape = find("time-tape").frame ?? ScreenRect(x: 0, y: 0, width: window.width, height: 0)
      moveNeedle(by: first.x - tape.centre.x)
      return log("tapped the tape")
    }
    guard !gestures.isStiff else { return log("the tape does not move") }
    let speed = Self.speed(of: path)
    moveNeedle(by: -way.x * (speed >= 1500 ? 1.5 : 1))
    if speed >= 1500 {
      log("flung the tape \(Self.direction(way))")
    } else {
      log("dragged the tape \(Self.short(way.x)) pt")
    }
  }

  /// Moves the needle so far to the right, and puts it on a step.
  private func moveNeedle(by pt: Double) {
    let day = tapeDay
    let t = needle + Int64((pt / Self.ptPerHour * 3_600_000).rounded())
    let step = nearestStep(to: t, of: day, stepMinutes: Self.stepMinutes)
    find("time-tape").states["needle-time"] = "\(step.ms)"
    let (time, _) = wallTime(of: step, in: platform.clock.zone)
    find("stub-needle").text = String(format: "%02d:%02d", time.hour, time.minute)
  }

  // MARK: Pages, notices and dialogs

  func wentBack() {
    if dialog != nil { dialog = nil } else { gestures.page = nil }
    log("back")
  }

  func dismissed(_ element: any HostedElement) {
    (element as? StubElement)?.isShown = false
    log("dismissed \(element.hostedID)")
  }

  private func addControls() {
    for (id, text, dialog) in [("date-button", "Date", "date-dialog"), ("selected-time", "Time", "time-dialog")] {
      let button = StubElement(id, "button", text)
      button.onActivate = { [weak self] in self?.openPicker(dialog) }
      root.children.append(button)
    }
    let pill = StubElement("coordinates-label", "button", "Search here")
    pill.onActivate = { [weak self] in self?.find("search-field").hasFocus = true }
    root.children.append(pill)
    let changes = StubElement("stub-changes", "text", "0 changes")
    root.children.append(changes)
    find("search-field").onChange = { [weak self, weak changes] _ in
      guard let self else { return }
      gestures.changes += 1
      changes?.text = "\(gestures.changes) changes"
    }
  }

  /// The date and the time of S in the app's zone: what the pickers begin with.
  public var wallClock: (date: CivilDate, time: WallTime) {
    let (now, zone) = (platform.clock.now, platform.clock.zone)
    return (civilDate(of: now, in: zone), wallTime(of: now, in: zone).0)
  }

  private func openPicker(_ id: String) {
    gestures.picked = "nothing"
    let ok = StubElement("\(id)-ok", "button", "OK")
    ok.onActivate = { [weak self] in
      guard let self else { return }
      dialog = nil
      log("picked \(gestures.picked)")
    }
    dialog = StubElement(id, "dialog", "Pick")
    dialog?.children = [ok]
    onChange()
  }

  private func addEntry(_ id: String, _ label: String) {
    let entry = StubElement(id, "button")
    let value = StubElement("", "text", "Low")
    entry.children = [StubElement("", "text", label), value]
    entry.onActivate = { [weak self] in
      let choices = ["Low", "High"].map { StubElement("choice-option-\($0.lowercased())", "option", $0) }
      for choice in choices {
        let text = choice.text
        choice.onActivate = { [weak self] in
          value.text = text
          self?.dialog = nil
        }
      }
      self?.dialog = StubElement("choice-dialog", "dialog", label)
      self?.dialog?.children = choices
      self?.onChange()
    }
    (gestures.page ?? root).children.append(entry)
  }
}
