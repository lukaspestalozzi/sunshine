// The value types that every module shares (design D4.1), and `CancelFlag`, which the seam hands
// to every computation. Core holds no clock, no thread and no storage: what it needs of the device
// (the zone's rules, whether a computation is still wanted) comes in as a value.

/// A position in degrees, north and east positive (EARTH-1).
public struct LatLon: Hashable, Sendable, Codable {
  public var lat: Double
  public var lon: Double

  public init(lat: Double, lon: Double) {
    self.lat = lat
    self.lon = lon
  }
}

/// A tile of a server of SRC-1, written `z/x/y`.
public struct TileKey: Hashable, Sendable, Codable, CustomStringConvertible {
  public var z: Int
  public var x: Int
  public var y: Int

  public init(z: Int, x: Int, y: Int) {
    self.z = z
    self.x = x
    self.y = y
  }

  /// Reads `z/x/y`: three whole numbers, nothing else.
  public init?(_ text: String) {
    let parts = text.split(separator: "/", omittingEmptySubsequences: false).map { Int($0) }
    guard parts.count == 3, let z = parts[0], let x = parts[1], let y = parts[2] else { return nil }
    self.init(z: z, x: x, y: y)
    guard description == text else { return nil }
  }

  public var description: String { "\(z)/\(x)/\(y)" }
}

/// The two kinds of tiles that the app requests and keeps (REG-1).
public enum TileKind: String, Sendable, Codable, CaseIterable {
  case map
  case elevation
}

/// An instant: milliseconds since 1970-01-01T00:00:00Z.
public struct Instant: Hashable, Comparable, Sendable, Codable {
  public var ms: Int64

  public init(ms: Int64) {
    self.ms = ms
  }

  public static func < (a: Instant, b: Instant) -> Bool { a.ms < b.ms }

  /// The instant `ms` milliseconds later.
  public static func + (a: Instant, ms: Int64) -> Instant { Instant(ms: a.ms + ms) }

  /// The instant `ms` milliseconds earlier.
  public static func - (a: Instant, ms: Int64) -> Instant { Instant(ms: a.ms - ms) }

  /// The milliseconds from `b` to `a`.
  public static func - (a: Instant, b: Instant) -> Int64 { a.ms - b.ms }
}

/// A date of the Gregorian calendar, `YYYY-MM-DD`.
public struct CivilDate: Hashable, Comparable, Sendable, Codable, CustomStringConvertible {
  public var year: Int
  public var month: Int
  public var day: Int

  public init(year: Int, month: Int, day: Int) {
    self.year = year
    self.month = month
    self.day = day
  }

  public static func < (a: CivilDate, b: CivilDate) -> Bool {
    (a.year, a.month, a.day) < (b.year, b.month, b.day)
  }

  public var description: String {
    let padded = { (n: Int, width: Int) in
      let digits = String(n)
      return String(repeating: "0", count: max(0, width - digits.count)) + digits
    }
    return "\(padded(year, 4))-\(padded(month, 2))-\(padded(day, 2))"
  }
}

/// A reading of a 24-hour clock.
public struct WallTime: Hashable, Sendable, Codable {
  public var hour: Int
  public var minute: Int

  public init(hour: Int, minute: Int) {
    self.hour = hour
    self.minute = minute
  }
}

/// The rules of the device's time zone, given through the seam (CLOCK-1).
public protocol ZoneRules: Sendable {
  /// The IANA id, such as `Europe/Zurich`.
  var id: String { get }
  /// The offset from UTC that holds at an instant, in seconds, east positive.
  func offsetSeconds(at t: Instant) -> Int
  /// The instants in `[from, to)` at which the offset changes, in order.
  func transitions(from: Instant, to: Instant) -> [Instant]
}

/// A zone with one offset for ever, for tests and for cases without a zone.
public struct FixedZone: ZoneRules, Hashable, Codable {
  public let id: String
  public let offset: Int

  /// `offset`: seconds east of UTC.
  public init(id: String = "UTC", offset: Int = 0) {
    self.id = id
    self.offset = offset
  }

  public func offsetSeconds(at t: Instant) -> Int { offset }
  public func transitions(from: Instant, to: Instant) -> [Instant] { [] }
}

/// A zone as a table of its transitions, for the cases and for the simulated device: a value that
/// can be written by a program that knows the zone and read by one that does not.
public struct TableZone: ZoneRules, Hashable, Codable {
  /// From `at` on, the offset is `offset` seconds.
  public struct Transition: Hashable, Sendable, Codable {
    public var at: Instant
    public var offset: Int

    public init(at: Instant, offset: Int) {
      self.at = at
      self.offset = offset
    }
  }

  public let id: String
  /// The offset before the first row.
  public let initialOffset: Int
  /// The rows by time; each one's offset differs from the one before it.
  public let rows: [Transition]

  /// The rows may come in any order. A row that changes nothing is dropped, so that `transitions`
  /// gives changes only; of two rows at one instant the later one counts.
  public init(id: String, initialOffset: Int, rows: [Transition]) {
    self.id = id
    self.initialOffset = initialOffset
    var kept: [Transition] = []
    let ordered = rows.enumerated().sorted { ($0.element.at, $0.offset) < ($1.element.at, $1.offset) }
    for (_, row) in ordered {
      if kept.last?.at == row.at { kept.removeLast() }
      if row.offset != kept.last?.offset ?? initialOffset { kept.append(row) }
    }
    self.rows = kept
  }

  public func offsetSeconds(at t: Instant) -> Int {
    let next = firstRow(after: t)
    return next == 0 ? initialOffset : rows[next - 1].offset
  }

  public func transitions(from: Instant, to: Instant) -> [Instant] {
    guard from < to else { return [] }
    // The first row at or after `from`: the first after the millisecond before it.
    let first = firstRow(after: from - 1)
    return rows[first...].prefix { $0.at < to }.map(\.at)
  }

  /// The index of the first row whose instant is after `t`, by bisection.
  private func firstRow(after t: Instant) -> Int {
    var low = 0
    var high = rows.count
    while low < high {
      let middle = (low + high) / 2
      if rows[middle].at <= t { low = middle + 1 } else { high = middle }
    }
    return low
  }
}

/// Whether a computation is still wanted. A long computation reads it now and then and stops when
/// it is cancelled; its result is then dropped.
public struct CancelFlag: Sendable {
  private let read: @Sendable () -> Bool

  /// `read` is called from the computing thread, often: it must be cheap and safe from any thread.
  public init(_ read: @escaping @Sendable () -> Bool) {
    self.read = read
  }

  /// A computation that nobody cancels.
  public static let never = CancelFlag { false }

  public var isCancelled: Bool { read() }
}
