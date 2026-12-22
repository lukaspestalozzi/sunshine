import SunshineCore

/// The timers and motions of a clock that somebody else moves: one queue, ordered by the instant at
/// which an entry is due and, at the same instant, by the order of scheduling. `SimulatedClock` and
/// the manual clock of the unit tests are built on it. It is a value: its owner guards it, asks
/// what is due, and runs the closure that it gets outside its lock.
public struct TimerQueue: Sendable {
  public typealias ID = UInt64

  /// A motion gets one entry per 1/60 s (design D5.2).
  public static let framesPerSecond = 60

  private enum Action: Sendable {
    case once(@MainActor () -> Void)
    /// `next`: the number of the frame that is due, counted from 1.
    case motion(start: Instant, ms: Int64, next: Int64, frame: @MainActor (Double) -> Void)
  }

  private struct Entry: Sendable {
    /// Also the entry's place among those of one instant: a motion keeps it for all its frames, as
    /// if they had all been scheduled when it began.
    var id: ID
    var due: Instant
    var label: String
    var action: Action
  }

  /// By `(due, id)`, the first due last, so that taking it is cheap.
  private var entries: [Entry] = []
  private var lastID: ID = 0

  public init() {}

  public var isEmpty: Bool { entries.isEmpty }

  /// The instant and the label of the entry that is due next.
  public var next: (due: Instant, label: String)? {
    entries.last.map { ($0.due, $0.label) }
  }

  /// The labels of all entries, in the order in which they are due.
  public var labels: [String] { entries.reversed().map(\.label) }

  public mutating func after(_ ms: Int64, from now: Instant, _ label: String, _ fire: @escaping @MainActor () -> Void)
    -> ID
  {
    let id = newID()
    insert(Entry(id: id, due: now + max(0, ms), label: label, action: .once(fire)))
    return id
  }

  public mutating func animate(
    _ ms: Int64, from now: Instant, _ label: String, _ frame: @escaping @MainActor (Double) -> Void
  ) -> ID {
    let id = newID()
    insertFrame(1, id: id, start: now, ms: max(0, ms), label: label, frame: frame)
    return id
  }

  /// Removes an entry, a motion with all its frames; does nothing when it has ended.
  public mutating func cancel(_ id: ID) {
    entries.removeAll { $0.id == id }
  }

  public mutating func removeAll() {
    entries.removeAll()
  }

  /// Takes the first entry that is due at or before `now`, and gives what it calls. A motion's next
  /// frame is in the queue before this one is called, so the call can cancel it.
  public mutating func takeDue(at now: Instant) -> (label: String, call: @MainActor () -> Void)? {
    guard let entry = entries.last, entry.due <= now else { return nil }
    entries.removeLast()
    switch entry.action {
    case .once(let fire):
      return (entry.label, fire)
    case .motion(let start, let ms, let number, let frame):
      guard entry.due < start + ms else { return (entry.label, { frame(1) }) }
      insertFrame(number + 1, id: entry.id, start: start, ms: ms, label: entry.label, frame: frame)
      let progress = Double(entry.due - start) / Double(ms)
      return (entry.label, { frame(progress) })
    }
  }

  private mutating func newID() -> ID {
    lastID += 1
    return lastID
  }

  /// Frame n is due n/60 s after the start, to the nearest millisecond, the last one at the end.
  private mutating func insertFrame(
    _ number: Int64, id: ID, start: Instant, ms: Int64, label: String, frame: @escaping @MainActor (Double) -> Void
  ) {
    let rate = Int64(Self.framesPerSecond)
    let offset = min(ms, (number * 1000 + rate / 2) / rate)
    insert(
      Entry(
        id: id, due: start + offset, label: label,
        action: .motion(start: start, ms: ms, next: number, frame: frame)))
  }

  private mutating func insert(_ entry: Entry) {
    // The first index whose entry is due before the new one.
    var low = 0
    var high = entries.count
    while low < high {
      let middle = (low + high) / 2
      let other = entries[middle]
      if (other.due, other.id) > (entry.due, entry.id) { low = middle + 1 } else { high = middle }
    }
    entries.insert(entry, at: low)
  }
}
