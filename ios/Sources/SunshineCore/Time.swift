// Days, wall-clock times and their texts (CLOCK-1 to CLOCK-4, INFO-4, INFO-5).
//
// "Wall" is what the clocks of the zone show, as the milliseconds from 1970-01-01T00:00 to that
// date and time in a day of 24 hours: an instant's milliseconds plus the zone's offset.

private let minuteMs: Int64 = 60_000
private let hourMs: Int64 = 3_600_000
private let dayMs: Int64 = 86_400_000

/// A day of a zone, from its start to the start of the next day (CLOCK-3).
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

// MARK: Days and wall-clock times

public func day(of date: CivilDate, in zone: any ZoneRules) -> Day {
  let start = first(showing: dayNumber(date) * dayMs, in: zone).at
  let end = first(showing: (dayNumber(date) + 1) * dayMs, in: zone).at
  return Day(date: date, start: start, end: end)
}

public func civilDate(of t: Instant, in zone: any ZoneRules) -> CivilDate {
  civilDate(dayNumber: floorDiv(wall(of: t, in: zone), dayMs))
}

public func wallTime(of t: Instant, in zone: any ZoneRules) -> (WallTime, second: Int) {
  let wall = wall(of: t, in: zone)
  let second = Int((wall - floorDiv(wall, dayMs) * dayMs) / 1000)
  return (WallTime(hour: second / 3600, minute: second / 60 % 60), second: second % 60)
}

/// The instant of a wall-clock time on a date (CLOCK-2). `old`: the selected instant before; it is
/// kept when it shows this very date and time, also as a second occurrence (INFO-4).
public func resolve(_ date: CivilDate, _ time: WallTime, in zone: any ZoneRules, keeping old: Instant?) -> Instant {
  if let old, civilDate(of: old, in: zone) == date, wallTime(of: old, in: zone).0 == time { return old }
  let wall = dayNumber(date) * dayMs + Int64(time.hour) * hourMs + Int64(time.minute) * minuteMs
  return first(showing: wall, in: zone).moved
}

private func wall(of t: Instant, in zone: any ZoneRules) -> Int64 { t.ms + Int64(zone.offsetSeconds(at: t)) * 1000 }

/// The first instant at which the zone's clocks show a wall-clock time. Where a clock change skips
/// it, `at` is the first instant after the gap, at which a day starts (CLOCK-3), and `moved` the
/// time moved forward by the gap (CLOCK-2); otherwise both are the instant itself.
private func first(showing wall: Int64, in zone: any ZoneRules) -> (at: Instant, moved: Instant) {
  // No zone is ever a day or more from UTC, so the clocks show the time within a day of `wall`.
  let from = Instant(ms: wall - dayMs)
  var offset = Int64(zone.offsetSeconds(at: from)) * 1000
  for change in zone.transitions(from: from, to: Instant(ms: wall + dayMs)) {
    let shown = Instant(ms: wall - offset)
    if shown < change { return (shown, shown) }
    offset = Int64(zone.offsetSeconds(at: change)) * 1000
    if change.ms + offset > wall { return (change, shown) }
  }
  let shown = Instant(ms: wall - offset)
  return (shown, shown)
}

// MARK: Steps and ticks

/// The starts of the day's steps, in order (CLOCK-4).
public func steps(of day: Day, stepMinutes: Int) -> [Instant] {
  let step = Int64(stepMinutes) * minuteMs
  return stride(from: 0, to: day.end - day.start, by: Int64.Stride(step)).map { day.start + $0 }
}

/// The step of the day that is nearest to an instant; the first or the last one outside the day.
/// An exact half goes to the later step.
public func nearestStep(to t: Instant, of day: Day, stepMinutes: Int) -> Instant {
  let step = Int64(stepMinutes) * minuteMs
  let last = max(0, (day.end - day.start - 1) / step)
  let nearest = floorDiv(t - day.start + step / 2, step)
  return day.start + min(max(nearest, 0), last) * step
}

/// Every 60 real minutes from the day's start, with the hour that the clock shows (INFO-5).
public func hourTicks(of day: Day, in zone: any ZoneRules) -> [(Instant, label: String)] {
  steps(of: day, stepMinutes: 60).map { ($0, label: String(wallTime(of: $0, in: zone).0.hour)) }
}

// MARK: Texts

private let weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
private let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/// `Sunday 21 Dec`, with the year when it is not the current one (INFO-4).
public func dateChipText(_ date: CivilDate, currentYear: Int) -> String {
  let text = "\(weekdays[weekday(date)]) \(date.day) \(months[date.month - 1])"
  return date.year == currentYear ? text : "\(text) \(date.year)"
}

/// `HH:mm`, with the UTC offset when it differs from the one at `ref`, or always. An instant between
/// two minutes is shown as the nearest one, half a minute as the later one.
public func timeText(
  _ t: Instant, in zone: any ZoneRules, offsetIfDiffersFrom ref: Instant?, alwaysOffset: Bool
) -> String {
  let minute = Instant(ms: floorDiv(t.ms + minuteMs / 2, minuteMs) * minuteMs)
  let time = wallTime(of: minute, in: zone).0
  let text = "\(twoDigits(time.hour)):\(twoDigits(time.minute))"
  let offset = zone.offsetSeconds(at: minute)
  let differs = ref.map { zone.offsetSeconds(at: $0) != offset } ?? false
  return alwaysOffset || differs ? "\(text) \(utcOffsetText(seconds: offset))" : text
}

/// `UTC`, `UTC+1`, `UTC+5:30`. The seconds of a zone's oldest offsets are left out.
public func utcOffsetText(seconds: Int) -> String {
  let minutes = abs(seconds) / 60
  if minutes == 0 { return "UTC" }
  let hours = "UTC\(seconds < 0 ? "-" : "+")\(minutes / 60)"
  return minutes % 60 == 0 ? hours : "\(hours):\(twoDigits(minutes % 60))"
}

private func twoDigits(_ n: Int) -> String { n < 10 ? "0\(n)" : String(n) }

// MARK: The calendar

public func addDays(_ d: CivilDate, _ n: Int) -> CivilDate { civilDate(dayNumber: dayNumber(d) + Int64(n)) }

/// 0 for Monday to 6 for Sunday.
public func weekday(_ d: CivilDate) -> Int {
  // Day 0, 1970-01-01, was a Thursday.
  let days = dayNumber(d) + 3
  return Int(days - floorDiv(days, 7) * 7)
}

// The days of the Gregorian calendar repeat every 400 years, which are 146 097 days. A year that
// starts on 1 March ends with the leap day, and its months follow one formula: month m (0 = March)
// starts on day (153 m + 2) / 5.

/// Days since 1970-01-01.
private func dayNumber(_ d: CivilDate) -> Int64 {
  let year = Int64(d.month > 2 ? d.year : d.year - 1)
  let month = Int64(d.month > 2 ? d.month - 3 : d.month + 9)
  let leapDays = floorDiv(year, 4) - floorDiv(year, 100) + floorDiv(year, 400)
  return year * 365 + leapDays + (153 * month + 2) / 5 + Int64(d.day) - 1 - daysTo1970
}

private func civilDate(dayNumber: Int64) -> CivilDate {
  let days = dayNumber + daysTo1970
  let cycle = floorDiv(days, 146_097)
  let day = days - cycle * 146_097
  // The leap days before `day` in the cycle taken out, every year has 365 days.
  let year = (day - day / 1460 + day / 36_524 - day / 146_096) / 365
  let dayOfYear = day - (year * 365 + year / 4 - year / 100)
  let month = (5 * dayOfYear + 2) / 153
  return CivilDate(
    year: Int(cycle * 400 + year + (month < 10 ? 0 : 1)), month: Int(month < 10 ? month + 3 : month - 9),
    day: Int(dayOfYear - (153 * month + 2) / 5 + 1))
}

/// From 0000-03-01 to 1970-01-01.
private let daysTo1970: Int64 = 719_468

/// The quotient rounded down, also for instants before 1970; `b` is positive.
private func floorDiv(_ a: Int64, _ b: Int64) -> Int64 { a >= 0 ? a / b : (a + 1) / b - 1 }
