import Foundation
import SunshineAgent
import SunshineCore

/// The layout checks of STEPS 6.11 (124 to 131, 133, 134, 226 to 229, 250); the drawing checks are in
/// `LayoutPixelsDrawing.swift`. None takes S. Package 12.
extension Registry {
  mutating func layoutPixels() {
    places()
    sizes()
    mapScreen()
    scrollStates()
    drawing()
  }

  private mutating func places() {
    define(124, "target", "side", "target", "n") { world, _, args in
      let layout = try await Layout(of: world)
      guard let side = LayoutSide(rawValue: try args.raw(1)) else { throw StepError("no side: \(try args.raw(1))") }
      let gap = side.gap(try layout.bounds(try args.target(0)), try layout.bounds(try args.target(2)))
      guard gap >= -edgeTolerance else {
        throw StepError(
          "\(try args.target(0)) does not lie \(side.rawValue) \(try args.target(2)): \(Layout.short(gap)) pt")
      }
      guard try !args.has(3) || gap >= args.number(3) - edgeTolerance else {
        throw StepError("they are \(Layout.short(gap)) pt apart")
      }
    }
    define(125, "target", "target") { world, _, args in
      let layout = try await Layout(of: world)
      let edge = args.word(0)
      let ends = try [args.target(0), args.target(1)].map { target in
        let frame = try layout.bounds(target)
        switch edge {
        case "left": return frame.x
        case "right": return frame.maxX
        case "top": return frame.y
        default: return frame.maxY
        }
      }
      guard abs(ends[0] - ends[1]) <= edgeTolerance else {
        throw StepError("the \(edge) edges are at \(Layout.short(ends[0])) and \(Layout.short(ends[1])) pt")
      }
    }
    define(226, "target", "label", "tolerance") { world, _, args in
      let label = try args.text(1)
      guard let noted = world.notedBounds[label] else { throw StepError("no bounds are noted as `\(label)`") }
      let now = try await Layout(of: world).bounds(try args.target(0))
      let by = args.has(2) ? try args.tolerance(2).value : edgeTolerance
      let edges = [now.x - noted.x, now.y - noted.y, now.maxX - noted.maxX, now.maxY - noted.maxY]
      guard edges.allSatisfy({ abs($0) <= by }) else {
        throw StepError("the bounds are \(now.written), noted were \(noted.written)")
      }
    }
  }

  private mutating func sizes() {
    define(126, "target", "n", "n", "tolerance") { world, _, args in
      let frame = try await Layout(of: world).bounds(try args.target(0))
      let by = args.has(3) ? try args.tolerance(3).value : edgeTolerance
      guard abs(frame.width - (try args.number(1))) <= by, abs(frame.height - (try args.number(2))) <= by else {
        throw StepError("it is \(Layout.short(frame.width)) × \(Layout.short(frame.height)) pt")
      }
    }
    define(127, "target", "n", "n") { world, _, args in
      let frame = try await Layout(of: world).touch(try args.target(0))
      guard frame.width >= (try args.number(1)) - edgeTolerance, frame.height >= (try args.number(2)) - edgeTolerance
      else {
        throw StepError("it is \(Layout.short(frame.width)) × \(Layout.short(frame.height)) pt to touch")
      }
    }
    define(227, "target", "n") { world, _, args in
      let frame = try await Layout(of: world).bounds(try args.target(0))
      let size = args.word(0) == "wide" ? frame.width : frame.height
      let n = try args.number(1)
      guard args.word(1) == "more" ? size >= n - edgeTolerance : size <= n + edgeTolerance else {
        throw StepError("it is \(Layout.short(size)) pt \(args.word(0))")
      }
    }
    define(228, "target", "target") { world, _, args in
      let layout = try await Layout(of: world)
      let sizes = try [args.target(0), args.target(1)].map { target in
        let frame = try layout.bounds(target)
        return args.word(0) == "wide" ? frame.width : frame.height
      }
      guard abs(sizes[0] - sizes[1]) <= edgeTolerance else {
        throw StepError("they are \(Layout.short(sizes[0])) and \(Layout.short(sizes[1])) pt \(args.word(0))")
      }
    }
    define(229, "target-list") { world, _, args in
      let layout = try await Layout(of: world)
      let targets = try args.targets(0)
      let areas = try targets.map { try layout.touch($0) }
      for a in areas.indices {
        for b in areas.indices where b > a && areas[a].overlaps(areas[b]) {
          throw StepError("the touch targets of \(targets[a]) and \(targets[b]) overlap")
        }
      }
    }
  }

  private mutating func mapScreen() {
    define(128) { world, _, args in
      let layout = try await Layout(of: world)
      let reason = args.word(0) == "compact" ? try layout.notCompact() : try layout.notWide()
      if let reason { throw StepError("the layout is not \(args.word(0)): \(reason)") }
    }
    define(129, "n") { world, _, args in
      if let pair = try await Layout(of: world).tooNear(try args.number(0)) { throw StepError(pair) }
    }
    define(130, "n") { world, device, args in
      let window = try await device.screen.window()
      let layout = try await Layout(of: world)
      if let reason = try layout.outsideSafeArea(window, margin: try args.number(0)) { throw StepError(reason) }
    }
    define(131, "n") { world, _, args in
      let layout = try await Layout(of: world)
      let box = try layout.crosshair()
      let n = try args.number(0)
      for e in try layout.floating() where !e.frame.isApart(box, atLeast: n) {
        let distance =
          e.frame.overlaps(box) ? "covers a part of" : "is \(Layout.short(e.frame.distance(to: box))) pt from"
        throw StepError("#\(e.id) \(distance) the crosshair's box")
      }
    }
  }

  private mutating func scrollStates() {
    define(133, "target") { world, _, args in
      let target = try args.target(0)
      let layout = try await Layout(of: world)
      _ = try layout.bounds(target)
      let list = try layout.list(target)
      let scrolls = list.map { $0.contentHeight > $0.visibleHeight + edgeTolerance } ?? false
      guard scrolls != args.hasPart(0) else {
        throw StepError("the content of \(target) \(scrolls ? "scrolls" : "fits")")
      }
      // What no list holds fits only where nothing of it is cut off.
      if list == nil, let part = try layout.cutOff(in: target) {
        throw StepError("the content of \(target) does not fit, and no list holds it: \(part)")
      }
    }
    define(250, "target") { world, _, args in
      let target = try args.target(0)
      _ = try await Layout(of: world).bounds(target)
      let moved = try await world.movedByDrag(target)
      guard (moved != nil) == (args.word(0) == "can") else {
        throw StepError(
          "a drag \(moved == nil ? "does not move" : "moves") the content of \(target)\(moved.map { ": \($0)" } ?? "")")
      }
    }
    define(134, "target", "n", "tolerance") { world, _, args in
      let target = try args.target(0)
      // How far it is scrolled does not depend on where it stands.
      let list = try await Layout(of: world).list(target)
      let by = args.has(2) ? try args.tolerance(2).value : edgeTolerance
      let offset = list?.offset ?? 0
      guard abs(offset - (try args.number(1))) <= by else {
        throw StepError("\(target) is scrolled by \(Layout.short(offset)) pt")
      }
    }
  }
}
