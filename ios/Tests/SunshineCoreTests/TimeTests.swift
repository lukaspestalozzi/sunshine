import Foundation
import SunshineCore
import Testing

/// `2025-12-21T11:00Z` or with seconds, by Foundation's calendar: an oracle beside the app's own arithmetic.
private func utc(_ text: String) -> Instant {
  let full = text.count == 17 ? text.replacingOccurrences(of: "Z", with: ":00Z") : text
  guard let date = ISO8601DateFormatter().date(from: full) else { preconditionFailure("no time: \(text)") }
  return Instant(ms: Int64(date.timeIntervalSince1970) * 1000)
}

private func date(_ year: Int, _ month: Int, _ day: Int) -> CivilDate { CivilDate(year: year, month: month, day: day) }
private func time(_ hour: Int, _ minute: Int) -> WallTime { WallTime(hour: hour, minute: minute) }

private func zone(_ id: String, _ initial: Double, _ rows: [(String, Double)]) -> TableZone {
  TableZone(
    id: id, initialOffset: Int(initial * 3600), rows: rows.map { .init(at: utc($0.0), offset: Int($0.1 * 3600)) })
}

private let zurich = zone(
  "Europe/Zurich", 1, [("2025-03-30T01:00Z", 2), ("2025-10-26T01:00Z", 1), ("2026-03-29T01:00Z", 2)])
/// The clocks go from 00:00 to 01:00, and from 24:00 back to 23:00.
private let beirut = zone("Asia/Beirut", 2, [("2025-03-29T22:00Z", 3), ("2025-10-25T21:00Z", 2)])
/// The clocks go from 02:00 to 02:30.
private let lordHowe = zone("Australia/Lord_Howe", 10.5, [("2025-10-04T15:30Z", 11)])
/// The 30th of December 2011 did not exist.
private let apia = zone("Pacific/Apia", -10, [("2011-12-30T10:00Z", 14)])
/// The clocks went from 00:01 to 01:01, and from 00:01 back to 23:01 of the day before.
private let stJohns = zone("America/St_Johns", -3.5, [("2010-03-14T03:31Z", -2.5), ("2010-11-07T02:31Z", -3.5)])
/// The clocks went from 01:00 back to 00:00.
private let havana = zone("America/Havana", -4, [("2025-11-02T05:00Z", -5)])

struct TimeTests {
  // MARK: The calendar

  @Test func theCalendarIsFoundationsFrom1899To2101() throws {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = try #require(TimeZone(identifier: "UTC"))
    let first = date(1899, 1, 1)
    let start = utc("1899-01-01T00:00Z")
    var previous = addDays(first, -1)
    for n in 0..<(203 * 365) {
      let t = start + Int64(n) * 86_400_000
      let parts = calendar.dateComponents(
        [.year, .month, .day, .weekday], from: Date(timeIntervalSince1970: Double(t.ms) / 1000))
      let day = addDays(first, n)
      let expected = date(try #require(parts.year), try #require(parts.month), try #require(parts.day))
      // Foundation counts from Sunday, 1.
      guard day == expected, civilDate(of: t, in: FixedZone()) == day,
        civilDate(of: t - 1, in: FixedZone()) == previous,
        weekday(day) == (try #require(parts.weekday) + 5) % 7, addDays(day, -n) == first
      else {
        Issue.record("day \(n): \(day), expected \(expected)")
        return
      }
      previous = day
    }
  }

  @Test func theLeapDayComesEveryFourYearsButNotEveryHundred() {
    #expect(addDays(date(2024, 2, 28), 1) == date(2024, 2, 29))
    #expect(addDays(date(2000, 2, 28), 1) == date(2000, 2, 29))
    #expect(addDays(date(2100, 2, 28), 1) == date(2100, 3, 1))
  }

  // MARK: Wall-clock times

  @Test func theClockShowsTheZonesTime() {
    let shown = wallTime(of: utc("2025-12-21T11:03:40Z") + 999, in: zurich)
    #expect(shown.0 == time(12, 3) && shown.second == 40)
    #expect(civilDate(of: utc("2025-12-21T23:00Z"), in: zurich) == date(2025, 12, 22))
    #expect(civilDate(of: utc("2025-12-21T22:59:59Z"), in: zurich) == date(2025, 12, 21))
    let before1970 = wallTime(of: Instant(ms: -1), in: FixedZone())
    #expect(before1970.0 == time(23, 59) && before1970.second == 59)
  }

  @Test func anOrdinaryTimeIsItsInstant() {
    #expect(resolve(date(2025, 12, 21), time(12, 0), in: zurich, keeping: nil) == utc("2025-12-21T11:00Z"))
    #expect(resolve(date(2025, 6, 21), time(12, 0), in: zurich, keeping: nil) == utc("2025-06-21T10:00Z"))
    #expect(
      resolve(date(2025, 6, 21), time(0, 0), in: FixedZone(offset: 14 * 3600), keeping: nil) == utc("2025-06-20T10:00Z")
    )
  }

  @Test func aSkippedTimeMovesForwardByTheGap() {
    #expect(resolve(date(2025, 3, 30), time(1, 59), in: zurich, keeping: nil) == utc("2025-03-30T00:59Z"))
    // 02:00 and 02:30 are 03:00 and 03:30 UTC+2.
    #expect(resolve(date(2025, 3, 30), time(2, 0), in: zurich, keeping: nil) == utc("2025-03-30T01:00Z"))
    #expect(resolve(date(2025, 3, 30), time(2, 30), in: zurich, keeping: nil) == utc("2025-03-30T01:30Z"))
    #expect(resolve(date(2025, 3, 30), time(3, 0), in: zurich, keeping: nil) == utc("2025-03-30T01:00Z"))
    // 00:00 is 01:00.
    #expect(resolve(date(2025, 3, 30), time(0, 0), in: beirut, keeping: nil) == utc("2025-03-29T22:00Z"))
    // 02:10 is 02:40.
    let howe = resolve(date(2025, 10, 5), time(2, 10), in: lordHowe, keeping: nil)
    #expect(wallTime(of: howe, in: lordHowe).0 == time(2, 40))
    // A whole day.
    let samoa = resolve(date(2011, 12, 30), time(12, 0), in: apia, keeping: nil)
    #expect(civilDate(of: samoa, in: apia) == date(2011, 12, 31) && wallTime(of: samoa, in: apia).0 == time(12, 0))
  }

  @Test func aRepeatedTimeIsItsFirstOccurrence() {
    #expect(resolve(date(2025, 10, 26), time(2, 30), in: zurich, keeping: nil) == utc("2025-10-26T00:30Z"))
    #expect(resolve(date(2025, 10, 26), time(2, 0), in: zurich, keeping: nil) == utc("2025-10-26T00:00Z"))
    #expect(resolve(date(2025, 10, 26), time(3, 0), in: zurich, keeping: nil) == utc("2025-10-26T02:00Z"))
    #expect(resolve(date(2025, 10, 25), time(23, 30), in: beirut, keeping: nil) == utc("2025-10-25T20:30Z"))
  }

  @Test func anUnchangedTimeKeepsTheSecondOccurrence() {
    let second = utc("2025-10-26T01:30Z")
    #expect(resolve(date(2025, 10, 26), time(2, 30), in: zurich, keeping: second) == second)
    #expect(resolve(date(2025, 10, 26), time(2, 40), in: zurich, keeping: second) == utc("2025-10-26T00:40Z"))
    #expect(resolve(date(2025, 10, 27), time(2, 30), in: zurich, keeping: second) == utc("2025-10-27T01:30Z"))
  }

  // MARK: Days

  private func hours(_ d: CivilDate, _ zone: TableZone) -> Double {
    let day = day(of: d, in: zone)
    return Double(day.end - day.start) / 3_600_000
  }

  @Test func aDayRunsFromMidnightToMidnight() {
    let day = day(of: date(2025, 12, 21), in: zurich)
    #expect(day == Day(date: date(2025, 12, 21), start: utc("2025-12-20T23:00Z"), end: utc("2025-12-21T23:00Z")))
    #expect(hours(date(2025, 3, 30), zurich) == 23)
    #expect(hours(date(2025, 10, 26), zurich) == 25)
    #expect(hours(date(2025, 10, 5), lordHowe) == 23.5)
  }

  @Test func aDayWhoseMidnightIsSkippedStartsAfterTheGap() {
    #expect(day(of: date(2025, 3, 30), in: beirut).start == utc("2025-03-29T22:00Z"))
    #expect(hours(date(2025, 3, 29), beirut) == 24)
    #expect(hours(date(2025, 3, 30), beirut) == 23)
    // A gap from 23:30 to 00:30: the day starts at 00:30, and not at 01:00.
    let late = zone("Late", 0, [("2025-03-29T23:30Z", 1)])
    #expect(day(of: date(2025, 3, 30), in: late).start == utc("2025-03-29T23:30Z"))
    #expect(resolve(date(2025, 3, 30), time(0, 0), in: late, keeping: nil) == utc("2025-03-30T00:00Z"))
  }

  @Test func aDayWhoseMidnightIsRepeatedStartsAtTheFirst() {
    #expect(day(of: date(2025, 11, 2), in: havana).start == utc("2025-11-02T04:00Z"))
    #expect(hours(date(2025, 11, 2), havana) == 25)
    // The clocks show the hour before midnight twice, and midnight once.
    #expect(hours(date(2025, 10, 25), beirut) == 25)
    #expect(day(of: date(2010, 11, 7), in: stJohns).start == utc("2010-11-07T02:30Z"))
    #expect(hours(date(2010, 11, 7), stJohns) == 25)
  }

  @Test func daysFollowOneAnotherWithoutAGap() {
    for zone in [zurich, beirut, lordHowe, apia, stJohns, havana] {
      for first in [date(2010, 1, 1), date(2011, 1, 1), date(2025, 1, 1)] {
        var last = day(of: addDays(first, -1), in: zone)
        for n in 0..<366 {
          let next = day(of: addDays(first, n), in: zone)
          #expect(next.start == last.end && next.end >= next.start, "\(zone.id) \(next.date)")
          last = next
        }
      }
    }
  }

  // MARK: Steps

  @Test(arguments: [(5, 288, 276, 300), (10, 144, 138, 150), (15, 96, 92, 100), (20, 72, 69, 75), (30, 48, 46, 50)])
  func theStepsAreThoseShorterThanTheDay(minutes: Int, ordinary: Int, spring: Int, autumn: Int) {
    let days = [date(2025, 12, 21), date(2025, 3, 30), date(2025, 10, 26)].map { day(of: $0, in: zurich) }
    #expect(days.map { steps(of: $0, stepMinutes: minutes).count } == [ordinary, spring, autumn])
    let all = steps(of: days[0], stepMinutes: minutes)
    #expect(all[0] == days[0].start && all[1] - all[0] == Int64(minutes) * 60_000)
  }

  @Test func theLastStepMayBeShort() {
    // 23.5 hours are 70.5 steps of 20 min.
    let day = day(of: date(2025, 10, 5), in: lordHowe)
    let all = steps(of: day, stepMinutes: 20)
    #expect(all.count == 71)
    #expect(day.end - all[70] == 600_000)
    #expect(nearestStep(to: day.end - 1, of: day, stepMinutes: 20) == all[70])
    // 12:00 is 690 min after the day's start: a half, which goes to 12:10.
    let noon = resolve(day.date, time(12, 0), in: lordHowe, keeping: nil)
    #expect(wallTime(of: nearestStep(to: noon, of: day, stepMinutes: 20), in: lordHowe).0 == time(12, 10))
  }

  @Test(arguments: [
    (10, "11:04", "11:00"), (10, "11:05", "11:10"), (10, "11:04:59", "11:00"), (10, "22:57", "22:50"),
    (5, "11:02:29", "11:00"), (5, "11:02:30", "11:05"), (30, "11:14", "11:00"), (30, "11:15", "11:30"),
  ])
  func aTimeRoundsToTheNearestStep(minutes: Int, at: String, step: String) {
    let day = day(of: date(2025, 12, 21), in: zurich)
    let t = utc("2025-12-21T\(at)Z")
    #expect(nearestStep(to: t, of: day, stepMinutes: minutes) == utc("2025-12-21T\(step)Z"))
  }

  @Test func outsideTheDayTheFirstAndTheLastStepAreNearest() {
    let day = day(of: date(2025, 12, 21), in: zurich)
    #expect(nearestStep(to: day.start - 86_400_000, of: day, stepMinutes: 5) == day.start)
    #expect(nearestStep(to: day.start - 1, of: day, stepMinutes: 5) == day.start)
    #expect(nearestStep(to: day.end, of: day, stepMinutes: 5) == day.end - 300_000)
    #expect(nearestStep(to: day.end + 86_400_000, of: day, stepMinutes: 5) == day.end - 300_000)
  }

  @Test func aDayThatDoesNotExistHasNoSteps() {
    let day = day(of: date(2011, 12, 30), in: apia)
    #expect(day.start == day.end && steps(of: day, stepMinutes: 5).isEmpty && hourTicks(of: day, in: apia).isEmpty)
    #expect(nearestStep(to: day.start + 1, of: day, stepMinutes: 5) == day.start)
  }

  @Test func theHourTicksLackOrRepeatALabel() {
    let labels = { (d: CivilDate, zone: TableZone) in
      hourTicks(of: day(of: d, in: zone), in: zone).map(\.label).joined(separator: " ")
    }
    let morning = "3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23"
    #expect(labels(date(2025, 12, 21), zurich) == "0 1 2 \(morning)")
    #expect(labels(date(2025, 3, 30), zurich) == "0 1 \(morning)")
    #expect(labels(date(2025, 10, 26), zurich) == "0 1 2 2 \(morning)")
    #expect(labels(date(2025, 3, 30), beirut) == "1 2 \(morning)")
    let ticks = hourTicks(of: day(of: date(2025, 10, 26), in: zurich), in: zurich)
    #expect(ticks[3].0 - ticks[2].0 == 3_600_000)
  }

  // MARK: Texts

  @Test(arguments: [
    (2025, 12, 21, "Sunday 21 Dec"), (2025, 12, 7, "Sunday 7 Dec"), (2025, 1, 13, "Monday 13 Jan"),
    (2025, 2, 11, "Tuesday 11 Feb"), (2025, 3, 13, "Thursday 13 Mar"), (2025, 4, 15, "Tuesday 15 Apr"),
    (2025, 5, 2, "Friday 2 May"), (2025, 6, 21, "Saturday 21 Jun"), (2025, 7, 3, "Thursday 3 Jul"),
    (2025, 8, 4, "Monday 4 Aug"), (2025, 9, 9, "Tuesday 9 Sep"), (2025, 10, 10, "Friday 10 Oct"),
    (2025, 11, 13, "Thursday 13 Nov"), (2025, 12, 24, "Wednesday 24 Dec"), (2000, 1, 1, "Saturday 1 Jan 2000"),
    (2100, 12, 31, "Friday 31 Dec 2100"),
  ])
  func theDateChip(year: Int, month: Int, day: Int, text: String) {
    #expect(dateChipText(date(year, month, day), currentYear: 2025) == text)
  }

  @Test func theTimeCarriesTheOffsetWhereItIsAskedFor() {
    let winter = utc("2025-12-21T07:05Z")
    let summer = utc("2025-06-21T07:05Z")
    let text = { timeText($0, in: zurich, offsetIfDiffersFrom: $1, alwaysOffset: $2) }
    #expect(text(winter, nil, false) == "08:05")
    #expect(text(winter, winter + 60_000, false) == "08:05")
    #expect(text(winter, summer, false) == "08:05 UTC+1")
    #expect(text(summer, winter, false) == "09:05 UTC+2")
    #expect(text(winter, nil, true) == "08:05 UTC+1")
  }

  @Test func aTimeIsRoundedToTheNearestMinute() {
    let text = { timeText(utc($0), in: zurich, offsetIfDiffersFrom: nil, alwaysOffset: false) }
    #expect(text("2025-12-21T07:05:29Z") == "08:05")
    #expect(text("2025-12-21T07:05:30Z") == "08:06")
    #expect(text("2025-12-21T22:59:45Z") == "00:00")
    // The minute that is shown is the first one of summer time.
    let spring = utc("2025-03-30T00:59:45Z")
    #expect(timeText(spring, in: zurich, offsetIfDiffersFrom: nil, alwaysOffset: true) == "03:00 UTC+2")
  }

  @Test(arguments: [
    (0, "UTC"), (3600, "UTC+1"), (19_800, "UTC+5:30"), (-14_400, "UTC-4"), (-12_600, "UTC-3:30"), (45_900, "UTC+12:45"),
    (-1800, "UTC-0:30"), (50_400, "UTC+14"), (2048, "UTC+0:34"),
  ])
  func theOffset(seconds: Int, text: String) {
    #expect(utcOffsetText(seconds: seconds) == text)
  }
}
