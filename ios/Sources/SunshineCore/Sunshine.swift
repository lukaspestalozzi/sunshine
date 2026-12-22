// Sun or shade at a position (LIGHT-1 to LIGHT-3, SKY-4). Stub: package 20 writes the bodies.

public enum SunState: UInt8, Sendable, Codable {
  case sun
  case shade
  case unknown
}

/// The state at one instant; unknown without a horizon, or where its bounds disagree.
public func sunState(sun: SunPosition, horizon: Horizon?) -> SunState { .unknown }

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

/// The day's periods of sun; nil: unknown.
public func sunPeriods(of day: Day, at p: LatLon, horizon: Horizon?) -> SunPeriods? { nil }

/// What a step of the time strip shows (INFO-6).
public enum StepState: UInt8, Sendable, Codable {
  case night
  case sun
  case shade
  case unknown
  case notComputed
}

/// Whether the sun's upper edge is at or below 0° (INFO-6).
public func isNight(at t: Instant, _ p: LatLon) -> Bool { false }
