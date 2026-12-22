import Foundation
import SunshineAgent
import SunshineCore

/// Fingers on the model: a point reaches the element that lies there on top, as a hit test does. An
/// open dialog takes every touch. The map and the tape get the paths as they are (D5.5); every other
/// element gets what the finger means to it. Pinches, keys and pickers are in
/// `ModelGesturesControls.swift`.
@MainActor
final class ModelTouch: Touch {
  let process: ModelProcess
  let screen: ModelScreen
  /// The elements that recognise their own gestures.
  static let doors: Set<String> = ["map", "time-tape"]
  static let controls: Set<String> = [
    "button", "switch", "slider", "adjustable control", "link", "text field", "option",
  ]

  init(process: ModelProcess, screen: ModelScreen) {
    self.process = process
    self.screen = screen
  }

  /// The elements under a point, the one on top first, each followed by those around it.
  func hit(_ p: ScreenPoint) throws -> [ModelScreen.Placed] {
    let all = try screen.read()
    var parents: [Int: Int] = [:]
    for (i, e) in all.enumerated() { for child in e.snapshot.children { parents[child] = i } }
    func path(_ i: Int) -> [Int] { Array(sequence(first: i, next: { parents[$0] })) }
    let dialog = all.indices.last { all[$0].snapshot.role == "dialog" && all[$0].snapshot.isShown }
    let on = all.indices.filter { i in
      let s = all[i].snapshot
      return s.isShown && (s.touchFrame ?? s.frame).contains(p) && dialog.map { path(i).contains($0) } ?? true
    }
    // What is drawn later lies on top; of two in one another, the inner one.
    guard let top = on.last else { return [] }
    return path(top).map { all[$0] }
  }

  func tap(_ p: ScreenPoint, count: Int, fingers: Int) async throws {
    let hit = try hit(p)
    guard !hit.isEmpty else {
      try process.app().hostedTapOutsideDialog()
      return
    }
    for placed in hit {
      guard let element = placed.element else { continue }
      if let link = placed.snapshot.links.first(where: { $0.frame.contains(p) }) {
        return element.hostedOpenLink(link.text)
      }
      if Self.doors.contains(placed.snapshot.id) {
        return try await door(over: placed.snapshot).tap(p, count: count, fingers: fingers)
      }
      if Self.controls.contains(placed.snapshot.role) {
        // A disabled control takes the touch and does nothing.
        if placed.snapshot.isEnabled { for _ in 0..<count { element.hostedActivate() } }
        return
      }
    }
  }

  private func door(over s: ElementSnapshot) -> ModelDoor { ModelDoor(id: s.id, frame: s.frame, touch: self) }

  /// One path per finger and tap: 50 ms down, 100 ms between two taps.
  static func taps(_ p: ScreenPoint, count: Int, fingers: Int) -> [[TimedPoint]] {
    (0..<count).flatMap { tap in
      (0..<fingers).map { finger in
        let x = p.x + Double(finger) * 60 - Double(fingers - 1) * 30
        let start = Double(tap) * 150
        return [TimedPoint(x: x, y: p.y, ms: start), TimedPoint(x: x, y: p.y, ms: start + 50)]
      }
    }
  }

  func path(_ fingers: [[TimedPoint]]) async throws {
    guard let first = fingers.first?.first, let last = fingers.first?.last else { return }
    let dy = last.y - first.y
    let hit = try hit(ScreenPoint(x: first.x, y: first.y))
    if try swipes(fingers[0], over: hit) { return }
    for placed in hit {
      let s = placed.snapshot
      if Self.doors.contains(s.id) { return try await door(over: s).path(fingers) }
      // A finger that goes up or down scrolls the page under it, also from a slider.
      if s.role == "slider", s.stops.count > 1, abs(last.x - first.x) >= abs(dy), let element = placed.element {
        let share = (last.x - s.frame.x) / s.frame.width
        let stop = min(max(Int((share * Double(s.stops.count - 1)).rounded()), 0), s.stops.count - 1)
        return element.hostedMoveSlider(to: stop, letGo: true)
      }
      if s.scroll != nil { return screen.scroll(s, by: -dy) }
    }
  }

  func type(_ text: String) async throws {
    for c in text {
      let field = try focusedField()
      field.element?.hostedChangeText(Self.content(field) + String(c))
      // Each character is a change of its own (step 84).
      await Task.yield()
    }
  }

  func replaceText(with text: String) async throws { try focusedField().element?.hostedChangeText(text) }

  func focusedField() throws -> ModelScreen.Placed {
    guard let field = try screen.read().first(where: { $0.snapshot.hasFocus && $0.snapshot.role == "text field" })
    else {
      throw SideError(.refused, "no text field has the focus")
    }
    return field
  }

  /// A field's own text is its accessible value; its visible text may be the placeholder.
  static func content(_ field: ModelScreen.Placed) -> String { field.snapshot.value }
}
