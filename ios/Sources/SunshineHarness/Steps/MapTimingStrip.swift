import SunshineAgent
import SunshineCore

/// The checks of the strip and the time tape (STEPS 6.12: 150 to 156, 236). None takes S. Package 13.
/// Trust-critical (QA-8).
extension Registry {
  mutating func strip() {
    define(150, "time", "state") { world, _, args in
      let strip = try await world.strip()
      let step = strip.steps[try strip.holding(try world.instant(try await world.selectedDate(), try args.time(0)))]
      guard step.state == (try args.raw(1)) else {
        throw StepError("the strip step at \(world.clockTime(step.start)) is \(step.state)")
      }
    }
    define(151, "time", "time", "state") { world, _, args in
      let strip = try await world.strip()
      let date = try await world.selectedDate()
      let first = try strip.holding(try world.instant(date, try args.time(0)))
      let last = try strip.holding(try world.instant(date, try args.time(1)))
      guard first <= last else { throw StepError("the second time is before the first one") }
      let state = try args.raw(2)
      if let other = strip.steps[first...last].first(where: { $0.state != state }) {
        throw StepError("the strip step at \(world.clockTime(other.start)) is \(other.state)")
      }
    }
    define(152, "state") { world, _, args in
      let state = try args.raw(0)
      let isEvery = args.word(0) == "every"
      if let other = try await world.strip().steps.first(where: { ($0.state == state) != isEvery }) {
        throw StepError("the strip step at \(world.clockTime(other.start)) is \(other.state)")
      }
    }
    define(153, "state", "time", "time") { world, _, args in
      let state = try args.raw(0)
      let others = try await world.strip().steps.filter { $0.state != state }
      guard let step = args.word(0) == "first" ? others.first : others.last else {
        throw StepError("every strip step is \(state)")
      }
      let date = try await world.selectedDate()
      let (from, to) = (try world.instant(date, try args.time(1)), try world.instant(date, try args.time(2)))
      guard step.start >= from, step.start <= to else {
        throw StepError("it starts at \(world.clockTime(step.start)) and is \(step.state)")
      }
    }
    define(154, "n", "duration") { world, _, args in
      let steps = try await world.strip().steps
      let length = try args.milliseconds(1)
      guard steps.count == (try args.whole(0)) else { throw StepError("the strip has \(steps.count) steps") }
      for (a, b) in zip(steps, steps.dropFirst()) where b.start - a.start != length {
        throw StepError("the strip step at \(world.clockTime(a.start)) is \((b.start - a.start) / 1000) s long")
      }
    }
    define(155, "time") { world, _, args in
      let needle = try await world.needleTime()
      let expected = try world.instant(try await world.selectedDate(), try args.time(0))
      // The step writes whole seconds; the tape may stand between two.
      guard abs(needle - expected) <= 500 else {
        throw StepError("the time under the needle is \(world.describe(needle))")
      }
    }
    define(156, "text") { world, _, args in
      let labels = try await world.state("hour-labels", of: "time-tape")
      guard labels == (try args.text(0)) else { throw StepError("the hour labels are `\(labels)`") }
    }
    define(236) { world, _, _ in
      let needle = try await world.needleTime()
      guard try await world.strip().steps.contains(where: { $0.start == needle }) else {
        throw StepError("the needle is at \(world.describe(needle)), on no step")
      }
    }
  }
}
