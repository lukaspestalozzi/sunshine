// The rules of the device's time zone (CLOCK-1).
import Foundation
import SunshineCore

public struct DeviceZone: ZoneRules {
  private let zone: TimeZone

  public init(_ zone: TimeZone) { self.zone = zone }

  public var id: String { zone.identifier }

  public func offsetSeconds(at t: Instant) -> Int { zone.secondsFromGMT(for: date(t)) }

  public func transitions(from: Instant, to: Instant) -> [Instant] {
    var found: [Instant] = []
    // The next transition after an instant: one at `from` itself comes after the millisecond before.
    var at = date(from - 1)
    while let next = zone.nextDaylightSavingTimeTransition(after: at), next > at, next < date(to) {
      let change = instant(next)
      if offsetSeconds(at: change) != offsetSeconds(at: change - 1) { found.append(change) }
      at = next
    }
    return found
  }

  private func date(_ t: Instant) -> Date { Date(timeIntervalSince1970: Double(t.ms) / 1000) }
  private func instant(_ d: Date) -> Instant { Instant(ms: Int64((d.timeIntervalSince1970 * 1000).rounded())) }
}
