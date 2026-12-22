// Sun or shade at a position (LIGHT-1 to LIGHT-3, SKY-4).

public enum SunState: UInt8, Sendable, Codable {
  case sun
  case shade
  case unknown
}

/// The state at one instant; unknown without a horizon, or where its bounds disagree.
public func sunState(sun: SunPosition, horizon: Horizon?) -> SunState {
  let edge = upperEdge(geometric: sun.geometricElevation)
  if isNight(upperEdge: edge) { return .shade }
  guard let horizon else { return .unknown }
  let bounds = horizonBounds(horizon, azimuth: sun.azimuth)
  // The lower bound first: rounding may put the upper one of a complete direction beside it.
  if edge <= bounds.lower { return .shade }
  return edge > bounds.upper ? .sun : .unknown
}

/// The periods of sun in a day, in order.
public struct SunPeriods: Sendable, Equatable {
  public var periods: [(start: Instant, end: Instant)]

  public init(periods: [(start: Instant, end: Instant)] = []) {
    self.periods = periods
  }

  public static func == (a: SunPeriods, b: SunPeriods) -> Bool {
    a.periods.elementsEqual(b.periods) { $0.start == $1.start && $0.end == $1.end }
  }
}

/// The day's periods of sun; nil: unknown. A period starts at its first millisecond of sun and ends
/// at the first one without.
///
/// Without a horizon the periods are known on one kind of day only, that on which it is always night:
/// there are none (SKY-4).
public func sunPeriods(of day: Day, at p: LatLon, horizon: Horizon?) -> SunPeriods? {
  let state = { (t: Instant) in sunState(sun: sunPosition(at: t, p), horizon: horizon) }
  // LIGHT-2 asks for every period and gap of 1 min. A day at this step costs about 2 ms.
  let step: Int64 = 10_000
  var found = SunPeriods()
  var start: Instant?
  var before = day.start
  var t = day.start
  while t < day.end {
    let now = state(t)
    if now == .unknown { return nil }
    let sunny = now == .sun
    if sunny != (start != nil) {
      // The first millisecond in the new state. At the day's start there is none before it. The
      // search ends beside the change, so it meets an unknown state between sun and shade.
      var (old, new) = (before, t)
      while new - old > 1 {
        let middle = old + (new - old) / 2
        let state = state(middle)
        if state == .unknown { return nil }
        if (state == .sun) == sunny { new = middle } else { old = middle }
      }
      if let begun = start {
        found.periods.append((begun, new))
        start = nil
      } else {
        start = new
      }
    }
    before = t
    // The day's last millisecond is looked at too.
    t = t < day.end - 1 ? min(t + step, day.end - 1) : day.end
  }
  if let start { found.periods.append((start, day.end)) }
  return found
}

/// What a step of the time strip shows (INFO-6).
public enum StepState: UInt8, Sendable, Codable {
  case night
  case sun
  case shade
  case unknown
  case notComputed
}

/// Whether the sun's upper edge is at or below 0° (SKY-4, INFO-6).
public func isNight(at t: Instant, _ p: LatLon) -> Bool {
  isNight(upperEdge: upperEdge(geometric: sunPosition(at: t, p).geometricElevation))
}

/// The one place that says where night begins.
func isNight(upperEdge: Double) -> Bool { upperEdge <= 0 }
