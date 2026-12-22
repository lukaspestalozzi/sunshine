import Foundation
import SunshineAgent
import SunshineCore

/// The gestures on the map (STEPS 6.7: 62 to 69) and on the time tape (6.8: 74, 75, 77, 78). The
/// controls of 6.9 are in `GesturesControlsControls.swift`, the paths and the closed loops in
/// `World/GesturesControlsFingers.swift`. Every one of these steps adds σ. Package 10.
extension Registry {
  mutating func gesturesControls() {
    mapGestures()
    tapeGestures()
    typing()
    pages()
    switchesAndSliders()
    pickers()
    scrolling()
  }

  private mutating func mapGestures() {
    define(62, "n", "dir") { world, _, args in
      let from = try await world.crosshair()
      let to = from.moved(try Direction(try args.raw(1)), by: try args.number(0))
      try await world.drag(on: "map", from: from, to: to)
      try await world.settleSecond()
    }
    define(63, "point", "point") { world, _, args in
      let from = try await world.point(try args.point(0))
      let to = try await world.point(try args.point(1))
      try await world.drag(on: "map", from: from, to: to)
      try await world.settleSecond()
    }
    define(64, "position") { world, _, args in
      try await world.pan(to: try args.position(0))
      try await world.settleSecond()
    }
    define(65, "dir") { world, device, args in
      let direction = try Direction(try args.raw(0))
      let window = try await device.screen.window()
      let from = try await world.crosshair()
      // As far as the window goes in both directions of the longer side; no more than a thumb does.
      let length = min(direction.x == 0 ? window.height * 0.35 : window.width / 2 - 20, 300)
      let path = Finger.fling(from: from, to: from.moved(direction, by: length), speed: 3000)
      try await world.door("map", at: from).path([path])
      try await world.settleSecond()
    }
    define(66, "n", "point") { world, _, args in
      let about = args.has(1) ? try await world.point(try args.point(1)) : try await world.crosshair()
      let levels = try args.number(0)
      let scale = exp2(args.word(0) == "in" ? levels : -levels)
      let touch = try await world.door(about: about, fingers: SimulatorTouch.pinch(about: about, scale: scale))
      try await touch.pinch(about: about, scale: scale)
      try await world.settleSecond()
    }
    define(67, "point") { world, _, args in
      let p = try await world.point(try args.point(0))
      try await world.door("map", at: p).tap(p, count: 2, fingers: 1)
      try await world.settleSecond()
    }
    define(68, "point") { world, _, args in
      let p = try await world.point(try args.point(0))
      try await world.door("map", at: p).tap(p, count: 1, fingers: 1)
      try await world.settleSecond()
    }
    define(69) { world, _, args in
      let about = try await world.crosshair()
      if args.word(0) == "rotate" {
        let fingers = SimulatorTouch.turn(about: about, degrees: 45)
        try await world.door(about: about, fingers: fingers).rotate(about: about, degrees: 45)
      } else {
        let fingers = SimulatorTouch.tilt(about: about, by: -100)
        try await world.door(about: about, fingers: fingers).tilt(about: about, by: -100)
      }
      try await world.settleSecond()
    }
  }

  private mutating func tapeGestures() {
    define(74, "n") { world, _, args in
      let needle = try await world.needlePoint()
      let way = try args.number(0) * (args.word(0) == "left" ? -1 : 1)
      // The needle in the middle of the way: so the longest drag fits on the tape.
      try await world.drag(
        on: "time-tape", from: ScreenPoint(x: needle.x - way / 2, y: needle.y),
        to: ScreenPoint(x: needle.x + way / 2, y: needle.y))
      try await world.settleSecond()
    }
    define(75, "time") { world, _, args in
      try await world.dragTape(to: try world.instant(try await world.selectedDate(), try args.time(0)))
      try await world.settleSecond()
    }
    define(77) { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let width = snapshot.elements[try snapshot.element(.id("time-tape"))].frame.width
      let needle = try await world.needlePoint()
      let way = min(width - 20, 240) / 2 * (args.word(0) == "left" ? -1 : 1)
      let from = ScreenPoint(x: needle.x - way, y: needle.y)
      let path = Finger.fling(from: from, to: ScreenPoint(x: needle.x + way, y: needle.y), speed: 2500)
      try await world.door("time-tape", at: from).path([path])
      try await world.settleSecond()
    }
    define(78, "time") { world, _, args in
      let time = try world.instant(try await world.selectedDate(), try args.time(0))
      let needle = try await world.needlePoint()
      // Where the time itself is drawn: the middle of its step is as near to the next step.
      let p = ScreenPoint(x: needle.x + (try await world.tape()).offset(of: time), y: needle.y)
      let snapshot = try await Snapshot(of: world)
      let tape = snapshot.elements[try snapshot.element(.id("time-tape"))].frame
      guard tape.contains(p) else { throw StepError("that time is not within the tape's visible span") }
      try await world.door("time-tape", at: p).tap(p, count: 1, fingers: 1)
      try await world.settleSecond()
    }
  }
}
