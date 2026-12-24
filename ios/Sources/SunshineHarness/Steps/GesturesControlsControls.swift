import SunshineAgent
import SunshineCore

/// Typing, keys and controls (STEPS 6.9: 80 to 99 and 221; 79 is in `Base.swift`). None of them takes
/// S but 80, 94, and 86 and 87 on the map. Package 10.
extension Registry {
  mutating func typing() {
    define(84, "text", "target") { world, device, args in
      if args.has(1) { try await world.focus(try args.target(1)) }
      try await device.touch.type(try args.text(0))
    }
    define(85, "target", "text") { world, device, args in
      try await world.focus(try args.target(0))
      try await device.touch.replaceText(with: try args.text(1))
    }
    define(86, "text", "target") { world, device, args in
      let name = try args.text(0)
      guard let key = Key(rawValue: name) else { throw StepError("no key of step 86: \(name)") }
      let target = args.has(1) ? try args.target(1) : nil
      if let target { try await world.focusForKeys(target) }
      var movesOpacity = World.isOpacity(target)
      if target == nil, world.overlayOpacity.percent(after: key) != nil {
        movesOpacity = try await Snapshot(of: world).elements.contains {
          $0.hasFocus && $0.id == "setting-overlay-opacity"
        }
      }
      try await device.touch.key(key)
      if movesOpacity {
        try await world.settle()
        try await world.movesOpacity(by: key)
      }
      if args.has(1), try args.target(1) == .id("map") { try await world.settleSecond() }
    }
    define(87, "text", "target") { world, device, args in
      let target = try args.target(1)
      let snapshot = try await Snapshot(of: world)
      let id = snapshot.idAround(try snapshot.element(target))
      try await device.side.accessibilityAction(try args.text(0), on: id)
      if id == "map" { try await world.settleSecond() }
    }
    define(94, "text") { world, device, args in
      try await world.tap(.id("coordinates-label"))
      try await world.settle()
      try await device.touch.type(try args.text(0))
      try await world.advance(byMs: 1000)
    }
  }

  mutating func pages() {
    define(80, "target", "n", "dir") { world, device, args in
      let target = try args.target(0)
      let direction = try Direction(try args.raw(2))
      let snapshot = try await Snapshot(of: world)
      let i = try snapshot.element(target)
      let from = snapshot.elements[i].frame.centre
      let to = from.moved(direction, by: try args.number(1))
      if let door = ["map", "time-tape"].first(where: { $0 == snapshot.elements[i].id }) {
        try await world.drag(on: door, from: from, to: to)
      } else {
        guard snapshot.elements[0].frame.contains(from) else {
          throw StepError("the centre of \(target) is outside the window")
        }
        try await device.touch.path([Finger.drag(from: from, to: to)])
      }
      try await world.settleSecond()
    }
    define(81) { world, device, _ in
      guard world.life == .inFront else { throw StepError("the app is not in the foreground") }
      let snapshot = try await Snapshot(of: world)
      // iOS has no back on the map screen: the step does nothing there.
      let isOnPage = snapshot.elements.indices.contains { i in
        let e = snapshot.elements[i]
        return snapshot.isShown(i) && e.id != "map-screen" && (e.role == "page" || e.id.hasSuffix("-page"))
      }
      guard isOnPage else { return }
      let window = try await device.screen.window()
      let from = ScreenPoint(x: 2, y: window.height / 2)
      let to = ScreenPoint(x: window.width * 0.8, y: from.y)
      try await device.touch.path([Finger.fling(from: from, to: to, speed: 1500)])
    }
    define(82) { world, device, _ in
      let snapshot = try await Snapshot(of: world)
      guard
        let dialog = snapshot.elements.indices.last(where: {
          snapshot.elements[$0].role == "dialog" && snapshot.isShown($0)
        })
      else { throw StepError("no dialog is open") }
      let window = try await device.screen.window()
      guard let p = Snapshot.place(outside: snapshot.elements[dialog].frame, in: window) else {
        throw StepError("the dialog leaves no place outside it")
      }
      try await device.touch.tap(p, count: 1, fingers: 1)
    }
    define(83, "target") { world, device, args in
      let snapshot = try await Snapshot(of: world)
      let notice = snapshot.elements[try snapshot.element(try args.target(0))].frame
      let window = snapshot.elements[0].frame
      // Sideways out of the window, from the middle of the notice and with speed.
      let to = ScreenPoint(x: window.maxX - 4, y: notice.centre.y)
      try await device.touch.path([Finger.fling(from: notice.centre, to: to, speed: 1500)])
    }
    define(221, "target", "label") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let i = try snapshot.element(try args.target(0))
      let label = try args.text(1)
      if args.word(0) == "text" {
        world.notedTexts[label] = snapshot.visibleText(i)
      } else {
        world.notedBounds[label] = snapshot.elements[i].frame
      }
    }
  }

  mutating func switchesAndSliders() {
    define(88, "target") { world, _, args in
      let target = try args.target(0)
      let snapshot = try await Snapshot(of: world)
      guard let isOn = snapshot.elements[try snapshot.element(target)].isOn else {
        throw StepError("\(target) is no switch")
      }
      if isOn != (args.word(0) == "on") { try await world.tap(target) }
    }
    define(89, "target", "text") { world, _, args in
      let (slider, text) = (try args.target(0), try args.text(1))
      try await world.moveSlider(slider, to: text)
      if World.isOpacity(slider) { world.choosesOpacity(text, after: try await world.records().frames.count) }
    }
    define(97, "text", "text") { world, _, args in
      let label = try args.text(1)
      let snapshot = try await Snapshot(of: world)
      try await world.tap(.id(try snapshot.settingsEntry(label)))
      try await world.settle()
      try await world.tap(.text(try args.text(0)), in: .id("choice-dialog"))
    }
  }

  mutating func pickers() {
    define(92, "date") { world, _, args in try await world.pick(try args.date(0)) }
    define(93, "clock") { world, _, args in try await world.pick(try args.clock(0)) }
    define(95, "date") { world, _, args in
      try await world.tap(.id("date-button"))
      try await world.settle()
      try await world.pick(try args.date(0))
      try await world.settle()
      try await world.tap(.id("date-dialog-ok"))
    }
    define(96, "clock") { world, _, args in
      try await world.tap(.id("selected-time"))
      try await world.settle()
      try await world.pick(try args.clock(0))
      try await world.settle()
      try await world.tap(.id("time-dialog-ok"))
    }
  }

  mutating func scrolling() {
    define(98, "target", "n") { world, _, args in
      // Down is towards the end of the list, which the finger pushes up.
      let distance = try args.number(1) * (args.word(0) == "down" ? 1 : -1)
      try await world.scroll(try args.target(0), by: distance)
    }
    define(99, "target", "target") { world, _, args in
      try await world.scroll(try args.target(0), until: try args.target(1))
    }
  }
}
