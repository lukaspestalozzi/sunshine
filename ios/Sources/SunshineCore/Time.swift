// CLOCK-1 to CLOCK-4, INFO-4, INFO-5. Stubs: package 14 writes the bodies.

public struct Day: Sendable {
  public var date: CivilDate
  public var start: Instant
  public var end: Instant

  public init(date: CivilDate, start: Instant, end: Instant) {
    self.date = date
    self.start = start
    self.end = end
  }
}

public func day(of date: CivilDate, in zone: any ZoneRules) -> Day {
  Day(date: date, start: Instant(ms: 0), end: Instant(ms: 0))
}
public func steps(of day: Day, stepMinutes: Int) -> [Instant] { [] }
