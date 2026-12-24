import SunshineAgent
import SunshineCore

// How a user operates the controls of STEPS 6.9 beyond a tap: focus, sliders, pickers and lists.
// Package 10. Trust-critical (QA-8).

extension Snapshot {
  /// The middle of the widest strip of the window beside a dialog; nil when it fills the window.
  static func place(outside dialog: ScreenRect, in window: WindowMetrics) -> ScreenPoint? {
    let (top, bottom) = (window.top, window.height - window.bottom)
    let (left, right) = (window.left, window.width - window.right)
    let strips = [
      ScreenRect(x: left, y: top, width: right - left, height: dialog.y - top),
      ScreenRect(x: left, y: dialog.maxY, width: right - left, height: bottom - dialog.maxY),
      ScreenRect(x: left, y: top, width: dialog.x - left, height: bottom - top),
      ScreenRect(x: dialog.maxX, y: top, width: right - dialog.maxX, height: bottom - top),
    ]
    let widest = strips.max { min($0.width, $0.height) < min($1.width, $1.height) }
    return widest.flatMap { min($0.width, $0.height) >= 8 ? $0.centre : nil }
  }

  /// The test id of the entry of the Settings page that begins with a label (step 97). An entry's
  /// visible text is its label and its value (STEPS 10.1).
  func settingsEntry(_ label: String) throws -> String {
    let page = try element(.id("settings-page"))
    let parts = elements.indices.filter { i in
      let e = elements[i]
      return i != page && isInside(i, page) && isShown(i) && !e.id.isEmpty && e.role != "heading"
    }
    let texts = parts.map { i in (i, visibleText(i).isEmpty ? elements[i].name : visibleText(i)) }
    var entries = texts.filter { i, text in
      elements[i].lines.first == label || text == label || text.hasPrefix("\(label), ")
    }.map(\.0)
    // One line of text does not say where the label ends.
    if entries.isEmpty { entries = texts.filter { $0.1.hasPrefix("\(label) ") }.map(\.0) }
    // The outer ones: a part of an entry is none.
    let outer = entries.filter { i in !entries.contains { $0 != i && isInside(i, $0) } }
    guard let entry = outer.first else { throw StepError("the Settings page has no entry `\(label)`") }
    guard outer.count == 1 else {
      throw StepError("the entries \(outer.map { "#\(elements[$0].id)" }) begin with `\(label)`")
    }
    return elements[entry].id
  }

  /// The part of a scrolling element that is in the window: between its bars.
  func visibleArea(of scroller: Int) -> ScreenRect? {
    var area: ScreenRect? = elements[scroller].scroll?.area ?? elements[scroller].frame
    if let height = elements[scroller].scroll?.visibleHeight, let a = area, height < a.height {
      area?.height = height
    }
    if let window = elements.first?.frame { area = area?.intersection(window) }
    return area
  }

  /// The list that an earlier snapshot had at `i`: the element there, or the one that scrolls in the same
  /// place, where XCTest gives the elements in another order than before.
  func list(at i: Int, of before: Snapshot) -> Int? {
    guard i < before.elements.count else { return nil }
    let old = before.elements[i]
    if i < elements.count, elements[i].id == old.id, elements[i].scroll != nil { return i }
    guard let place = old.scroll?.area else { return nil }
    return elements.indices.first { j in
      guard let area = elements[j].scroll?.area else { return false }
      return abs(area.x - place.x) < 2 && abs(area.y - place.y) < 2 && abs(area.width - place.width) < 2
        && abs(area.height - place.height) < 2
    }
  }

  /// What scrolls, for a message.
  var scrolling: String {
    let all = elements.filter { $0.scroll != nil }.map { e in
      let a = e.scroll?.area ?? e.frame
      return "\(e.id.isEmpty ? "a list" : "#\(e.id)") at (\(Int(a.x)), \(Int(a.y)), \(Int(a.width)) × \(Int(a.height)))"
    }
    return all.isEmpty ? "nothing scrolls" : "there scrolls \(all.joined(separator: ", "))"
  }

  /// The list that a step means with an element: it itself, one inside it, or the one around it.
  func scroller(meantBy i: Int) -> Int? {
    if elements[i].scroll != nil { return i }
    return elements.indices.first { $0 != i && isInside($0, i) && elements[$0].scroll != nil } ?? scroller(of: i)
  }

  /// How far a list must scroll towards its end to show an element with the least movement: 0 when all
  /// of it is in view, or as much of it as finds room.
  func distance(toShow i: Int, in area: ScreenRect) -> Double {
    let frame = elements[i].frame
    let above = area.y - frame.y
    let below = frame.maxY - area.maxY
    if above > 0.5, below > 0.5 { return 0 }
    if above > 0.5 { return -min(above, max(-below, 0)) }
    if below > 0.5 { return min(below, max(-above, 0)) }
    return 0
  }

  /// A place on a line across a list where a finger holds nothing that moves by itself; nil: a slider takes
  /// the whole line.
  func freeX(y: Double, in area: ScreenRect) -> Double? {
    let holding: Set = ["slider", "adjustable control", "text field"]
    let isFree = { (x: Double) in
      !elements.indices.contains { i in
        let e = elements[i]
        return holding.contains(e.role) && isShown(i) && (e.touchFrame ?? e.frame).contains(ScreenPoint(x: x, y: y))
      }
    }
    return [0.5, 0.25, 0.75, 0.9].map { area.x + area.width * $0 }.first(where: isFree)
  }

  /// Where a finger comes down on a list to move it by `part` pt, up where that is more than 0: so that it
  /// comes as far from the list's middle on both sides, or beside a slider that has the whole line there.
  func start(of part: Double, in area: ScreenRect) -> ScreenPoint {
    let middle = area.centre.y + part / 2
    let room = max(area.height - abs(part), 0) / 2
    for aside in [0.0, 24, 48, 72, 96] where aside <= room {
      for y in [middle - aside, middle + aside] {
        if let x = freeX(y: y, in: area) { return ScreenPoint(x: x, y: y) }
      }
    }
    return ScreenPoint(x: area.centre.x, y: middle)
  }
}

extension World {
  // MARK: Focus (84 to 86)

  /// Gives a text field the focus, by a tap as a user does.
  func focus(_ target: Target) async throws {
    let snapshot = try await Snapshot(of: self)
    guard !snapshot.elements[try snapshot.element(target)].hasFocus else { return }
    try await tap(target)
    try await settle()
  }

  /// Gives an element the focus for a hardware keyboard: a field by a tap; anything else, which a tap
  /// would operate, by Tab from element to element.
  func focusForKeys(_ target: Target) async throws {
    var snapshot = try await Snapshot(of: self)
    var i = try snapshot.element(target)
    if snapshot.elements[i].role == "text field" { return try await focus(target) }
    var withoutFocus = 0
    for _ in 0..<snapshot.elements.count where !snapshot.elements[i].hasFocus {
      try await device.touch.key(.tab)
      try await settle()
      snapshot = try await Snapshot(of: self)
      i = try snapshot.element(target)
      // Where Tab gives nothing the focus, more of it does not either.
      withoutFocus = snapshot.elements.contains(where: \.hasFocus) ? 0 : withoutFocus + 1
      if withoutFocus == 3 { break }
    }
    guard snapshot.elements[i].hasFocus else { throw StepError("Tab does not give \(target) the focus") }
  }

  // MARK: Pickers (92, 93, 95, 96)

  func pick(_ date: CivilDate) async throws {
    try await expectOpen("date-dialog")
    try await device.touch.pick(date: date)
  }

  func pick(_ time: WallTime) async throws {
    try await expectOpen("time-dialog")
    try await device.touch.pick(time: time)
  }

  private func expectOpen(_ dialog: String) async throws {
    guard try await Snapshot(of: self).find(.id(dialog)) != nil else { throw StepError("#\(dialog) is not open") }
  }

  // MARK: Sliders (89)

  /// Where the thumb of a stop stands on a slider: the track ends half a thumb before the element does.
  static func thumb(of stop: Double, count: Int, in frame: ScreenRect) -> Double {
    let inset = 14.0
    return frame.x + inset + stop / Double(max(1, count - 1)) * (frame.width - 2 * inset)
  }

  /// Drags a slider's thumb until the slider stands at the stop, and lets go each time. The finger comes
  /// down on the thumb where it really is, rests on it, and rests again at the stop before it leaves.
  func moveSlider(_ target: Target, to text: String) async throws {
    // What the last drag aimed at and how far beside it the slider then stood, in stops.
    var aimed: Int?
    var missed = 0
    var speed = Finger.sliderSpeed
    var shown = ""
    for round in 0...Self.rounds {
      var snapshot = try await Snapshot(of: self)
      var i = try snapshot.element(target)
      guard snapshot.elements[i].role == "slider" else { throw StepError("\(target) is no slider") }
      if snapshot.tappablePoint(of: i) == nil, let scroller = snapshot.scroller(of: i) {
        try await scroll(scroller, until: target)
        snapshot = try await Snapshot(of: self)
        i = try snapshot.element(target)
      }
      let slider = snapshot.elements[i]
      shown = slider.value
      if shown == text { return }
      guard round < Self.rounds else { break }
      guard let wanted = slider.stops.firstIndex(of: text) else {
        throw StepError("\(target) has no stop `\(text)`, only \(slider.stops)")
      }
      guard let now = slider.stops.firstIndex(of: shown) else {
        throw StepError("\(target) stands at `\(shown)`, which is none of its stops")
      }
      let count = slider.stops.count
      var correction = 0
      if let aimed, now != aimed {
        // The next finger is slower, since a thumb that is let go in motion goes on by itself. Only what two
        // drags have missed alike is made up for, by whole stops.
        speed = max(speed / 2, 50)
        if now - aimed == missed { correction = -missed }
        missed = now - aimed
      }
      let aim = min(max(wanted + correction, 0), count - 1)
      aimed = aim
      let track = try await device.touch.track(ofSliderIn: slider.frame)
      let place = { (stop: Int) -> Double in
        guard let track else { return Self.thumb(of: Double(stop), count: count, in: slider.frame) }
        return track.first + Double(stop) / Double(max(1, count - 1)) * (track.last - track.first)
      }
      let from = ScreenPoint(x: track?.now ?? place(now), y: track?.y ?? slider.frame.centre.y)
      let to = ScreenPoint(x: place(aim), y: from.y)
      try await device.touch.path([Finger.slide(from: from, to: to, speed: speed)])
      try await settle()
    }
    throw StepError("after \(Self.rounds) drags \(target) stands at `\(shown)`, not at `\(text)`")
  }

  // MARK: Lists (98, 99)

  /// Scrolls a list by so many pt towards its end, or towards its beginning when negative; at most to
  /// where it ends.
  func scroll(_ target: Target, by distance: Double) async throws {
    let snapshot = try await Snapshot(of: self)
    guard let list = snapshot.scroller(meantBy: try snapshot.element(target)),
      let scroll = snapshot.elements[list].scroll
    else { throw StepError("\(target) does not scroll") }
    let end = max(0, scroll.contentHeight - scroll.visibleHeight)
    try await self.scroll(list, to: min(max(scroll.offset + distance, 0), end), snapshot)
  }

  /// Scrolls a list to an offset: drags, readings and corrections. A list may keep the first pt of a
  /// drag to itself, before it takes the finger's movement for a scroll.
  private func scroll(_ list: Int, to goal: Double, _ first: Snapshot) async throws {
    var snapshot = first
    var list = list
    var lost = device.touch.listSlop
    var offset = 0.0
    var corrections = 0
    var speed = Finger.listSpeed
    while true {
      guard let scroll = snapshot.elements[list].scroll, let area = snapshot.visibleArea(of: list) else {
        throw StepError("the list is not there any more")
      }
      offset = scroll.offset
      let left = goal - offset
      if abs(left) <= 0.5 { return }
      // The way to the goal in long drags, and then no more than the rounds of a closed loop.
      let longest = area.height * 0.6
      if abs(left) <= longest { corrections += 1 }
      guard corrections <= Self.rounds else { break }
      let part = min(abs(left) + lost, longest) * (left < 0 ? -1 : 1)
      let from = snapshot.start(of: part, in: area)
      let to = ScreenPoint(x: from.x, y: from.y - part)
      try await device.touch.path([Finger.drag(from: from, to: to, speed: speed, rest: Finger.listRestMs)])
      try await settle()
      let before = snapshot
      snapshot = try await Snapshot(of: self)
      guard let same = snapshot.list(at: list, of: before), let now = snapshot.elements[same].scroll else {
        throw StepError("the list is not there any more: \(snapshot.scrolling)")
      }
      list = same
      let moved = (now.offset - offset) * (left < 0 ? -1 : 1)
      if moved <= 0 { corrections += 1 }
      // A list that went on by itself after the finger had gone: a slower finger gives it no swing.
      if moved > abs(part) + 5 { speed = max(speed / 4, 60) }
      lost = min(max(abs(part) - moved, 0), 40)
    }
    throw StepError(
      "after \(Self.rounds) corrections the list is scrolled by \(Self.short(offset)) pt, not \(Self.short(goal)) pt")
  }

  func scroll(_ container: Target, until target: Target) async throws {
    let snapshot = try await Snapshot(of: self)
    let i = try snapshot.element(container)
    guard let list = snapshot.scroller(meantBy: i) else {
      // Nothing scrolls because everything has room.
      let area = snapshot.elements[i].frame.intersection(snapshot.elements[0].frame)
      if let area, let there = try snapshot.find(target), snapshot.isInside(there, i),
        snapshot.distance(toShow: there, in: area) == 0
      {
        return
      }
      throw StepError("\(container) does not scroll")
    }
    try await scroll(list, until: target)
  }

  /// Scrolls until all of an element is in view, by the least movement. Rows that the list makes only
  /// when they come near are looked for down to its end, then up to its beginning.
  func scroll(_ list: Int, until target: Target) async throws {
    var searches = [1.0, -1.0]
    var list = list
    var before: Snapshot?
    for _ in 0..<100 {
      let snapshot = try await Snapshot(of: self)
      guard let same = snapshot.list(at: list, of: before ?? snapshot), let scroll = snapshot.elements[same].scroll,
        let area = snapshot.visibleArea(of: same)
      else { throw StepError("the list is not there any more: \(snapshot.scrolling)") }
      list = same
      before = snapshot
      let end = max(0, scroll.contentHeight - scroll.visibleHeight)
      if let i = try snapshot.find(target, within: list) {
        let distance = snapshot.distance(toShow: i, in: area)
        if distance == 0 { return }
        let goal = min(max(scroll.offset + distance, 0), end)
        guard abs(goal - scroll.offset) > 0.5 else { throw StepError("\(target) does not come into view") }
        try await self.scroll(list, to: goal, snapshot)
        continue
      }
      guard let direction = searches.first else { throw StepError("\(target) is not in the list") }
      let goal = min(max(scroll.offset + direction * area.height * 0.6, 0), end)
      if abs(goal - scroll.offset) > 0.5 {
        try await self.scroll(list, to: goal, snapshot)
      } else {
        searches.removeFirst()
      }
    }
    throw StepError("\(target) does not come into view")
  }
}
