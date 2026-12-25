import Foundation
import SunshineAgent

// What the layout checks of STEPS 6.11 measure: bounds, distances, the floating elements of VIEW-10
// and the two layouts of VIEW-11. Package 12. Trust-critical (QA-8).

/// The tolerance of STEPS 3.8 for sizes, distances and edges.
let edgeTolerance = 0.5

extension ScreenRect {
  /// How far apart two rectangles are; 0 when they touch or overlap.
  func distance(to o: ScreenRect) -> Double {
    hypot(max(0, o.x - maxX, x - o.maxX), max(0, o.y - maxY, y - o.maxY))
  }
  /// Whether they share more than their edges, within the ±0.5 pt.
  func overlaps(_ o: ScreenRect) -> Bool {
    intersection(o).map { $0.width > edgeTolerance && $0.height > edgeTolerance } ?? false
  }
  /// Whether they are at least so far apart, within the ±0.5 pt.
  func isApart(_ o: ScreenRect, atLeast n: Double) -> Bool {
    !overlaps(o) && distance(to: o) >= n - edgeTolerance
  }
  func inset(by n: Double) -> ScreenRect {
    ScreenRect(x: x + n, y: y + n, width: width - 2 * n, height: height - 2 * n)
  }
  func union(_ o: ScreenRect) -> ScreenRect {
    let (left, top) = (min(x, o.x), min(y, o.y))
    return ScreenRect(x: left, y: top, width: max(maxX, o.maxX) - left, height: max(maxY, o.maxY) - top)
  }
  var written: String { "(\(Layout.short(x)), \(Layout.short(y)), \(Layout.short(width)) × \(Layout.short(height)))" }
}

/// `{side}`.
enum LayoutSide: String {
  case above, below
  case left = "left of"
  case right = "right of"

  /// The gap between two rectangles where the first lies on this side of the second; negative when it
  /// does not lie there entirely.
  func gap(_ a: ScreenRect, _ b: ScreenRect) -> Double {
    switch self {
    case .above: b.y - a.maxY
    case .below: a.y - b.maxY
    case .left: b.x - a.maxX
    case .right: a.x - b.maxX
    }
  }
}

/// A snapshot whose bounds are judged. On the model only the elements that the app's own layout places
/// have bounds; a step that needs others is for the simulator (design D6.4).
struct Layout {
  let snapshot: Snapshot
  /// The indices of the elements whose bounds are known; nil: all of them.
  let placed: Set<Int>?

  /// STEPS 6.11's floating elements; the slowed notice is the website's.
  static let floating = [
    "coordinates-label", "settings-button", "location-button", "attribution-button", "overlay-toggle",
    "overlay-status-card", "attribution", "first-run-hint", "debug-box", "sun-panel", "offline-notice",
    "slowed-notice",
  ]

  @MainActor
  init(of world: World) async throws {
    placed = try (world.device.screen as? any PlacedScreen)?.placed()
    snapshot = try await Snapshot(of: world)
  }

  init(_ snapshot: Snapshot, placed: Set<Int>? = nil) {
    self.snapshot = snapshot
    self.placed = placed
  }

  static func short(_ n: Double) -> String {
    let n = (n * 100).rounded() / 100
    return n == n.rounded() ? "\(Int(n))" : "\(n)"
  }

  // MARK: Bounds

  private func known(_ i: Int) throws -> ElementSnapshot {
    guard placed?.contains(i) ?? true else {
      let e = snapshot.elements[i]
      throw ModelDevice.cannot("the bounds of \(e.id.isEmpty ? "a \(e.role)" : "#\(e.id)"), which its screen lays out")
    }
    return snapshot.elements[i]
  }

  func bounds(_ i: Int) throws -> ScreenRect { try known(i).frame }
  func bounds(_ target: Target) throws -> ScreenRect {
    let (i, link) = try snapshot.elementOrLink(target)
    let own = try bounds(i)
    return link?.frame ?? own
  }
  /// The area that takes a touch: the bounds, unless the device says a larger one.
  func touch(_ i: Int) throws -> ScreenRect {
    let e = try known(i)
    return e.touchFrame.map { e.frame.union($0) } ?? e.frame
  }
  func touch(_ target: Target) throws -> ScreenRect {
    let (i, link) = try snapshot.elementOrLink(target)
    let own = try touch(i)
    return link?.frame ?? own
  }

  // MARK: The map screen (128 to 131)

  struct Floating {
    var id: String
    var index: Int
    var frame: ScreenRect
    var touch: ScreenRect
  }

  /// The floating elements that are shown. A check of none proves nothing.
  func floating() throws -> [Floating] {
    let all = try Self.floating.compactMap { id in
      try snapshot.find(.id(id)).map { Floating(id: id, index: $0, frame: try bounds($0), touch: try touch($0)) }
    }
    guard !all.isEmpty else { throw StepError("no floating element is on the screen") }
    return all
  }

  func crosshair() throws -> ScreenRect { try bounds(.id("crosshair")) }
  func window() throws -> ScreenRect { try bounds(0) }

  /// Why the layout is not the compact one; nil: it is.
  func notCompact() throws -> String? {
    let (panel, window, box) = (try bounds(.id("sun-panel")), try window(), try crosshair())
    guard abs(panel.maxY - window.maxY) <= edgeTolerance else {
      return "#sun-panel ends at \(Self.short(panel.maxY)) pt, the window at \(Self.short(window.maxY)) pt"
    }
    for id in ["coordinates-label", "overlay-toggle"]
    where try LayoutSide.above.gap(bounds(.id(id)), box) < -edgeTolerance {
      return "#\(id) does not lie above the crosshair's box"
    }
    return nil
  }

  /// Why the layout is not the wide one; nil: it is.
  func notWide() throws -> String? {
    let box = try crosshair()
    var sides = (left: 0, right: 0)
    for e in try floating() {
      if LayoutSide.left.gap(e.frame, box) >= -edgeTolerance {
        sides.left += 1
      } else if LayoutSide.right.gap(e.frame, box) >= -edgeTolerance {
        sides.right += 1
      } else {
        return "#\(e.id) lies neither left nor right of the crosshair's box"
      }
    }
    if sides.left == 0 { return "no floating element lies left of the crosshair's box" }
    return sides.right == 0 ? "no floating element lies right of the crosshair's box" : nil
  }

  /// Step 129: the first pair that is too near.
  func tooNear(_ n: Double) throws -> String? {
    let all = try floating()
    for (k, a) in all.enumerated() {
      for b in all[(k + 1)...] where !snapshot.isInside(a.index, b.index) && !snapshot.isInside(b.index, a.index) {
        if a.frame.overlaps(b.frame) { return "#\(a.id) and #\(b.id) overlap" }
        if !a.frame.isApart(b.frame, atLeast: n) {
          return "#\(a.id) and #\(b.id) are \(Self.short(a.frame.distance(to: b.frame))) pt apart"
        }
        if a.touch.overlaps(b.touch) { return "the touch targets of #\(a.id) and #\(b.id) overlap" }
      }
    }
    return nil
  }

  /// Step 130: the first floating element that is not inside the safe area.
  func outsideSafeArea(_ window: WindowMetrics, margin n: Double) throws -> String? {
    let safe = ScreenRect(
      x: window.left, y: window.top, width: window.width - window.left - window.right,
      height: window.height - window.top - window.bottom)
    let isDocked = try snapshot.find(.id("sun-panel")) != nil && notCompact() == nil
    for e in try floating() {
      // The docked panel counts by the bounds of its content (VIEW-11).
      let isPanel = isDocked && e.id == "sun-panel"
      let content = isPanel ? try self.content(of: e.index) : []
      for frame in content.isEmpty ? [e.frame] : content where !safe.inset(by: n).holds(frame) {
        return
          "#\(e.id)\(isPanel ? "'s content" : "") at \(frame.written) is not \(Self.short(n)) pt inside \(safe.written)"
      }
      if !isPanel, !safe.holds(e.touch) {
        return "the touch target of #\(e.id) at \(e.touch.written) leaves the safe area"
      }
    }
    return nil
  }

  /// The visible parts of what an element holds: of its innermost parts, which draw something.
  private func content(of i: Int) throws -> [ScreenRect] {
    try snapshot.elements.indices.filter { k in
      let e = snapshot.elements[k]
      let isGroundOnly = e.role == "group" && e.id.isEmpty
      return k != i && e.children.isEmpty && !isGroundOnly && snapshot.isInside(k, i) && snapshot.isShown(k)
    }
    .compactMap { k in snapshot.inView(try bounds(k), of: k) }
  }

  // MARK: Scrolling (133, 134, 250)

  /// The list that an element is or holds; nil: its content fits.
  func list(_ target: Target) throws -> ElementSnapshot.Scroll? {
    let i = try snapshot.element(target)
    let own = snapshot.elements[i].scroll != nil ? i : nil
    let list =
      own ?? snapshot.elements.indices.first { snapshot.isInside($0, i) && snapshot.elements[$0].scroll != nil }
    return list.flatMap { snapshot.elements[$0].scroll }
  }

  /// The first part of an element that is taller than its room: it reaches out of the element above or below
  /// (133). nil: none does.
  func cutOff(in target: Target) throws -> String? {
    let i = try snapshot.element(target)
    let room = try bounds(i)
    let parts = snapshot.elements.indices.filter { k in
      k != i && snapshot.isInside(k, i) && snapshot.isShown(k) && placed?.contains(k) ?? true
    }
    return parts.first { k in
      let frame = snapshot.elements[k].frame
      return frame.y < room.y - edgeTolerance || frame.maxY > room.maxY + edgeTolerance
    }
    .map { k in
      let e = snapshot.elements[k]
      return "\(e.id.isEmpty ? "a \(e.role)" : "#\(e.id)") at \(e.frame.written) reaches out of \(room.written)"
    }
  }

  /// How far down the content of an element stands within it, by its order; what a scroll changes. The
  /// toolkit's own groups are no content: XCTest gives a list's scroll bars as such, without an id or a text.
  /// Nor is what is not shown: a line of the debug box that has no room stands nowhere, and a drag that also
  /// moves the map gives it room, because the attribution card closes.
  func parts(of i: Int) -> [(name: String, y: Double)] {
    let elements = snapshot.elements
    return elements.indices.compactMap { k in
      let e = elements[k]
      let isGroundOnly = e.role == "group" && e.id.isEmpty && e.text.isEmpty
      guard k != i, !isGroundOnly, snapshot.isInside(k, i), snapshot.isShown(k) else { return nil }
      let name = e.id.isEmpty ? e.text.isEmpty ? "a \(e.role)" : "`\(e.text)`" : "#\(e.id)"
      return (name, e.frame.y - elements[i].frame.y)
    }
  }
}

extension World {
  /// What of an element's content a finger moves, and how far; nil: nothing. It drags up and then down again,
  /// so that a list at its end moves too and stands where it stood.
  func movedByDrag(_ target: Target) async throws -> String? {
    var layout = try await Layout(of: self)
    // The drag may also move the map, and the snapshot after it then has other elements before this one.
    var i = try layout.snapshot.element(target)
    guard let area = layout.snapshot.elements[i].frame.intersection(layout.snapshot.elements[0].frame) else {
      throw StepError("\(target) is outside the window")
    }
    let length = min(area.height * 0.4, 120)
    let x = layout.snapshot.freeX(y: area.centre.y, in: area) ?? area.centre.x
    var moved: String?
    for direction in [-1.0, 1.0] {
      let before = (try layout.list(target)?.offset, layout.parts(of: i))
      let from = ScreenPoint(x: x, y: area.centre.y - direction * length / 2)
      let to = ScreenPoint(x: x, y: from.y + direction * length)
      try await device.touch.path([Finger.drag(from: from, to: to)])
      try await settle()
      layout = try await Layout(of: self)
      guard let now = try layout.snapshot.find(target) else { throw StepError("\(target) is not there after a drag") }
      i = now
      let after = (try layout.list(target)?.offset, layout.parts(of: i))
      if let a = before.0, let b = after.0 {
        if abs(a - b) > edgeTolerance { moved = moved ?? "the list from \(a) to \(b)" }
      } else {
        // Where a part has come or gone, those that are still there say it.
        let pairs =
          before.1.count == after.1.count
          ? Array(zip(before.1, after.1))
          : before.1.compactMap { a in after.1.first { $0.name == a.name }.map { (a, $0) } }
        if let (a, b) = pairs.first(where: { abs($0.0.y - $0.1.y) > edgeTolerance }) {
          moved = moved ?? "\(a.name) from \(a.y) to \(b.y)"
        }
      }
    }
    return moved
  }
}
