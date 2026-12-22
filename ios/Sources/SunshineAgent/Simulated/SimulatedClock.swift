import SunshineCore
import SunshinePlatform
import Synchronization

/// The clock S of STEPS section 5, in place of the device's (design D5.2). Trust-critical (QA-8).
///
/// Nothing fires by itself. The driver owns S: it reads `nextDue`, calls `advance(to:)` with that
/// instant or an earlier one of its own, waits until the app is idle, and goes on (STEPS 5.4).
/// While it waits it calls `fireDue()` and `runFrame()`, because a timer that is due at the current
/// S, a redraw that follows input and a transition are work that needs no S (STEPS 5.2).
///
/// What the app calls (`Clock`) is safe from any thread; what the driver calls is on the main actor,
/// where the app's callbacks run.
public final class SimulatedClock: Clock {
  /// More than `limit` entries fired although S stood still or passed that many instants: a timer
  /// that sets itself again without a wait (STEPS 5.4).
  public struct Runaway: Error, Hashable, CustomStringConvertible {
    /// The entry that would have fired next.
    public var label: String
    public var at: Instant
    public var limit: Int

    public init(label: String, at: Instant, limit: Int) {
      self.label = label
      self.at = at
      self.limit = limit
    }

    public var description: String {
      "more than \(limit) timers fired in one advance; the last one, at \(at.ms) ms, is \(label)"
    }
  }

  /// STEPS 5.4's limit of one advance.
  public static let runawayLimit = 100_000

  private struct Callback: Sendable {
    var id: UInt64
    var call: @MainActor () -> Void
  }

  private struct State {
    var now: Instant
    var zone: any ZoneRules
    var deviceZone: any ZoneRules
    var timers = TimerQueue()
    var transitions = TransitionQueue()
    var frames: [Callback] = []
    var decorations: [Callback] = []
    var lastID: UInt64 = 0
  }

  private let state: Mutex<State>

  public init(now: Instant, zone: any ZoneRules) {
    state = Mutex(State(now: now, zone: zone, deviceZone: zone))
  }

  // MARK: Clock

  public var now: Instant { state.withLock { $0.now } }

  public var zone: any ZoneRules { state.withLock { $0.zone } }

  public func refreshZone() {
    state.withLock { $0.zone = $0.deviceZone }
  }

  @discardableResult
  public func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
    let id = state.withLock { $0.timers.after(ms, from: $0.now, label, fire) }
    return Cancel { [weak self] in self?.state.withLock { $0.timers.cancel(id) } }
  }

  public func animate(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (Double) -> Void) -> Cancel {
    let id = state.withLock { $0.timers.animate(ms, from: $0.now, label, frame) }
    return Cancel { [weak self] in self?.state.withLock { $0.timers.cancel(id) } }
  }

  /// Its frames come with the frames that the wait for idle draws, so a step that opens a page or a
  /// dialog ends with it in place and S unmoved (STEPS 5.1).
  public func transition(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (Double) -> Void) -> Cancel {
    let id = state.withLock { $0.transitions.add(ms, label, frame) }
    return Cancel { [weak self] in self?.state.withLock { $0.transitions.cancel(id) } }
  }

  public func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel {
    let id = state.withLock { state in
      state.lastID += 1
      state.frames.append(Callback(id: state.lastID, call: f))
      return state.lastID
    }
    return Cancel { [weak self] in self?.state.withLock { $0.frames.removeAll { $0.id == id } } }
  }

  public func decorate(_ f: @escaping @MainActor () -> Void) -> Cancel {
    let id = state.withLock { state in
      state.lastID += 1
      state.decorations.append(Callback(id: state.lastID, call: f))
      return state.lastID
    }
    return Cancel { [weak self] in self?.state.withLock { $0.decorations.removeAll { $0.id == id } } }
  }

  public func stopwatch() -> @Sendable () -> Double { monotonicStopwatch() }

  // MARK: The driver's side

  /// The instant at which the next timer or frame of a motion is due; it can lie at or before S.
  public var nextDue: Instant? { state.withLock { $0.timers.next?.due } }

  /// Whether nothing of the clock is left to do without S moving: point 2 of idle (design D5.3).
  public var isQuiet: Bool { overdue.isEmpty }

  /// What `isQuiet` waits for, for the message of a step that reaches its limit: the label of the
  /// next entry that is due, the redraws and the transitions.
  public var overdue: [String] {
    state.withLock { state in
      var labels: [String] = []
      if let next = state.timers.next, next.due <= state.now { labels.append(next.label) }
      if !state.frames.isEmpty { labels.append("a redraw at the next frame") }
      return labels + state.transitions.labels
    }
  }

  /// Every timer and motion that waits, by its label, in the order in which they are due, and then
  /// every transition.
  public var waiting: [String] { state.withLock { $0.timers.labels + $0.transitions.labels } }

  /// Moves S to `s` through every instant at which something is due, and fires what is due there, in
  /// the order of scheduling; what a callback schedules for the same instant fires before S moves
  /// on. S never goes back: an earlier `s` only fires what is due now. Gives how many entries fired.
  @MainActor @discardableResult
  public func advance(to s: Instant) throws -> Int {
    var fired = try fireDue()
    while let due = nextDue, due <= s {
      state.withLock { $0.now = max($0.now, due) }
      fired += try fireDue(fired: fired)
    }
    state.withLock { $0.now = max($0.now, s) }
    return fired
  }

  /// Fires what is due at or before S, in the order of scheduling, until nothing is.
  @MainActor @discardableResult
  public func fireDue() throws -> Int {
    try fireDue(fired: 0)
  }

  /// Draws one display frame: calls every pending `onFrame` once, moves every transition on by a frame,
  /// and then calls the decorations. A callback that asks for another frame waits for the next call.
  /// Gives the number of redraws and transitions, the decorations not counted.
  @MainActor @discardableResult
  public func runFrame() -> Int {
    let (due, transitions) = state.withLock { state in
      defer { state.frames = [] }
      return (state.frames, state.transitions.beginFrame())
    }
    // One callback can cancel another of the same frame only before the frame begins.
    for callback in due { callback.call() }
    // One by one: a transition that another has cancelled gets no frame more.
    for _ in 0..<transitions { state.withLock { $0.transitions.takeDue() }?() }
    for callback in state.withLock({ $0.decorations }) { callback.call() }
    return due.count + transitions
  }

  /// The device's zone from now on; the app sees it after its next `refreshZone()` (CLOCK-1).
  public func setDeviceZone(_ zone: any ZoneRules) {
    state.withLock { $0.deviceZone = zone }
  }

  /// A new world: S and the zone as given, and nothing scheduled (design D6.5).
  public func reset(now: Instant, zone: any ZoneRules) {
    state.withLock { state in
      state.now = now
      state.zone = zone
      state.deviceZone = zone
      // The ids go on, so that a `Cancel` of the old world reaches nothing of the new one.
      state.timers.removeAll()
      state.transitions.removeAll()
      state.frames = []
      state.decorations = []
    }
  }

  @MainActor
  private func fireDue(fired: Int) throws -> Int {
    var count = 0
    while true {
      let (now, next) = state.withLock { ($0.now, $0.timers.next) }
      guard let next, next.due <= now else { return count }
      guard fired + count < Self.runawayLimit else {
        throw Runaway(label: next.label, at: now, limit: Self.runawayLimit)
      }
      count += 1
      state.withLock { $0.timers.takeDue(at: now) }?.call()
    }
  }
}
