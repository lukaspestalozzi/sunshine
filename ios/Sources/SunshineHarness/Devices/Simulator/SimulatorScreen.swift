import Foundation
import SunshineAgent

/// What the screen shows, read from outside the app: the accessibility tree by Hands, the window
/// from the agent's scene. What XCTest does not give of the tree (headings, custom actions, how far a
/// list is scrolled) comes from UIKit's accessibility in the app's process.
struct SimulatorScreen: Screen {
  let hands: HandsClient
  let side: SimulatorSide
  let simctl: Simctl
  let origin: WindowOrigin

  func snapshot() async throws -> [ElementSnapshot] {
    guard let elements = try await hands.send(HandsCommand("snapshot")).elements, !elements.isEmpty else {
      throw SideError(.broken, "Hands gave no elements")
    }
    var all = Self.snapshots(elements, origin: origin.with { $0 })
    let reading: ScreenReading = try await side.reading("harness-elements")
    Self.add(reading, to: &all)
    if reading.asksForLocation {
      let alert = Self.snapshots(try await alert(seconds: 10))
      let first = all.count
      all += alert.map { e in
        var e = e
        e.children = e.children.map { $0 + first }
        return e
      }
      if !alert.isEmpty { all[0].children.append(first) }
    }
    return all
  }

  /// The system's open alert, which is SpringBoard's; empty when there is none within the time.
  func alert(seconds: Double) async throws -> [HandsElement] {
    var command = HandsCommand("snapshot")
    command.place = "board"
    command.type = "alert"
    command.seconds = seconds
    return try await hands.send(command).elements ?? []
  }

  func window() async throws -> WindowMetrics {
    guard case .texts(let texts) = try await side.harness("harness-window"), texts.count == 7 else {
      throw SideError(.broken, "the harness app gave no window")
    }
    let n = texts.compactMap(Double.init)
    guard n.count == 7 else { throw SideError(.broken, "the harness app's window: \(texts)") }
    return WindowMetrics(width: n[0], height: n[1], top: n[2], bottom: n[3], left: n[4], right: n[5], scale: n[6])
  }

  func screenshot() async throws -> Data {
    let file = FileManager.default.temporaryDirectory.appending(path: "sunshine-\(UUID().uuidString).png")
    defer { try? FileManager.default.removeItem(at: file) }
    try await simctl.run("io", ["screenshot", "--type=png", file.path])
    return try Data(contentsOf: file)
  }

  /// The element types of Hands in the words of STEPS 3.3; the others are groups.
  private static let roles = [
    "application": "window", "button": "button", "switch": "switch", "slider": "slider", "link": "link",
    "text": "text", "image": "image", "field": "text field", "keyboard": "keyboard", "alert": "alert",
    "dialog": "dialog", "wheel": "adjustable control",
  ]

  /// The roles for which iOS has neither a type nor a trait, by the app's own word. Such an element is
  /// a group or, an option, a button to XCTest; anything else keeps what assistive technology reads.
  private static let declared = [
    "choiceGroup": "group of single choices", "page": "page", "dialog": "dialog", "option": "option",
  ]

  /// The tree with the app's own element, the window, first. An element of size 0 is not shown.
  static func snapshots(_ elements: [HandsElement], origin: ScreenPoint = .init(x: 0, y: 0)) -> [ElementSnapshot] {
    var all = elements.map { e in
      var s = ElementSnapshot()
      s.id = e.type == "application" ? "" : e.identifier
      s.role = roles[e.type] ?? "group"
      if e.frame.count == 4 {
        s.frame = ScreenRect(
          x: e.frame[0] - origin.x, y: e.frame[1] - origin.y, width: e.frame[2], height: e.frame[3])
      }
      s.name = e.label
      s.value = e.value
      s.isEnabled = e.enabled
      s.isSelected = e.selected
      s.hasFocus = e.focus
      s.isShown = s.frame.width > 0 && s.frame.height > 0
      switch e.type {
      case "text", "link", "button": s.text = e.label
      case "switch":
        s.text = e.label
        s.isOn = e.value == "1"
      case "field":
        // XCTest gives an empty field its placeholder as the value.
        s.text = e.value.isEmpty ? e.placeholder : e.value
        if e.value == e.placeholder { s.value = "" }
      default: break
      }
      return s
    }
    for (i, e) in elements.enumerated() where elements.indices.contains(e.parent) {
      all[e.parent].children.append(i)
      // XCTest also gives what a control is drawn of. Assistive technology reads the control alone.
      let around = elements[e.parent]
      if e.identifier.isEmpty, e.type == "text", e.label == around.label,
        ["button", "switch", "link"].contains(around.type)
      {
        all[i].text = ""
      }
      if e.type == "link" { all[e.parent].links.append(.init(text: e.label, frame: all[i].frame)) }
      if !all[e.parent].isShown, e.parent == 0 { all[0].isShown = true }
    }
    return all
  }

  /// Adds what the app's process says of the same elements: of several with one identifier, to the
  /// nearest one.
  static func add(_ reading: ScreenReading, to all: inout [ElementSnapshot]) {
    func distance(_ a: ScreenRect, _ b: ScreenRect) -> Double { abs(a.x - b.x) + abs(a.y - b.y) }
    for item in reading.items {
      let same = all.indices.filter { all[$0].id == item.id }
      guard let i = same.min(by: { distance(all[$0].frame, item.frame) < distance(all[$1].frame, item.frame) }) else {
        continue
      }
      all[i].actions = item.actions
      all[i].lines = item.lines
      all[i].stops = item.stops
      // Those that XCTest has already given to the element itself stay.
      for link in item.links where !all[i].links.contains(where: { $0.text == link.text }) {
        all[i].links.append(.init(text: link.text, frame: link.frame))
        let own = all.indices.filter { all[$0].id.isEmpty && all[$0].role == "button" && all[$0].name == link.text }
        if let j = own.min(by: { distance(all[$0].frame, link.frame) < distance(all[$1].frame, link.frame) }),
          distance(all[j].frame, link.frame) < 4
        {
          all[j].role = "link"
        }
      }
      if item.isHeading, all[i].role == "text" {
        all[i].role = "heading"
      } else if item.isAdjustable, all[i].role == "group" || item.declaredRole == "adjustable" {
        all[i].role = "adjustable control"
      } else if all[i].role == "group" || item.declaredRole == "option" && all[i].role == "button" {
        all[i].role = item.declaredRole.flatMap { declared[$0] } ?? all[i].role
      }
    }
    // A list that scrolls belongs to the smallest element with an identifier that holds it.
    for scroller in reading.scrollers {
      let around = all.indices.filter { i in
        guard !all[i].id.isEmpty, let shared = all[i].frame.intersection(scroller.frame) else { return false }
        return abs(shared.width - scroller.frame.width) < 2 && abs(shared.height - scroller.frame.height) < 2
      }
      func area(_ i: Int) -> Double { all[i].frame.width * all[i].frame.height }
      // Of two of one size, the inner one, which stands later.
      guard let i = around.reversed().min(by: { area($0) < area($1) }) else { continue }
      all[i].scroll = .init(
        offset: scroller.offset, contentHeight: scroller.contentHeight, visibleHeight: scroller.visibleHeight,
        area: scroller.visible ?? scroller.frame)
    }
  }
}
