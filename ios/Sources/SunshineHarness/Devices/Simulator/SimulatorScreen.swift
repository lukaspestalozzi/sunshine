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
  var still: Stillness?

  func snapshot() async throws -> [ElementSnapshot] {
    if let still, still.hasReading, let known = still.elements(said: try await side.reading("harness-elements")) {
      return known
    }
    let changes = still?.changes ?? 0
    guard let elements = try await hands.send(HandsCommand("snapshot")).elements, !elements.isEmpty else {
      throw SideError(.broken, "Hands gave no elements")
    }
    var all = Self.snapshots(elements, origin: Self.origin(of: elements, window: origin.with { $0 }))
    let reading: ScreenReading = try await side.reading("harness-elements")
    Self.add(reading, to: &all, scrollers: elements.indices.filter { elements[$0].type == "scroller" })
    if reading.asksForLocation {
      let alert = Self.snapshots(try await alert(seconds: 10))
      let first = all.count
      all += alert.map { e in
        var e = e
        e.children = e.children.map { $0 + first }
        return e
      }
      if !alert.isEmpty { all[0].children.append(first) }
    } else {
      // The system's question is not the app's: nothing says when it comes or goes.
      still?.keep(all, said: reading, since: changes)
    }
    return all
  }

  /// Where the window's corner lies in XCTest's coordinates. For a window beside the screen's corner these are
  /// not always the screen's (iOS 27.2, round 11): the app's window says it in the same snapshot.
  static func origin(of elements: [HandsElement], window: ScreenPoint) -> ScreenPoint {
    guard window != ScreenPoint(x: 0, y: 0), let own = elements.first(where: { $0.type == "window" }),
      own.frame.count == 4
    else { return window }
    return ScreenPoint(x: own.frame[0], y: own.frame[1])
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
    let elements = withKeyboardTurned(elements)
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
      if e.type == "link" { all[e.parent].links.append(.init(text: e.label, frame: all[i].frame)) }
      if !all[e.parent].isShown, e.parent == 0 { all[0].isShown = true }
    }
    for (i, e) in elements.enumerated()
    where ["button", "switch", "link", "text"].contains(e.type) && !e.label.isEmpty { readAlone(i, &all) }
    return all
  }

  /// The keyboard is a window of the system's, and XCTest gives its places on the upright screen also when the
  /// device is turned (iOS 26.5): it then stands at the side, higher than wide, over what is at the top.
  /// `Hands` turns the device to one side only.
  private static func withKeyboardTurned(_ elements: [HandsElement]) -> [HandsElement] {
    guard let app = elements.first, app.frame.count == 4 else { return elements }
    var all = elements
    var turned: Set<Int> = []
    for (i, e) in elements.enumerated() where e.frame.count == 4 {
      let isKeyboard = e.type == "keyboard" || e.identifier == "SystemInputAssistantView"
      guard turned.contains(e.parent) || isKeyboard && e.frame[3] > e.frame[2] else { continue }
      turned.insert(i)
      all[i].frame = [e.frame[1], app.frame[3] - e.frame[0] - e.frame[2], e.frame[3], e.frame[2]]
    }
    return all
  }

  /// XCTest also gives what an element is drawn of. Assistive technology reads the element alone, and a
  /// text of its name that stands in it a second time is not on the screen twice. Its links stay. Where
  /// something is drawn that the name does not have, as `Details` for `Show details`, the screen shows what
  /// is drawn, and the name is only spoken.
  private static func readAlone(_ i: Int, _ all: inout [ElementSnapshot]) {
    let texts = drawing(i, all).filter { all[$0].role == "text" && !all[$0].text.isEmpty }
    if texts.allSatisfy({ all[i].name.contains(all[$0].text) }) {
      for k in texts { all[k].text = "" }
    } else {
      all[i].text = ""
    }
  }

  /// The parts of an element down to those that have an identifier of their own.
  private static func drawing(_ i: Int, _ all: [ElementSnapshot]) -> [Int] {
    all[i].children.filter { all[$0].id.isEmpty }.flatMap { [$0] + drawing($0, all) }
  }

  /// Adds what the app's process says of the same elements: of several with one identifier, to the
  /// nearest one.
  static func add(_ reading: ScreenReading, to all: inout [ElementSnapshot], scrollers: [Int] = []) {
    func distance(_ a: ScreenRect, _ b: ScreenRect) -> Double { abs(a.x - b.x) + abs(a.y - b.y) }
    /// XCTest hangs a link that is a view of its own beside its line, not into it: the link is the line's
    /// alone.
    func hang(_ j: Int, into i: Int) {
      guard j != i, !all[i].children.contains(j) else { return }
      let link = all[j]
      for k in all.indices where all[k].children.contains(j) {
        all[k].children.removeAll { $0 == j }
        all[k].links.removeAll { $0.text == link.name && $0.frame == link.frame }
      }
      all[i].children.append(j)
    }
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
        let own = all.indices.filter {
          all[$0].id.isEmpty && ["button", "link"].contains(all[$0].role) && all[$0].name == link.text
        }
        if let j = own.min(by: { distance(all[$0].frame, link.frame) < distance(all[$1].frame, link.frame) }),
          distance(all[j].frame, link.frame) < 4
        {
          all[j].role = "link"
          // Its text is the line's already.
          all[j].text = ""
          hang(j, into: i)
        }
      }
      // SwiftUI's element for a text that is drawn of several has no type for XCTest, only its name.
      if all[i].role == "group", ["text", "heading"].contains(item.declaredRole), !all[i].name.isEmpty,
        drawing(i, all).contains(where: { all[$0].text == all[i].name })
      {
        all[i].role = "text"
        all[i].text = all[i].name
        // The others hold the element's size and are not seen.
        for k in drawing(i, all) where all[k].role == "text" { all[k].text = "" }
      }
      if item.isHeading, all[i].role == "text" {
        all[i].role = "heading"
      } else if item.isAdjustable, all[i].role == "group" || item.declaredRole == "adjustable" {
        all[i].role = "adjustable control"
      } else if all[i].role == "group" || item.declaredRole == "option" && all[i].role == "button" {
        all[i].role = item.declaredRole.flatMap { declared[$0] } ?? all[i].role
      }
    }
    addGivenWay(reading.givenWay, to: &all)
    // XCTest does not say which field takes what is typed.
    if let frame = reading.focus {
      let fields = all.indices.filter { all[$0].role == "text field" && all[$0].isShown }
      if let i = fields.min(by: { distance(all[$0].frame, frame) < distance(all[$1].frame, frame) }),
        all[i].frame.intersection(frame) != nil
      {
        all[i].hasFocus = true
      }
    }
    // A list that scrolls is XCTest's own element of that kind in the same place: what stands beside it on
    // its page, such as the page's header, does not scroll. Where XCTest has none, it belongs to the
    // smallest element with an identifier that holds it; one without parts, such as the map behind a list,
    // holds none.
    for scroller in reading.scrollers {
      func isThere(_ f: ScreenRect) -> Bool {
        distance(f, scroller.frame) < 3 && abs(f.width - scroller.frame.width) < 2
          && abs(f.height - scroller.frame.height) < 2
      }
      if let i = scrollers.last(where: { isThere(all[$0].frame) && all[$0].scroll == nil }) {
        all[i].scroll = scroll(of: scroller)
        continue
      }
      let around = all.indices.filter { i in
        guard !all[i].id.isEmpty, !all[i].children.isEmpty, let shared = all[i].frame.intersection(scroller.frame)
        else { return false }
        return abs(shared.width - scroller.frame.width) < 2 && abs(shared.height - scroller.frame.height) < 2
      }
      func area(_ i: Int) -> Double { all[i].frame.width * all[i].frame.height }
      // Of two of one size, the inner one, which stands later.
      guard let i = around.reversed().min(by: { area($0) < area($1) }) else { continue }
      all[i].scroll = scroll(of: scroller)
    }
  }

  /// The debug box's lines without room (overview decision 15): not shown, in the box, which is not shown
  /// itself when none has room. A step that asks what is shown does not see them.
  private static func addGivenWay(_ lines: [String], to all: inout [ElementSnapshot]) {
    guard !lines.isEmpty, !all.isEmpty else { return }
    func add(_ e: ElementSnapshot, to parent: Int) {
      all[parent].children.append(all.count)
      all.append(e)
    }
    if !all.contains(where: { $0.id == "debug-box" }) {
      var box = ElementSnapshot()
      (box.id, box.role, box.isShown) = ("debug-box", "group", false)
      add(box, to: 0)
    }
    guard let box = all.firstIndex(where: { $0.id == "debug-box" }) else { return }
    for text in lines {
      var line = ElementSnapshot()
      (line.role, line.text, line.isShown) = ("text", text, false)
      add(line, to: box)
    }
  }

  private static func scroll(of s: ScreenReading.Scroller) -> ElementSnapshot.Scroll {
    .init(
      offset: s.offset, contentHeight: s.contentHeight, visibleHeight: s.visibleHeight, area: s.visible ?? s.frame)
  }
}
