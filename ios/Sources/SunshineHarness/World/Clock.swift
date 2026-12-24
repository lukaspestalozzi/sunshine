import Foundation
import SunshineAgent
import SunshineCore

/// The clock S of STEPS section 5 on the driver's side: it advances from one due instant to the next
/// and waits for idle at each (design D5.4). Trust-critical (QA-8).
extension World {
  /// STEPS 5.4: more due instants in one advance are a runaway timer.
  static let mostDueInstants = 100_000

  /// Advances S by the duration.
  public func advance(byMs ms: Int64) async throws { try await advance(to: now + ms) }

  /// The settle second σ (STEPS 5.3).
  public func settleSecond() async throws {
    if isRunning { try await advance(byMs: 1000) }
  }

  /// Advances S to an instant, through every instant at which a timer of the app or an answer is
  /// due. At each, the timers fire first and then the answers arrive, in the order of sending.
  public func advance(to end: Instant) async throws { try await advance(to: end) { false } }

  /// As above, but stops where `isThere` holds after everything due at an instant has happened.
  func advance(to end: Instant, until isThere: @MainActor () -> Bool) async throws {
    guard end >= now else {
      throw StepError("the clock is past that: it is \(describe(now)), not \(describe(end))")
    }
    try await settle()
    var passed = 0
    while !isThere() {
      let due = [isRunning ? try await device.side.nextDue() : nil, servers.nextDue].compactMap { $0 }.min()
      guard let due, due <= end else {
        try await setTime(end)
        return
      }
      passed += 1
      guard passed <= Self.mostDueInstants else {
        throw StepError("more than \(Self.mostDueInstants) instants were due in one advance: a timer runs away")
      }
      try await setTime(due, isLast: false)
    }
    try await settle()
  }

  private func setTime(_ s: Instant, isLast: Bool = true) async throws {
    now = max(now, s)
    state.now = now
    if isRunning { try await device.side.setTime(now) }
    try await settle(isLast: isLast)
  }

  /// Waits, in real time, until the app is idle (STEPS 5.2, design D5.3), and answers on the way what
  /// is due at S. Fails when the step has waited up to its limit, and names what the app was still doing.
  /// `isLast` false: S moves on next, so the simulator need not have shown what the app drew.
  public func settle(isLast: Bool = true) async throws {
    // The screen is waited for once, when nothing else is left.
    var hasSettled = false
    let before = waited
    let begin = ContinuousClock.now
    defer { waited = before + begin.duration(to: .now) }
    while isRunning {
      waited = before + begin.duration(to: .now)
      let left = stepLimitMs - waitedMs()
      // One reading more after the limit: it names what is busy.
      let report = try await device.side.idle(limitMs: max(0, left), isLast: isLast && hasSettled)
      try await take(report.events)
      if left <= 0, report.outcome == .idle {
        isAtLimit = true
        throw StepError("the app took longer than \(stepLimitMs / 1000) s to be idle")
      }
      switch report.outcome {
      case .limit:
        if try await computesADay() { continue }
        isAtLimit = true
        let busy = report.busy.isEmpty ? "nothing that it names" : report.busy.joined(separator: ", ")
        throw StepError("not idle within \(stepLimitMs / 1000) s; busy: \(busy)")
      case .processEnding:
        try await processEndsWhileStoring()
        return
      case .idle:
        if try await answerWhatIsDue() || !report.events.isEmpty {
          hasSettled = false
        } else if let violation = violations.first {
          throw StepError(violation)
        } else if hasSettled || !isLast {
          return
        } else {
          hasSettled = true
        }
      }
    }
  }

  /// STEPS 5.5: a step whose limit comes while the app computes a `Sun & shade` day gets the longer
  /// limit of D6.8, once.
  private func computesADay() async throws -> Bool {
    guard stepLimitMs == StepLimits.step, let last = try await records().computations.last,
      case .overlay = last.kind
    else { return false }
    stepLimitMs = StepLimits.wholeDay
    return true
  }

  /// So many deliveries go to the app in one message.
  private static let deliveriesAtOnce = 64

  private func deliver(_ all: [HttpDelivery]) async throws {
    for first in stride(from: 0, to: all.count, by: Self.deliveriesAtOnce) {
      try await device.side.deliver(Array(all[first..<min(first + Self.deliveriesAtOnce, all.count)]))
    }
  }

  /// Delivers every answer that is due at S, in the order of sending; false: none was.
  private func answerWhatIsDue() async throws -> Bool {
    var any = false
    var due: [HttpDelivery] = []
    while let next = servers.takeDue(at: now) {
      any = true
      guard let id = sideIDs[next.request.index] else { continue }
      let what: HttpDelivery.What
      switch next.outcome {
      case .answer(let status, let headers, let body):
        log.end(next.request.index, .answered(status: status), at: now)
        what = .answer(status: status, headers: headers, body: Blob(body))
      case .failure(let failure):
        log.end(next.request.index, .failed(failure), at: now)
        what = .failure(failure)
      case .silence, .refused: continue
      }
      due.append(HttpDelivery(request: id, what: what))
    }
    try await deliver(due)
    return any
  }

  private func take(_ events: [SideEvent]) async throws {
    var deliveries: [HttpDelivery] = []
    for event in events {
      switch event {
      case .request(let id, let url, let headers, let at):
        let request = log.add(url: url, headers: headers, at: at, launch: launches.count)
        sideIDs[request.index] = id
        guard request.server != nil else {
          violations.append("the app sent a request to another host: \(url) (NETW-1, STEPS 4.7)")
          log.end(request.index, .failed(.network), at: now)
          deliveries.append(HttpDelivery(request: id, what: .failure(.network)))
          continue
        }
        do {
          if try servers.take(request, connectivity: state.connectivity, now: now) {
            deliveries.append(HttpDelivery(request: id, what: .connected))
          }
        } catch let error as StepError {
          violations.append(error.description)
          deliveries.append(HttpDelivery(request: id, what: .failure(.network)))
        }
      case .cancelled(let id, let at):
        // The latest request with that number: the numbers begin again with a new process.
        guard let index = sideIDs.filter({ $0.value == id }).keys.max() else { continue }
        log.end(index, .cancelled, at: at)
        servers.drop(index)
      case .opened(let address): openedAddresses.append(address)
      case .appSettingsOpened: appSettingsOpened += 1
      case .processEnding(let tile): endingTile = tile
      }
    }
    try await deliver(deliveries)
  }
}

/// The zones of the simulated device, from Foundation's rules (design D5.2).
public enum Zones {
  /// The offsets of a zone from 1900 to 2100 as a table.
  public static func table(_ id: String) throws -> TableZone {
    guard let zone = TimeZone(identifier: id) else { throw StepError("no time zone \(id)") }
    let end = Date(timeIntervalSince1970: 4_102_444_800)
    var at = Date(timeIntervalSince1970: -2_208_988_800)
    let first = zone.secondsFromGMT(for: at)
    var rows: [TableZone.Transition] = []
    while let next = zone.nextDaylightSavingTimeTransition(after: at), next < end, next > at {
      rows.append(
        .init(at: Instant(ms: Int64(next.timeIntervalSince1970 * 1000)), offset: zone.secondsFromGMT(for: next)))
      at = next
    }
    return TableZone(id: id, initialOffset: first, rows: rows)
  }

  /// The instants at which the zone's clocks show a time of a date: none in a gap, two in an overlap.
  public static func instants(_ date: CivilDate, _ time: WrittenTime, in zone: any ZoneRules) -> [Instant] {
    let wall = Instant(
      ms: (daysSince1970(date) * 86_400 + Int64(time.hour * 3600 + time.minute * 60 + time.second)) * 1000)
    let near = [wall - 86_400_000, wall, wall + 86_400_000].map { zone.offsetSeconds(at: $0) }
    return Set(near).map { offset in (offset, wall - Int64(offset) * 1000) }
      .filter { offset, t in zone.offsetSeconds(at: t) == offset && (time.offset == nil || time.offset == offset) }
      .map(\.1).sorted()
  }

  /// The date and the seconds of the day that the zone's clocks show.
  public static func wallClock(_ t: Instant, in zone: any ZoneRules) -> (CivilDate, seconds: Int) {
    let seconds = Int64((Double(t.ms) / 1000).rounded(.down)) + Int64(zone.offsetSeconds(at: t))
    let day = Int64((Double(seconds) / 86_400).rounded(.down))
    return (civilDate(day), Int(seconds - day * 86_400))
  }

  /// Howard Hinnant's algorithms for the Gregorian calendar.
  static func daysSince1970(_ d: CivilDate) -> Int64 {
    let y = d.month <= 2 ? d.year - 1 : d.year
    let era = (y >= 0 ? y : y - 399) / 400
    let yearOfEra = y - era * 400
    let dayOfYear = (153 * (d.month + (d.month > 2 ? -3 : 9)) + 2) / 5 + d.day - 1
    let dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear
    return Int64(era * 146_097 + dayOfEra - 719_468)
  }

  static func civilDate(_ day: Int64) -> CivilDate {
    let z = Int(day) + 719_468
    let era = (z >= 0 ? z : z - 146_096) / 146_097
    let dayOfEra = z - era * 146_097
    let yearOfEra = (dayOfEra - dayOfEra / 1460 + dayOfEra / 36_524 - dayOfEra / 146_096) / 365
    let dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100)
    let shifted = (5 * dayOfYear + 2) / 153
    let month = shifted < 10 ? shifted + 3 : shifted - 9
    return CivilDate(
      year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month: month, day: dayOfYear - (153 * shifted + 2) / 5 + 1)
  }
}
