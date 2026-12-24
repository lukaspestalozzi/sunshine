import SunshineAgent
import SunshineCore

/// The drawing checks of STEPS 6.11 (135 to 137, 139, 140, 230, 232). None takes S. Package 12.
extension Registry {
  mutating func drawing() {
    define(135, "point", "colour", "tolerance") { world, _, args in
      let expected = Colour8(try args.colour(1))
      let by = args.has(2) ? Int(try args.tolerance(2).value) : 0
      let found = try await world.colour(at: try await world.point(try args.point(0)))
      guard found.difference(expected) <= by else { throw StepError("the pixel is \(found)") }
    }
    define(136, "target", "colour") { world, _, args in
      let expected = Colour8(try args.colour(1))
      let pixels = try await world.pixels(of: try args.target(0))
      let isGround = args.word(0) == "background"
      let found = isGround ? try pixels.background() : try pixels.foreground()
      guard found.difference(expected) <= (isGround ? 0 : 8) else { throw StepError("the \(args.word(0)) is \(found)") }
    }
    define(137, "target", "n") { world, _, args in
      let pixels = try await world.pixels(of: try args.target(0))
      let (ground, text) = (try pixels.background(), try pixels.foreground())
      let contrast = text.contrast(ground)
      guard contrast >= (try args.number(1)) else {
        // Rounded down: 6.996 is less than 7.
        let shown = Layout.short((contrast * 100).rounded(.down) / 100)
        throw StepError("the contrast of \(text) on \(ground) is \(shown):1")
      }
    }
    define(139, "target", "text") { world, device, args in
      let target = try args.target(0)
      let snapshot = try await Snapshot(of: world)
      let id = snapshot.idAround(try snapshot.element(target))
      guard case .symbols(let icons) = try await device.side.read(.symbols),
        case .states(let states) = try await device.side.read(.states(id: id))
      else { throw StepError("the app does not say which symbols it shows") }
      let expected = try args.text(1)
      // The icon that is drawn, and the state that the app exposes where it exposes one.
      let shown = icons.filter { $0.id == id }.map(\.symbol) + (states["symbol"].map { [$0] } ?? [])
      guard !shown.isEmpty, shown.allSatisfy({ $0 == expected }) else {
        throw StepError("\(target) shows \(shown.first { $0 != expected }.map { "the symbol `\($0)`" } ?? "no symbol")")
      }
    }
    define(140, "target") { world, _, args in try await world.checkFocusIndicator(try args.target(0)) }
    define(230, "point", "colour", "tolerance", "colour") { world, device, args in
      let pixels = try await world.hatching(around: try args.point(0))
      let by = args.has(2) ? Int(try args.tolerance(2).value) : nil
      let (stripe, ground) = (Colour8(try args.colour(1)), Colour8(try args.colour(3)))
      let scale = try await device.screen.window().scale
      if let reason = pixels.notHatched(stripe, on: ground, tolerance: by, scale: scale) {
        throw StepError("no hatching: \(reason)")
      }
    }
    define(232, "text", "text") { world, _, args in
      let missing = try await world.charactersWithoutGlyph(try args.text(1), in: try args.text(0))
      guard missing.isEmpty else {
        let written = missing.map { "`\($0)` (U+\(String($0.value, radix: 16, uppercase: true)))" }
        throw StepError("the typeface has no glyph for \(written.joined(separator: ", "))")
      }
    }
  }
}

extension World {
  /// Step 140: the pixels of the element and of the 8 pt around it, with the focus and without it. Tab
  /// takes the focus away and Shift+Tab gives it back.
  func checkFocusIndicator(_ target: Target) async throws {
    func isFocused() async throws -> (focus: Bool, frame: ScreenRect) {
      let snapshot = try await Snapshot(of: self)
      let i = try snapshot.element(target)
      let focus = snapshot.elements.indices.contains { snapshot.elements[$0].hasFocus && snapshot.isInside($0, i) }
      return (focus, snapshot.elements[i].frame)
    }
    let with = try await isFocused()
    guard with.focus else { throw StepError("\(target) has not the keyboard focus") }
    let area = with.frame.inset(by: -8)
    let focused = try await pixels(in: area).pixels
    try await device.touch.key(.tab)
    try await settle()
    let without = try await isFocused()
    guard !without.focus else { throw StepError("Tab does not take the focus from \(target)") }
    guard without.frame == with.frame else { throw StepError("\(target) moved with the focus") }
    let plain = try await pixels(in: area).pixels
    try await device.touch.key(.shiftTab)
    try await settle()
    guard focused.colours != plain.colours else { throw StepError("\(target) looks the same without the focus") }
  }
}
