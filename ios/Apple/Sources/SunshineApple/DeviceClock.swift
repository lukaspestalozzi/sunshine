// The device's time and timers (design D5.7).
import Foundation
import SunshineCore
import SunshinePlatform

public final class DeviceClock: Clock {
  private let device = Guarded(DeviceZone(TimeZone.current))
  private let timers: DeviceTimers

  /// `elapsed`: the milliseconds since a fixed moment, those of the device's sleep included.
  public init(elapsed: @escaping @Sendable () -> Double = continuousStopwatch()) {
    timers = DeviceTimers(elapsed: elapsed)
  }

  public var now: Instant { Instant(ms: Int64((Date().timeIntervalSince1970 * 1000).rounded(.down))) }
  public var zone: any ZoneRules { device.with { $0 } }

  public func refreshZone() {
    NSTimeZone.resetSystemTimeZone()
    let zone = DeviceZone(TimeZone.current)
    device.with { $0 = zone }
    timers.wake()
  }

  @discardableResult
  public func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
    timers.after(ms, label, fire)
  }

  public func animate(
    _ ms: Int64, _ label: String, _ frame: @escaping @MainActor (_ progress: Double) -> Void
  ) -> Cancel {
    let isCancelled = Guarded(false)
    onMain { DisplayFrames(ms: Double(ms), isCancelled: isCancelled, frame).start() }
    return Cancel { isCancelled.with { $0 = true } }
  }

  /// The device's time runs by itself, so a transition is a motion like the others.
  public func transition(
    _ ms: Int64, _ label: String, _ frame: @escaping @MainActor (_ progress: Double) -> Void
  ) -> Cancel {
    animate(ms, label, frame)
  }

  public func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel {
    animate(0, "a display frame") { _ in f() }
  }

  public func stopwatch() -> @Sendable () -> Double { monotonicStopwatch() }
}

/// The entries of `after`. They are in one queue, as those of the simulated clock are, so that two
/// that are due together fire in the order in which they were scheduled. One timer of the system wakes
/// for the first of them: a cancelled entry leaves none behind that would wake the device for nothing.
///
/// The queue counts the time that the device sleeps, so a server's pause ends when its time has passed. The
/// system's timer stands still in a sleep: `wake` sets it anew at the return to the front, as every change
/// of the queue does.
private final class DeviceTimers: Sendable {
  private let queue = Guarded(TimerQueue())
  /// The queue counts by this: a change of the device's date moves no timer.
  private let elapsed: @Sendable () -> Double
  /// Several threads may set it: Dispatch allows that.
  nonisolated(unsafe) private let timer = DispatchSource.makeTimerSource(queue: .main)

  init(elapsed: @escaping @Sendable () -> Double) {
    self.elapsed = elapsed
    // The handler keeps the timers for good: also those of a clock that nobody holds any more fire. The app
    // has one clock.
    timer.setEventHandler { [self] in
      MainActor.assumeIsolated { fireDue() }
    }
    timer.schedule(deadline: .distantFuture)
    timer.activate()
  }

  func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
    // The next whole millisecond: a timer fires late by a moment, never early.
    let start = Instant(ms: Int64(elapsed()) + 1)
    let id = queue.with { queue in
      let id = queue.after(ms, from: start, label, fire)
      setTimer(queue)
      return id
    }
    return Cancel { [self] in
      queue.with { queue in
        queue.cancel(id)
        setTimer(queue)
      }
    }
  }

  func wake() { queue.with { setTimer($0) } }

  /// Sets the timer for the entry that is due next. Called with the queue in hand, so that the last change
  /// of the queue also sets the timer last.
  private func setTimer(_ queue: TimerQueue) {
    guard let due = queue.next?.due else { return timer.schedule(deadline: .distantFuture) }
    // A tenth of a millisecond more: the system may round a deadline down to its own ticks.
    let left = max(0, Double(due.ms) - elapsed()) + 0.1
    timer.schedule(deadline: .now() + .nanoseconds(Int(left * 1_000_000)), leeway: .milliseconds(1))
  }

  @MainActor private func fireDue() {
    let now = Instant(ms: Int64(elapsed()))
    while let entry = queue.with({ $0.takeDue(at: now) }) { entry.call() }
    queue.with { setTimer($0) }
  }
}
