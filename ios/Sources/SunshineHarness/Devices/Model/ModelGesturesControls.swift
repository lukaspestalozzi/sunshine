import Foundation
import SunshineAgent
import SunshineApp
import SunshineCore
import SunshinePresentation
import SunshineState

// The model's part of steps 62 to 99 beyond a tap and a path (D6.4): the map and the tape as doors,
// fingers that pinch and turn, swipes, a hardware keyboard and the pickers.

extension ModelTouch: DoorTouch {
  /// Over the map lies what the app's own layout has put there, and an open dialog. The rows in which
  /// the model lists everything else have no place on a real screen and cover nothing.
  func door(_ id: String, at p: ScreenPoint) throws -> any Touch {
    let placed = try screen.read()
    let app = try process.app()
    let laidOut = Snapshot(
      placed.map { one in
        var s = one.snapshot
        let isDialog = s.role == "dialog"
        if let e = one.element, s.id != id, !isDialog, app.hostedFrame(of: e) == nil {
          (s.frame, s.touchFrame) = (ScreenRect(x: 0, y: 0, width: 0, height: 0), nil)
        }
        // A dialog takes every touch.
        if isDialog { s.frame = placed[0].snapshot.frame }
        return s
      })
    let door = try laidOut.element(.id(id))
    if let cover = laidOut.cover(of: door, at: p) { throw StepError("#\(id) is covered by #\(cover)") }
    return ModelDoor(id: id, frame: laidOut.elements[door].frame, touch: self)
  }

  // Without a door these would be fingers on the map: the steps have no other pinch or turn.
  func pinch(about p: ScreenPoint, scale: Double) async throws {
    try await door("map", at: p).pinch(about: p, scale: scale)
  }
  func rotate(about p: ScreenPoint, degrees: Double) async throws {
    try await door("map", at: p).rotate(about: p, degrees: degrees)
  }
  func tilt(about p: ScreenPoint, by dy: Double) async throws { try await door("map", at: p).tilt(about: p, by: dy) }

  /// The two swipes that belong to no element that scrolls or slides: the one from the left edge, which
  /// is the way back whatever lies there (step 81), and the one that takes a notice away (step 83).
  func swipes(_ path: [TimedPoint], over hit: [ModelScreen.Placed]) throws -> Bool {
    guard let first = path.first, let last = path.last, abs(last.x - first.x) > abs(last.y - first.y) else {
      return false
    }
    // The model lists a slider over the window's whole width, which no screen does.
    if let top = hit.first?.snapshot, Self.doors.contains(top.id) || top.role == "slider" { return false }
    if first.x < 20, last.x - first.x > 50 {
      try process.app().hostedBack()
      return true
    }
    let notice = hit.first { $0.snapshot.id.hasSuffix("notice") }?.element
    guard let notice, abs(last.x - first.x) > 50 else { return false }
    try process.app().hostedDismiss(notice)
    return true
  }

  // MARK: Keys (86)

  /// A hardware keyboard: the field with the focus takes what edits its text, everything else goes to
  /// the app. What neither takes is the system's: the model has no Full Keyboard Access.
  func key(_ k: Key) async throws {
    if let field = try? focusedField(), let element = field.element {
      let text = Self.content(field)
      switch k {
      case .backspace: return element.hostedChangeText(String(text.dropLast()))
      case .space: return element.hostedChangeText(text + " ")
      case .plus, .equals, .minus: return element.hostedChangeText(text + k.rawValue)
      case .enter:
        if let field = element as? FieldElement, let submit = field.onSubmit { return submit() }
      default: break
      }
    }
    guard try process.app().hostedKey(k.rawValue) else {
      throw ModelDevice.cannot("the app takes no key \(k.rawValue), and the system's part is not here")
    }
  }

  // MARK: Pickers (92, 93)

  /// The stub's dialogs take a command; the app's take what its views would tell their models.
  func pick(date: CivilDate) async throws {
    guard let graph = try (process.app() as? GraphApp)?.graph else {
      return try process.app().hostedCommand("pick \(date)")
    }
    let picker = graph.screen.datePicker
    guard graph.screen.dialog == .date else { throw SideError(.refused, "the date dialog is not open") }
    guard picker.first <= date, date <= picker.last else {
      throw SideError(.refused, "the calendar does not offer the day \(date)")
    }
    picker.pick(date)
  }

  func pick(time: WallTime) async throws {
    guard let graph = try (process.app() as? GraphApp)?.graph else {
      return try process.app().hostedCommand(String(format: "pick %02d:%02d", time.hour, time.minute))
    }
    guard graph.screen.dialog == .clock else { throw SideError(.refused, "the clock dialog is not open") }
    graph.screen.clockPicker.pick(time)
  }
}

/// Fingers on the map or the tape, as the samples of D5.5.
@MainActor
final class ModelDoor: Touch {
  private let id: String
  private let frame: ScreenRect
  private let touch: ModelTouch

  init(id: String, frame: ScreenRect, touch: ModelTouch) {
    self.id = id
    self.frame = frame
    self.touch = touch
  }

  func path(_ fingers: [[TimedPoint]]) async throws {
    let app = try touch.process.app()
    guard id == "time-tape", let graph = (app as? GraphApp)?.graph else { return app.hostedTouch(id, fingers) }
    // What the tape's view would do: it tells its width, and its touches are in its own pt.
    graph.tape.viewChanged(widthPt: frame.width)
    app.hostedTouch(id, fingers.map { $0.map { TimedPoint(x: $0.x - frame.x, y: $0.y - frame.y, ms: $0.ms) } })
  }

  func tap(_ p: ScreenPoint, count: Int, fingers: Int) async throws {
    try await path(ModelTouch.taps(p, count: count, fingers: fingers))
  }

  func pinch(about p: ScreenPoint, scale: Double) async throws {
    try await path(SimulatorTouch.pinch(about: p, scale: scale))
  }

  /// Two fingers on a circle of 60 pt around the point.
  func rotate(about p: ScreenPoint, degrees: Double) async throws {
    try await path(
      [0.0, 180].map { side in
        (0...20).map { i in
          let angle = (side + degrees * Double(i) / 20) * .pi / 180
          return TimedPoint(x: p.x + 60 * cos(angle), y: p.y + 60 * sin(angle), ms: Double(i) * 16)
        }
      })
  }

  /// Two fingers side by side, both moving by `dy`.
  func tilt(about p: ScreenPoint, by dy: Double) async throws {
    try await path(
      [-40.0, 40].map { dx in
        (0...20).map { i in TimedPoint(x: p.x + dx, y: p.y + dy * Double(i) / 20, ms: Double(i) * 16) }
      })
  }

  func type(_ text: String) async throws { try await touch.type(text) }
  func replaceText(with text: String) async throws { try await touch.replaceText(with: text) }
  func key(_ k: Key) async throws { try await touch.key(k) }
  func pick(date: CivilDate) async throws { try await touch.pick(date: date) }
  func pick(time: WallTime) async throws { try await touch.pick(time: time) }
}
