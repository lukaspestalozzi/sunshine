import SunshineAgent
import SunshineCore

/// The timing steps (STEPS 6.16: 194 to 198). None takes S. Package 13. Trust-critical (QA-8).
extension Registry {
  mutating func timing() {
    define(194, "n", "n", "zoom", "position", "datetime", "text") { world, _, args in
      let (date, time) = try args.datetime(4)
      world.timedView = TimedViewReading(
        window: WindowMetrics(width: try args.number(0), height: try args.number(1)), centre: try args.position(3),
        zoom: try args.number(2), at: try world.instant(date, time),
        resolution: args.has(5) ? try args.text(5) : "Normal")
    }
    define(195, "work", "label") { world, _, args in
      try await world.measure(try args.raw(0), as: try args.text(1))
    }
    define(196, "label", "bound", "n") { world, _, args in
      let ms = try world.measurement(try args.text(0)).median
      let n = try args.number(2)
      guard try args.raw(1) == "less than" ? ms < n : ms <= n else {
        throw StepError("the measurement is \(Layout.short((ms * 1000).rounded() / 1000)) ms")
      }
    }
    define(197, "label", "n", "label") { world, _, args in
      let (a, b) = (try world.measurement(try args.text(0)).median, try world.measurement(try args.text(2)).median)
      guard a <= (try args.number(1)) * b else {
        throw StepError("the measurements are \(Layout.short(a)) and \(Layout.short(b)) ms")
      }
    }
    define(198, "label", "count", "zooms") { world, _, args in
      let n = try world.measurement(try args.text(0)).count(of: args.has(2) ? try args.zooms(2) : nil)
      guard try args.count(1).holds(n) else { throw StepError("it read \(n) elevation tiles") }
    }
  }
}
