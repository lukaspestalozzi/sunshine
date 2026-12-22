import Foundation
import SunshineAgent
import SunshineCore

/// The map, sun line and position checks of STEPS 6.12 (141 to 149, 157 to 162, 235, 237 to 242, 247,
/// 261) and the debug box's tile counts (225); the strip's are in `MapTimingStrip.swift`, the timing
/// steps in `MapTimingWork.swift`. None takes S. Package 13. Trust-critical (QA-8).
extension Registry {
  mutating func mapTiming() {
    cameraChecks()
    overlayChecks()
    sunLine()
    strip()
    positionChecks()
    appChecks()
    frames()
    computations()
    timing()
  }

  private mutating func cameraChecks() {
    define(141, "position", "tolerance") { world, _, args in
      let centre = try await world.camera().centre
      guard centre.isNear(try args.position(0), args.has(1) ? try args.tolerance(1).value : 0.0001) else {
        throw StepError("the map centre is \(centre.written)")
      }
    }
    define(142, "zoom", "tolerance") { world, _, args in
      let zoom = try await world.camera().zoom
      let by = args.has(1) ? try args.tolerance(1).value : 0.01
      guard abs(zoom - (try args.number(0))) <= by + 1e-9 else {
        throw StepError("the map zoom is \(String(format: "%.3f", zoom))")
      }
    }
    define(143) { world, _, _ in
      if let reason = try await world.camera().notFlat {
        throw StepError("the map is not north-up and flat: \(reason)")
      }
    }
    define(247, "angle", "angle") { world, _, args in
      let latitude = try await world.camera().centre.lat
      guard latitude >= (try args.angle(0)), latitude <= (try args.angle(1)) else {
        throw StepError("the map centre's latitude is \(String(format: "%.5f", latitude))°")
      }
    }
  }

  private mutating func overlayChecks() {
    define(144, "point") { world, _, args in
      let p = try await world.point(try args.point(0))
      try await world.checkOverlay(
        try Self.overlayClass(args.word(0)), in: ScreenRect(x: p.x - 8, y: p.y - 8, width: 16, height: 16))
    }
    define(145) { world, _, args in
      let window = try await Layout(of: world).window()
      try await world.checkOverlay(try Self.overlayClass(args.word(0)), in: window)
    }
    define(146, "colour") { world, _, args in
      let colour = Colour8(try args.colour(0))
      var counted = 0
      try await world.countedPixels(in: try await Layout(of: world).window()) { found, p in
        counted += 1
        guard found.difference(colour) > 8 else {
          throw StepError("the pixel at (\(Layout.short(p.x)), \(Layout.short(p.y))) pt is \(found)")
        }
      }
      guard counted > 0 else { throw StepError("no pixel of the map counts") }
    }
  }

  private static func overlayClass(_ word: String) throws -> OverlayClass {
    guard let expected = OverlayClass(rawValue: word) else { throw StepError("no class of the overlay: \(word)") }
    return expected
  }

  private mutating func sunLine() {
    define(147) { world, _, args in
      let style = try await world.state("style", of: "sun-line")
      guard style == args.word(0) else { throw StepError("the sun line is \(style)") }
    }
    define(148, "angle", "tolerance") { world, _, args in
      let azimuth = try await world.number("azimuth", of: "sun-line")
      let by = args.has(1) ? try args.tolerance(1).value : 1
      guard abs((azimuth - (try args.angle(0))).remainder(dividingBy: 360)) <= by + 1e-9 else {
        throw StepError("the sun line points to \(Layout.short(azimuth))°")
      }
    }
    define(149, "n", "tolerance") { world, _, args in
      let length = try await world.number("length", of: "sun-line")
      let expected = try args.number(0)
      let by = args.has(1) ? try Self.absolute(try args.tolerance(1), of: expected) : 0.5
      guard abs(length - expected) <= by + 1e-9 else {
        throw StepError("the sun line is \(Layout.short(length)) pt long")
      }
    }
    define(261) { world, _, args in
      let fill = try await world.state("fill", of: "sun-symbol")
      guard fill == args.word(0) else { throw StepError("the sun symbol's fill is \(fill)") }
    }
    define(237, "state") { world, _, args in
      let state = try await world.state("state", of: "sun-state")
      guard state == (try args.raw(0)) else { throw StepError("the state badge is \(state)") }
    }
  }

  /// A tolerance in the value's own unit, also one that is a share of it.
  private static func absolute(_ tolerance: StepTolerance, of value: Double) throws -> Double {
    tolerance.unit.hasPrefix("%") ? abs(value) * tolerance.value / 100 : tolerance.value
  }

  private mutating func positionChecks() {
    define(157, "position", "tolerance") { world, _, args in
      let dot = try await world.positionDot()
      let age = try await world.state("age", of: "position-dot")
      guard age == args.word(0) else { throw StepError("the position dot is \(age)") }
      guard dot.place.isNear(try args.position(0), args.has(1) ? try args.tolerance(1).value : 0.0001) else {
        throw StepError("the position dot is at \(dot.place.written)")
      }
    }
    define(158, "distance", "tolerance") { world, device, args in
      let radius = try await world.positionDot().accuracy
      // Refused where the circle is not shown.
      _ = try await device.side.read(.states(id: "position-accuracy"))
      let expected = try args.metres(0)
      let by = args.has(1) ? try Self.absolute(try args.tolerance(1), of: expected) : expected / 10
      guard abs(radius - expected) <= by + 1e-6 else {
        throw StepError("the accuracy circle has a radius of \(Layout.short(radius)) m")
      }
    }
    define(159) { world, _, args in
      let symbol = try await world.state("symbol", of: "location-button")
      let icon = try await world.state("icon", of: "location-button")
      let expected =
        switch args.word(0) {
        case "idle": symbol == "location_searching" && icon == "steady"
        case "waiting":
          symbol == "location_searching" && icon == (world.state.system.reduceMotion ? "dimmed" : "pulsing")
        default: symbol == "my_location" && icon == "steady"
        }
      guard expected else { throw StepError("the location button shows `\(symbol)`, \(icon)") }
    }
    define(160) { world, _, args in
      let icon = try await world.state("icon", of: "location-button")
      guard icon == args.word(0) else { throw StepError("the location button's icon is \(icon)") }
    }
    define(235) { world, _, _ in
      guard let before = world.dotAtLastPosition else {
        throw StepError("no position dot was shown at the end of a step that reported a position")
      }
      let now = try await world.pixels(in: try await world.aroundDot()).pixels
      guard now.width == before.width, now.height == before.height else {
        throw StepError("the position dot is at another place than when it was reported")
      }
      let half = (x: Double(now.width) / 2, y: Double(now.height) / 2)
      for y in 0..<now.height {
        for x in 0..<now.width where hypot((Double(x) + 0.5) / half.x - 1, (Double(y) + 0.5) / half.y - 1) <= 1 {
          guard let a = now[x, y], let b = before[x, y], a.difference(b) > 8 else { continue }
          throw StepError("beside the position dot \(b) has become \(a)")
        }
      }
    }
  }

  private mutating func appChecks() {
    define(161) { _, device, args in
      guard case .system(let system) = try await device.side.read(.system) else {
        throw StepError("the app does not say whether it keeps the screen on")
      }
      guard system.keepsScreenOn != args.hasPart(0) else {
        throw StepError("the app \(system.keepsScreenOn ? "keeps" : "does not keep") the screen on")
      }
    }
    define(162) { _, device, args in
      let isInFront = try await device.system.appIsInFront()
      guard isInFront != args.hasPart(0) else {
        throw StepError("the app is\(isInFront ? "" : " not") in the foreground")
      }
    }
    // The box writes its `Tiles` group as overview decision 15 says: the lines `Overlay tiles` and
    // `Horizon tiles` with `network <n>, storage <n>, memory <n>, unavailable <n>`. A line that has given
    // way for lack of room (VIEW-11) is read as well: what the box shows is for other steps.
    define(225, "count") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let box = snapshot.elements.firstIndex { $0.id == "debug-box" }
      let text = box.map { DebugTiles.text(of: $0, in: snapshot.elements) } ?? ""
      // While no switch is on there is no box and no line.
      if text.isEmpty { _ = try snapshot.element(.id("debug-box")) }
      let (source, need) = (args.word(0), args.word(2))
      let found = DebugTiles.count(source, for: need, in: text)
      guard try args.count(0).holds(found ?? 0) else {
        throw StepError("the debug box counts \(found ?? 0) \(source) tiles for the \(need): `\(text)`")
      }
    }
  }

  private mutating func frames() {
    define(238) { world, _, args in
      let now = try await world.camera()
      let frames = try await world.framesSince(args.word(0))
      guard !frames.isEmpty else { throw StepError("the map has drawn no frame since the \(args.word(0))") }
      for (i, frame) in frames.enumerated() {
        if let reason = frame.camera.difference(from: now) ?? frame.astray {
          throw StepError("frame \(i + 1) of \(frames.count) since the \(args.word(0)) has another camera: \(reason)")
        }
      }
    }
    define(239, "instant") { world, device, args in
      guard let since = try world.instant(try args.instant(0)) else { throw StepError("the instant has not come yet") }
      let all = try await world.records().frames
      guard !all.isEmpty else { throw StepError("the app has reported no frame of the map") }
      for frame in all where frame.at >= since {
        guard frame.overlays.count <= 1 else {
          throw StepError("the frame at \(world.describe(frame.at)) draws \(frame.overlays.count) overlays")
        }
        guard frame.overlays.allSatisfy(\.hardEdges) else {
          throw StepError("the frame at \(world.describe(frame.at)) smooths the overlay's cells")
        }
        if let reason = frame.astray {
          throw StepError("the frame at \(world.describe(frame.at)) blends or moves what it draws: \(reason)")
        }
        // An image that fades in or out has colours of no class.
        let expected = world.overlayOpacity
        guard frame.at < expected.since || frame.overlays.allSatisfy({ abs($0.opacity - expected.value) < 0.005 })
        else {
          throw StepError(
            "the frame at \(world.describe(frame.at)) draws the overlay at the opacity \(frame.overlays[0].opacity)")
        }
      }
      // The frame that is on the screen now, by its pixels where the device has them.
      guard !device.kind.isModel else { return }
      let colours = world.overlayColours()
      try await world.countedPixels(in: try await Layout(of: world).window()) { found, p in
        guard [OverlayClass.sun, .shade, .unknown].contains(where: { colours.fits(found, $0) }) else {
          throw StepError("the pixel at (\(Layout.short(p.x)), \(Layout.short(p.y))) pt is \(found), of no class")
        }
      }
    }
    define(240, "zooms", "n", "tolerance") { world, device, args in
      guard case .tiles(let tiles) = try await device.side.read(.drawnTiles) else {
        throw StepError("the app does not say which map tiles it draws")
      }
      if let reason = try await world.records().frames.last?.astray {
        throw StepError("the map does not draw what its camera shows: \(reason)")
      }
      let window = try await Layout(of: world).window()
      let inside = tiles.filter {
        ScreenRect(x: $0.x, y: $0.y, width: $0.width, height: $0.height).intersection(window) != nil
      }
      guard !inside.isEmpty else { throw StepError("the map draws no map tile") }
      let zooms = try args.zooms(0)
      let by = args.has(2) ? try args.tolerance(2).value : 0.5
      for tile in inside {
        // Of a tile that stands in, the part that is drawn has that share of the width, and is judged.
        guard zooms.contains(tile.key.z), abs(tile.width - (try args.number(1))) * tile.share <= by + 1e-9 else {
          throw StepError("the map draws the tile \(tile.key) \(Layout.short(tile.width)) pt wide")
        }
      }
    }
  }

  private mutating func computations() {
    define(241, "count", "computation", "instant", "instant") { world, _, args in
      let isOverlay = try args.raw(1).hasPrefix("Sun & shade")
      var range: ClosedRange<Instant>?
      if args.has(2) {
        guard let from = try world.instant(try args.instant(2)), let to = try world.instant(try args.instant(3)) else {
          throw StepError("the range's instants have not come yet")
        }
        guard from <= to else { throw StepError("the range ends before it begins") }
        range = from...to
      }
      let started = try await world.records().computations.filter { event in
        let isOfKind = if case .overlay = event.kind { isOverlay } else { !isOverlay }
        return isOfKind && event.phase == .started && range?.contains(event.at) ?? true
      }
      guard try args.count(0).holds(started.count) else {
        throw StepError("\(started.count) have started: \(started.prefix(5).map { world.describe($0.at) })")
      }
    }
    define(242) { world, _, _ in
      for events in try await world.computationsByLaunch() {
        if let step = World.computedTwice(events) {
          throw StepError("the step \(world.describe(step.step)) of \(step.date) has been computed twice")
        }
      }
    }
  }
}

/// The tile counts of the debug box.
enum DebugTiles {
  /// The lines of the box, also those that have no room.
  static func text(of i: Int, in elements: [ElementSnapshot]) -> String {
    let e = elements[i]
    return ([e.text] + e.children.map { text(of: $0, in: elements) }).filter { !$0.isEmpty }.joined(separator: " ")
  }

  /// nil: the line, or the source in it, is not there.
  static func count(_ source: String, for need: String, in text: String) -> Int? {
    let line = need == "overlay" ? "Overlay tiles" : "Horizon tiles"
    guard let start = text.firstRange(of: line) else { return nil }
    // Up to the next line of the box, whose names are no counts.
    let words = text[start.upperBound...].split { " ,:".contains($0) }
    for (name, n) in zip(words, words.dropFirst()).enumerated().filter({ $0.offset % 2 == 0 }).map(\.element) {
      guard ["network", "storage", "memory", "unavailable"].contains(name), let count = Int(n) else { return nil }
      if name == source { return count }
    }
    return nil
  }
}
