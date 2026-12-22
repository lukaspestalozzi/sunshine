// Days, wall-clock times and their texts (CLOCK-1 to CLOCK-4, INFO-4, INFO-5). Stub: package 14
// writes the bodies.

/// A day of a zone, from its start to the start of the next day (CLOCK-2).
public struct Day: Sendable, Hashable {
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

public func civilDate(of t: Instant, in zone: any ZoneRules) -> CivilDate { CivilDate(year: 1970, month: 1, day: 1) }

public func wallTime(of t: Instant, in zone: any ZoneRules) -> (WallTime, second: Int) {
  (WallTime(hour: 0, minute: 0), second: 0)
}

/// The instant of a wall-clock time on a date (CLOCK-2). `old`: the selected instant before; it is
/// kept when it shows this very date and time, also as a second occurrence (INFO-4).
public func resolve(_ date: CivilDate, _ time: WallTime, in zone: any ZoneRules, keeping old: Instant?) -> Instant {
  old ?? Instant(ms: 0)
}

/// The starts of the day's steps, in order (CLOCK-4).
public func steps(of day: Day, stepMinutes: Int) -> [Instant] { [] }

/// The step of the day that is nearest to an instant; the first or the last one outside the day.
public func nearestStep(to t: Instant, of day: Day, stepMinutes: Int) -> Instant { t }

/// Every 60 real minutes from the day's start, with the hour that the clock shows (INFO-5).
public func hourTicks(of day: Day, in zone: any ZoneRules) -> [(Instant, label: String)] { [] }

/// `Sunday 21 Dec`, with the year when it is not the current one (INFO-4).
public func dateChipText(_ date: CivilDate, currentYear: Int) -> String { "" }

/// `HH:mm`, with the UTC offset when it differs from the one at `ref`, or always.
public func timeText(
  _ t: Instant, in zone: any ZoneRules, offsetIfDiffersFrom ref: Instant?, alwaysOffset: Bool
) -> String { "" }

/// `UTC`, `UTC+1`, `UTC+5:30`.
public func utcOffsetText(seconds: Int) -> String { "" }

public func addDays(_ d: CivilDate, _ n: Int) -> CivilDate { d }

/// 0 for Monday to 6 for Sunday.
public func weekday(_ d: CivilDate) -> Int { 0 }
