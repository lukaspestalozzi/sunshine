import SunshineAgent
import SunshineCore

// What the element and accessibility checks (STEPS 6.10 and 6.15) find on the screen beyond an
// element and its text: links, lines, controls, dialogs and what lies over an element. Package 11.
// Trust-critical (QA-8).

/// A screen that does not know where every element stands: the model, whose lists of rows are no
/// app's layout (design D6.4).
protocol PlacedScreen: Screen {
  /// The indices in the snapshot of the elements whose bounds are the app's own.
  @MainActor func placed() throws -> Set<Int>
}

extension Snapshot {
  /// The element that a target names, or the link that has the text: XCTest gives a link inside a line
  /// as an element, the model with its line.
  func elementOrLink(_ target: Target) throws -> (element: Int, link: ElementSnapshot.Link?) {
    if case .text(let text) = target, try find(target) == nil {
      let links = elements.indices.filter(isShown).flatMap { i in
        elements[i].links.filter { isSameText($0.text, text) }.map { (i, $0) }
      }
      guard links.count <= 1 else { throw StepError("the link \(target) is there \(links.count) times") }
      if let (i, link) = links.first { return (i, link) }
    }
    return (try element(target), nil)
  }

  /// The element itself, or the only one inside it that has the property: an entry of a page may hold
  /// its switch or its field.
  func operated(_ target: Target, _ what: String, where has: (ElementSnapshot) -> Bool) throws -> ElementSnapshot {
    let i = try element(target)
    if has(elements[i]) { return elements[i] }
    let inside = elements.indices.filter { $0 != i && isInside($0, i) && isShown($0) && has(elements[$0]) }
    guard let only = inside.first, inside.count == 1 else { throw StepError("\(target) \(what)") }
    return elements[only]
  }

  // MARK: Lines (104)

  /// The lines of an element's own text and then of what it holds, each with its white space as 3.4
  /// writes it.
  func lines(of i: Int) -> [String] {
    let e = elements[i]
    guard e.isShown else { return [] }
    let own = (e.lines.isEmpty ? [e.text] : e.lines).map(Self.trimmed).filter { !$0.isEmpty }
    let inner = e.children.flatMap(lines)
    // An element that says the lines of its children says them once.
    return own == inner ? own : own + inner
  }

  static func trimmed(_ s: String) -> String { s.split(whereSeparator: \.isWhitespace).joined(separator: " ") }

  // MARK: In full view (101)

  /// Why not all of an element can be seen; nil: it can. `placed`: the elements whose bounds are known,
  /// nil for all.
  func hiddenPart(of i: Int, placed: Set<Int>?) -> String? {
    let isPlaced = placed?.contains(i) ?? true
    let frame = elements[i].frame
    let page = sequence(first: i, next: { parent(of: $0) }).first { elements[$0].role == "page" }
    // The rows in which the model lists the map screen stand nowhere on a real one; those of a page
    // scroll as the page does.
    if isPlaced || page.map({ elements[$0].id != "map-screen" }) ?? false {
      guard frame.width > 0, frame.height > 0 else { return "it has no size" }
      if let window = elements.first?.frame, !window.holds(frame) { return "it reaches out of the window" }
      var at = scroller(of: i)
      while let s = at {
        guard let area = visibleArea(of: s), area.holds(frame) else {
          return "it is not all in the visible part of the list around it"
        }
        at = scroller(of: s)
      }
    }
    if !elements[i].isUncovered { return "another element covers it" }
    if elements.indices.contains(where: { covers($0, i, placed: placed) }) {
      for e in elements where e.role == "keyboard" || e.id.contains("System") || e.role == "window" || e.id == elements[i].id {
        print("probe  \(e.role) #\(e.id) \(e.name) \(e.frame) children \(e.children.count)")
      }
    }
    return elements.indices.first { covers($0, i, placed: placed) }.map {
      "\(elements[$0].id.isEmpty ? "a \(elements[$0].role)" : "#\(elements[$0].id)") lies over it"
    }
  }

  /// Whether an element lies over another one. A later one is drawn on top; one that holds the other,
  /// or lies in it, does not cover it, nor does a label that stands on a control, nor the part of a list's
  /// content that has scrolled out of the list.
  private func covers(_ over: Int, _ i: Int, placed: Set<Int>?) -> Bool {
    guard over > i, isShown(over), !isInside(over, i), !isInside(i, over) else { return false }
    let e = elements[over]
    if e.role == "dialog" || e.role == "alert" { return true }
    guard placed?.contains(over) ?? true, !Self.layers.contains(e.id) else { return false }
    // A group without a test id is the toolkit's own and draws nothing.
    if e.id.isEmpty, ["group", "text", "image", "window"].contains(e.role) { return false }
    let isLabel = ["text", "image"].contains(e.role) && elements[i].frame.holds(e.frame)
    guard !isLabel, let drawn = inView(e.touchFrame ?? e.frame, of: over) else { return false }
    return overlap(drawn, elements[i].frame)
  }

  /// What the lists around an element leave to see of a part of it; nil: nothing.
  func inView(_ part: ScreenRect, of i: Int) -> ScreenRect? {
    var visible: ScreenRect? = part
    var at = scroller(of: i)
    while let s = at {
      visible = visibleArea(of: s).flatMap { visible?.intersection($0) }
      at = scroller(of: s)
    }
    return visible
  }

  private static let layers: Set<String> = [
    "map", "overlay-layer", "crosshair", "sun-line", "sun-symbol", "position-dot", "position-accuracy",
  ]
  private func overlap(_ a: ScreenRect, _ b: ScreenRect) -> Bool {
    a.intersection(b).map { $0.width > 0.5 && $0.height > 0.5 } ?? false
  }
  private var keyboard: Int? { elements.firstIndex { $0.role == "keyboard" && $0.isShown } }
  private func isInside(_ i: Int, _ outer: Int?) -> Bool { outer.map { isInside(i, $0) } ?? false }

  // MARK: Controls (120)

  private static let controls: Set<String> = [
    "button", "link", "switch", "slider", "text field", "adjustable control", "option",
  ]

  /// Every control that is none of the targets and lies in none. The map reacts to a tap too (VIEW-7).
  func controls(otherThan targets: [Target]) throws -> [String] {
    let allowed = try targets.compactMap { try find($0) }
    return elements.indices.flatMap { i -> [String] in
      let e = elements[i]
      guard isShown(i), !isInside(i, keyboard), !allowed.contains(where: { isInside(i, $0) }) else { return [] }
      let name = e.id.isEmpty ? "`\(e.name.isEmpty ? visibleText(i) : e.name)`" : "#\(e.id)"
      if Self.controls.contains(e.role) || e.id == "map" { return ["the \(e.role) \(name)"] }
      // A link that is an element of its own is found by its role.
      let ofItsOwn = e.children.filter { elements[$0].role == "link" }.map { elements[$0].text }
      return e.links.filter { !ofItsOwn.contains($0.text) }.map { "the link `\($0.text)` in \(name)" }
    }
  }

  // MARK: Dialogs (114 to 118)

  /// The open dialogs of the app and of the system.
  var dialogs: [Int] {
    elements.indices.filter { i in
      let e = elements[i]
      return isShown(i) && (e.role == "dialog" || e.role == "alert" || e.id.hasSuffix("-dialog"))
    }
  }

  /// What the single-choice dialog shows: its title, and its options with whether each is marked.
  func choices(in dialog: Int) -> (title: String, options: [(text: String, isMarked: Bool)]) {
    let options = elements.indices.filter { elements[$0].role == "option" && isShown($0) && isInside($0, dialog) }
    let operated = elements.indices.filter { isInside($0, dialog) && Self.controls.contains(elements[$0].role) }
    // Everything else that is written there: a dialog with more than its title has no such title.
    let title = elements.indices.filter { i in
      isInside(i, dialog) && isShown(i) && !operated.contains { isInside(i, $0) }
    }
    .map { Self.trimmed(elements[$0].text) }.filter { !$0.isEmpty }
    return (title.joined(separator: " "), options.map { (visibleText($0), elements[$0].isSelected) })
  }

  /// The numbers that a picker's wheels show in a dialog, from left to right. The screens without
  /// wheels, the model's and the stub's, give none.
  func wheels(in dialog: Int) -> [String] {
    elements.indices.filter { i in
      elements[i].role == "adjustable control" && elements[i].id.isEmpty && isInside(i, dialog) && isShown(i)
    }
    .sorted { elements[$0].frame.x < elements[$1].frame.x }.map { elements[$0].value }
  }

  /// The days that a calendar in a dialog marks, by their labels.
  func markedDays(in dialog: Int) -> [String] {
    elements.indices.filter { i in
      let e = elements[i]
      return e.isSelected && e.id.isEmpty && isInside(i, dialog) && isShown(i) && e.name.contains(/\d/)
    }
    .map { elements[$0].name }
  }

  /// Whether a dialog offers the two halves of a 12-hour clock.
  func offersHalves(in dialog: Int) -> Bool {
    elements.indices.contains { i in
      let e = elements[i]
      return isInside(i, dialog) && isShown(i) && [e.text, e.name, e.value].contains { $0.contains(/\b[AP]\.?M\b/) }
    }
  }
}

extension ScreenRect {
  /// Whether the other one lies inside, within the ±0.5 pt of STEPS 3.8.
  func holds(_ o: ScreenRect, within t: Double = 0.5) -> Bool {
    o.x >= x - t && o.y >= y - t && o.maxX <= maxX + t && o.maxY <= maxY + t
  }
}

extension World {
  /// What the app's date or clock dialog stands at: on the simulator what the system's own picker in it
  /// says, by which it draws itself, and which must agree with the app's; on the model, which has no picker,
  /// the texts that `ElementsA11yHandlers` gives.
  func picker(_ dialog: String) async throws -> (index: Int, snapshot: Snapshot, texts: [String]) {
    let snapshot = try await Snapshot(of: self)
    guard let index = try snapshot.find(.id(dialog)) else { throw StepError("#\(dialog) is not open") }
    guard case .texts(let texts) = try await device.side.read(.other(name: "picker", values: [dialog])) else {
      throw StepError("#\(dialog) does not say what it stands at")
    }
    guard !device.kind.isModel else { return (index, snapshot, texts) }
    guard case .texts(let drawn) = try await device.side.read(.other(name: "harness-picker", values: [dialog])) else {
      throw StepError("#\(dialog) shows no picker of the system")
    }
    guard drawn == texts else { throw StepError("the picker of #\(dialog) shows \(drawn), the app says \(texts)") }
    return (index, snapshot, drawn)
  }

  /// Steps 110 and 264: the rows of the table are the entries `<id>-1` onwards and no others.
  func checkEntries(_ id: String, _ table: [[String]]) async throws {
    let snapshot = try await Snapshot(of: self)
    func text(_ id: String) throws -> String? { try snapshot.find(.id(id)).map(snapshot.visibleText) }
    guard let header = table.first else { throw StepError("the step has no table") }
    let expected = Array(table.dropFirst())
    var found: [[String]] = []
    while try text("\(id)-\(found.count + 1)") != nil {
      let (entry, wanted) = ("\(id)-\(found.count + 1)", found.count < expected.count ? expected[found.count] : [])
      found.append(
        try header.enumerated().map { column, part in
          if let written = try text("\(entry)-\(part)") { return written }
          // An empty cell says that the entry has nothing there: the part may be missing then, and only then.
          guard column >= wanted.count || wanted[column].isEmpty else {
            throw StepError("#\(entry)-\(part) is not on the screen, `\(wanted[column])` is expected")
          }
          return ""
        })
    }
    let isSame = found.count == expected.count && zip(found, expected).allSatisfy { zip($0, $1).allSatisfy(isSameText) }
    guard isSame else {
      let rows = found.map { $0.joined(separator: " | ") }
      throw StepError("found \(found.count) entries: \(rows.isEmpty ? "none" : rows.joined(separator: "; "))")
    }
  }
}
