import Foundation
import SunshineCore

/// The device's zone of a case and the times that the case writes in it (README 2.3). The runner
/// reads them itself, by the zone's rules alone, so that a fault in the app's own days and times
/// cannot move an expected value with it.
struct CaseClock: Sendable {
  let date: CivilDate
  let zone: TableZone

  static let hourMs: Int64 = 3_600_000
  static let dayMs: Int64 = 24 * hourMs

  /// `date` as `YYYY-MM-DD`, `zone` as an IANA id.
  init(date text: String, zone id: String) throws {
    guard let match = text.wholeMatch(of: /(\d{4})-(\d{2})-(\d{2})/), let year = Int(match.1), let month = Int(match.2),
      let day = Int(match.3)
    else { throw CaseFailure.malformed("the date `\(text)` is not written YYYY-MM-DD") }
    let date = CivilDate(year: year, month: month, day: day)
    guard Self.date(ofDay: Self.dayNumber(date)) == date else {
      throw CaseFailure.malformed("the date `\(text)` does not exist")
    }
    guard let zone = TimeZone(identifier: id) else { throw CaseFailure.malformed("the zone `\(id)` is unknown") }
    self.date = date
    self.zone = Self.table(zone, id: id, around: Instant(ms: Self.dayNumber(date) * Self.dayMs))
  }

  /// The zone's offsets as a table, from 400 days before to 400 days after an instant: the system's
  /// own offsets, read every 6 hours, each change then found to the millisecond.
  static func table(_ zone: TimeZone, id: String, around t: Instant) -> TableZone {
    let offset = { (ms: Int64) in zone.secondsFromGMT(for: Date(timeIntervalSince1970: Double(ms) / 1000)) }
    var rows: [TableZone.Transition] = []
    var at = t.ms - 400 * dayMs
    var current = offset(at)
    let initial = current
    while at < t.ms + 400 * dayMs {
      let next = at + 6 * hourMs
      if offset(next) != current {
        var before = at
        var after = next
        while after - before > 1 {
          let middle = (before + after) / 2
          if offset(middle) == current { before = middle } else { after = middle }
        }
        current = offset(after)
        rows.append(.init(at: Instant(ms: after), offset: current))
        at = after
      } else {
        at = next
      }
    }
    return TableZone(id: id, initialOffset: initial, rows: rows)
  }

  /// Days since 1970-01-01.
  static func dayNumber(_ d: CivilDate) -> Int64 {
    let y = d.month <= 2 ? d.year - 1 : d.year
    let era = (y >= 0 ? y : y - 399) / 400
    let yearOfEra = y - era * 400
    let dayOfYear = (153 * (d.month + (d.month > 2 ? -3 : 9)) + 2) / 5 + d.day - 1
    return Int64(era * 146097 + yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear - 719468)
  }

  static func date(ofDay number: Int64) -> CivilDate {
    let z = Int(number) + 719468
    let era = (z >= 0 ? z : z - 146096) / 146097
    let dayOfEra = z - era * 146097
    let yearOfEra = (dayOfEra - dayOfEra / 1460 + dayOfEra / 36524 - dayOfEra / 146096) / 365
    let dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100)
    let shifted = (5 * dayOfYear + 2) / 153
    let month = shifted < 10 ? shifted + 3 : shifted - 9
    return CivilDate(
      year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month: month, day: dayOfYear - (153 * shifted + 2) / 5 + 1)
  }

  /// The instants at which the zone's clock shows a time, given in milliseconds as if at UTC.
  private func instants(ofWall wall: Int64) -> [Instant] {
    let offsets = Set([zone.initialOffset] + zone.rows.map(\.offset))
    return offsets.map { (offset: $0, at: Instant(ms: wall - Int64($0) * 1000)) }
      .filter { zone.offsetSeconds(at: $0.at) == $0.offset }.map(\.at).sorted()
  }

  /// `HH:MM` or `HH:MM:SS`, with or without the offset in effect; `24:00` is the end of the day.
  func instant(_ text: String) throws -> Instant {
    let form = /(\d{2}):(\d{2})(?::(\d{2}))?(?: UTC(?:([+\-−])(\d{1,2})(?::(\d{2}))?)?)?/
    guard let m = text.wholeMatch(of: form), let hour = Int(m.1), let minute = Int(m.2),
      let second = Int(m.3 ?? "00"), minute < 60, second < 60, hour < 24 || (hour, minute, second) == (24, 0, 0)
    else { throw CaseFailure.malformed("`\(text)` is no time") }
    let wall = Self.dayNumber(date) * Self.dayMs + Int64((hour * 60 + minute) * 60 + second) * 1000
    var found = instants(ofWall: wall)
    if text.contains("UTC") {
      let size = (Int(m.5 ?? "0") ?? 0) * 3600 + (Int(m.6 ?? "0") ?? 0) * 60
      let offset = m.4 == nil || m.4 == "+" ? size : -size
      found = found.filter { zone.offsetSeconds(at: $0) == offset }
      guard found.count == 1 else {
        throw CaseFailure.malformed("`\(text)` does not occur in \(zone.id) on \(date)")
      }
    } else if hour == 24 {
      // The next midnight, or the first instant after the gap that skips it (CLOCK-3).
      if found.isEmpty, let gap = zone.rows.first(where: { $0.at.ms + Int64($0.offset) * 1000 > wall }) {
        found = [gap.at]
      }
      guard let first = found.first else { throw CaseFailure.malformed("\(date) has no end in \(zone.id)") }
      return first
    }
    guard found.count == 1 else {
      throw CaseFailure.malformed(
        "`\(text)` occurs \(found.isEmpty ? "never" : "twice") in \(zone.id) on \(date) and has no offset")
    }
    return found[0]
  }

  /// An instant as the report shows it: `HH:MM:SS UTC+1`, with the date where it is another one.
  func shown(_ t: Instant) -> String {
    let offset = zone.offsetSeconds(at: t)
    let wall = t.ms + Int64(offset) * 1000
    let day = wall >= 0 ? wall / Self.dayMs : (wall - Self.dayMs + 1) / Self.dayMs
    let seconds = Int((wall - day * Self.dayMs) / 1000)
    let two = { (n: Int) in n < 10 ? "0\(n)" : "\(n)" }
    let size = abs(offset) / 60
    var text = "\(two(seconds / 3600)):\(two(seconds / 60 % 60)):\(two(seconds % 60)) UTC"
    if offset != 0 { text += "\(offset < 0 ? "-" : "+")\(size / 60)\(size % 60 == 0 ? "" : ":\(two(size % 60))")" }
    let other = Self.date(ofDay: day)
    return other == date ? text : "\(other) \(text)"
  }
}
