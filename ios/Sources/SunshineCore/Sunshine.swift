// LIGHT-1 to LIGHT-3. Stubs: package 20 writes the bodies.

public enum SunState: UInt8, Sendable, Codable { case sun, shade, unknown }
public func sunState(sun: SunPosition, horizon: Horizon?) -> SunState { .unknown }

public struct SunPeriods: Sendable, Equatable {
  public var periods: [(start: Instant, end: Instant)]

  public init(periods: [(start: Instant, end: Instant)]) {
    self.periods = periods
  }

  public static func == (a: SunPeriods, b: SunPeriods) -> Bool {
    a.periods.elementsEqual(b.periods) { $0.start == $1.start && $0.end == $1.end }
  }
}

public func sunPeriods(of day: Day, at p: LatLon, horizon: Horizon?) -> SunPeriods? { nil }
