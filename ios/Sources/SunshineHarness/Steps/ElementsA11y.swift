import SunshineAgent
import SunshineCore

/// The element checks of STEPS 6.10 but 100 and 102, which are in `Base.swift`, and 225, which reads
/// the debug box with the map's steps; and the accessibility checks of 6.15 (185 to 188). None takes
/// S. Package 11.
extension Registry {
  mutating func elementsA11y() {
    texts()
    elementStates()
    entries()
    outside()
    dialogs()
    accessibility()
  }

  private mutating func texts() {
    define(103, "target", "text") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let found = snapshot.visibleText(try snapshot.element(try args.target(0)))
      let pattern = TextPattern(try await world.filled(try args.text(1)))
      let checks = try PlaceholderCheck.table(args.table, for: pattern)
      guard pattern.reading(of: found, accepts: { checks[$0]?.accepts($1) ?? true }) == nil else { return }
      // The values that do not fit, where the text has the form that the pattern asks for.
      let values = pattern.reading(of: found, accepts: { checks[$0]?.hasForm($1) ?? true }) ?? []
      let wrong = values.filter { !(checks[$0.name]?.accepts($0.text) ?? true) }.map { "<\($0.name)> is `\($0.text)`" }
      throw StepError("found `\(found)`\(wrong.isEmpty ? "" : ", where \(wrong.joined(separator: ", "))")")
    }
    define(104, "target") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let found = snapshot.lines(of: try snapshot.element(try args.target(0)))
      let column = args.table.first?.firstIndex(of: "line") ?? 0
      var expected: [String] = []
      for row in args.table.dropFirst() { expected.append(try await world.filled(row[column])) }
      let isSame =
        found.count == expected.count
        && zip(found, expected).allSatisfy { TextPattern($1).reading(of: $0) != nil }
      guard isSame else { throw StepError("found the lines \(found.map { "`\($0)`" }.joined(separator: ", "))") }
    }
    define(222, "target", "label") { world, _, args in
      let label = try args.text(1)
      guard let noted = world.notedTexts[label] else { throw StepError("no text is noted as `\(label)`") }
      let snapshot = try await Snapshot(of: world)
      let found = snapshot.visibleText(try snapshot.element(try args.target(0)))
      guard isSameText(found, noted) else { throw StepError("found `\(found)`, noted was `\(noted)`") }
    }
  }

  private mutating func elementStates() {
    define(101, "target") { world, device, args in
      let target = try args.target(0)
      let placed = try (device.screen as? any PlacedScreen)?.placed()
      let snapshot = try await Snapshot(of: world)
      if let reason = snapshot.hiddenPart(of: try snapshot.element(target), placed: placed) {
        throw StepError("\(target) is not fully visible: \(reason)")
      }
    }
    define(106, "target") { world, _, args in
      let target = try args.target(0)
      let snapshot = try await Snapshot(of: world)
      let isEnabled = snapshot.elements[try snapshot.element(target)].isEnabled
      guard isEnabled == (args.word(0) == "enabled") else {
        throw StepError("\(target) is \(isEnabled ? "enabled" : "disabled")")
      }
    }
    define(107, "target") { world, _, args in
      let target = try args.target(0)
      let snapshot = try await Snapshot(of: world)
      let isSelected = snapshot.elements[try snapshot.element(target)].isSelected
      guard isSelected != args.hasPart(0) else {
        throw StepError("\(target) is \(isSelected ? "selected" : "not selected")")
      }
    }
    define(108, "target") { world, _, args in
      let target = try args.target(0)
      let isOn = try await Snapshot(of: world).operated(target, "is no switch") { $0.isOn != nil }.isOn
      guard isOn == (args.word(0) == "on") else { throw StepError("\(target) is \(isOn == true ? "on" : "off")") }
    }
    define(109, "target") { world, _, args in
      let target = try args.target(0)
      let snapshot = try await Snapshot(of: world)
      let i = try snapshot.element(target)
      let focused = snapshot.elements.indices.filter { snapshot.elements[$0].hasFocus && snapshot.isShown($0) }
      guard focused.contains(where: { snapshot.isInside($0, i) }) else {
        let ids = focused.map { "#\(snapshot.idAround($0))" }
        throw StepError("\(target) has not the keyboard focus; \(ids.first ?? "nothing") has it")
      }
    }
    define(120, "target-list") { world, _, args in
      let others = try await Snapshot(of: world).controls(otherThan: try args.targets(0))
      guard others.isEmpty else { throw StepError("the screen also holds \(others.joined(separator: ", "))") }
    }
  }

  private mutating func entries() {
    define(110) { world, _, args in try await world.checkEntries("search-result", args.table) }
    define(264) { world, _, args in try await world.checkEntries("search-recent", args.table) }
  }

  private mutating func outside() {
    define(111, "text") { world, _, args in
      let address = try args.text(0)
      guard let opening = world.lastOpening else { throw StepError("no address was opened outside the app") }
      guard opening.addresses.count == 1, WebAddress.isSame(opening.addresses[0], address) else {
        throw StepError("the app opened \(opening.addresses.joined(separator: ", "))")
      }
      // The seam opens nothing, so the app itself is what could leave its screen.
      guard world.life == .inFront else { throw StepError("the app is not in the foreground any more") }
      let screens = try await Snapshot(of: world).screens
      guard screens == opening.screens else {
        throw StepError("the app now shows \(screens), before it opened the address it showed \(opening.screens)")
      }
    }
    define(112) { world, _, _ in
      guard world.openedAddresses.isEmpty else {
        throw StepError("the app opened \(world.openedAddresses.joined(separator: ", "))")
      }
    }
    define(113, "settings-page") { world, _, args in
      // On iOS an app can open its own page alone (APPLE-2).
      guard try args.raw(0) == "the app's page" else { throw StepError("iOS opens only the app's own page") }
      guard world.appSettingsOpened > 0 else { throw StepError("the app has not opened its page in the settings") }
    }
  }

  private mutating func dialogs() {
    define(114, "text", "text-list", "text") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let (title, options) = snapshot.choices(in: try snapshot.element(.id("choice-dialog")))
      guard isSameText(title, try args.text(0)) else { throw StepError("the dialog's title is `\(title)`") }
      let expected = try args.texts(1)
      let texts = options.map(\.text)
      guard texts.count == expected.count, zip(texts, expected).allSatisfy(isSameText) else {
        throw StepError("the dialog lists \(texts.map { "`\($0)`" }.joined(separator: ", "))")
      }
      let marked = options.filter(\.isMarked).map(\.text)
      guard marked.count == 1, isSameText(marked[0], try args.text(2)) else {
        throw StepError("marked is \(marked.isEmpty ? "no option" : marked.map { "`\($0)`" }.joined(separator: ", "))")
      }
    }
    define(115, "date") { world, _, args in
      let expected = try args.date(0)
      let (dialog, snapshot, texts) = try await world.picker("date-dialog")
      guard let shown = texts.first, shown == "\(expected)" else {
        throw StepError("the date dialog is open at \(texts.first ?? "no date")")
      }
      // Where XCTest says which day the system's calendar marks, it is that one. The calendar's own date is
      // among `texts`.
      for day in snapshot.markedDays(in: dialog) where !day.numbers.contains(expected.day) {
        throw StepError("the calendar marks `\(day)`")
      }
    }
    define(116, "clock") { world, device, args in
      let expected = try args.clock(0)
      let written = try args.raw(0)
      let (dialog, snapshot, texts) = try await world.picker("time-dialog")
      guard texts.first == written else { throw StepError("the clock dialog is open at \(texts.first ?? "no time")") }
      guard !snapshot.offersHalves(in: dialog) else { throw StepError("the clock dialog offers AM and PM") }
      // The system's wheels: two, the hours of a 24-hour clock and the minutes. The model has none.
      let wheels = snapshot.wheels(in: dialog)
      guard
        wheels.isEmpty && device.kind.isModel || wheels.map({ $0.numbers.first }) == [expected.hour, expected.minute]
      else {
        let shown = wheels.map { "`\($0)`" }.joined(separator: ", ")
        throw StepError("the clock's wheels show \(shown.isEmpty ? "nothing" : shown)")
      }
    }
    define(117, "date", "date") { world, _, args in
      let texts = try await world.picker("date-dialog").texts
      // On the simulator the limits of the system's calendar itself.
      guard texts.count == 3, let first = try? StepValues.date(texts[1]), let last = try? StepValues.date(texts[2])
      else { throw StepError("the date dialog does not say which dates it offers") }
      let (from, to) = (try args.date(0), try args.date(1))
      guard first <= from, to <= last else { throw StepError("the date dialog offers \(first) to \(last)") }
    }
    define(118) { world, device, _ in
      let snapshot = try await Snapshot(of: world)
      if let open = snapshot.dialogs.first {
        let e = snapshot.elements[open]
        throw StepError("\(e.id.isEmpty ? "the \(e.role) `\(e.name)`" : "#\(e.id)") is shown")
      }
      guard try await device.system.locationDialog() == nil else {
        throw StepError("the location permission dialog is shown")
      }
    }
    define(119) { _, device, args in
      let isShown = try await device.system.keyboardIsShown()
      guard isShown != args.hasPart(0) else { throw StepError("the keyboard is \(isShown ? "shown" : "not shown")") }
    }
  }

  private mutating func accessibility() {
    define(185, "target", "text") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let name = snapshot.elements[try snapshot.element(try args.target(0))].name
      guard isSameText(name, try args.text(1)) else { throw StepError("the name is `\(name)`") }
    }
    define(186, "target", "text") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let value = snapshot.elements[try snapshot.element(try args.target(0))].value
      guard isSameText(value, try args.text(1)) else { throw StepError("the value is `\(value)`") }
    }
    define(187, "target", "role") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let (i, link) = try snapshot.elementOrLink(try args.target(0))
      let role = link == nil ? snapshot.elements[i].role : "link"
      // `a button`, `an adjustable control`: the role after its article.
      let expected = try args.raw(1).split(separator: " ").dropFirst().joined(separator: " ")
      guard role == expected else { throw StepError("the role is \(role)") }
    }
    define(188, "target", "text-list") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let actions = snapshot.elements[try snapshot.element(try args.target(0))].actions
      let missing = try args.texts(1).filter { !actions.contains($0) }
      guard missing.isEmpty else {
        throw StepError("the actions are \(actions.isEmpty ? "none" : actions.joined(separator: ", "))")
      }
    }
  }
}

extension PlaceholderCheck {
  /// The rows of step 103's table by their placeholder.
  static func table(_ table: [[String]], for pattern: TextPattern) throws -> [String: PlaceholderCheck] {
    guard let header = table.first, let name = header.firstIndex(of: "placeholder"),
      let value = header.firstIndex(of: "value")
    else { throw StepError("the table has the columns placeholder and value") }
    let tolerance = header.firstIndex(of: "tolerance")
    var checks: [String: PlaceholderCheck] = [:]
    for row in table.dropFirst() {
      guard pattern.names.contains(row[name]) else { throw StepError("the text has no placeholder <\(row[name])>") }
      checks[row[name]] = try PlaceholderCheck(value: row[value], tolerance: tolerance.map { row[$0] } ?? "")
    }
    return checks
  }
}

extension String {
  /// The whole numbers in a label, such as `Sunday, 21 December`.
  fileprivate var numbers: [Int] { matches(of: /\d+/).compactMap { Int($0.output) } }
}
