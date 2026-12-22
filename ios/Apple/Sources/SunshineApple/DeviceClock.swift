// The device's time and timers (design D5.7).
import Foundation
import SunshineCore
import SunshinePlatform

public final class DeviceClock: Clock {
  private let device = Guarded(DeviceZone(TimeZone.current))
  private let timers = DeviceTimers()

  public init() {}

  public var now: Instant { Instant(ms: Int64((Date().timeIntervalSince1970 * 1000).rounded(.down))) }
  public var zone: any ZoneRules { device.with { $0 } }

  public func refreshZone() {
    NSTimeZone.resetSystemTimeZone()
    let zone = DeviceZone(TimeZone.current)
    device.with { $0 = zone }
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
/// that are due together fire in the order in which they were scheduled.
private final class DeviceTimers: Sendable {
  private let queue = Guarded(TimerQueue())
  /// The queue counts milliseconds of the device's uptime from here: a change of the device's date
  /// moves no timer.
  private let origin = DispatchTime.now().uptimeNanoseconds

  func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
    // The next whole millisecond: a timer fires late by a moment, never early.
    let start = Instant(ms: uptime() + 1)
    let id = queue.with { $0.after(ms, from: start, label, fire) }
    wake(at: start + max(0, ms))
    return Cancel { [queue] in queue.with { $0.cancel(id) } }
  }

  private func uptime() -> Int64 { Int64((DispatchTime.now().uptimeNanoseconds - origin) / 1_000_000) }

  private func wake(at due: Instant) {
    // A tenth of a millisecond more: the system may round a deadline down to its own ticks.
    let deadline = DispatchTime(uptimeNanoseconds: origin + UInt64(due.ms) * 1_000_000 + 100_000)
    nonisolated(unsafe) let timer = DispatchSource.makeTimerSource(queue: .main)
    timer.schedule(deadline: deadline, leeway: .milliseconds(1))
    // The handler keeps the timer until it has fired.
    timer.setEventHandler { [self] in
      timer.cancel()
      MainActor.assumeIsolated { fireDue() }
    }
    timer.resume()
  }

  @MainActor private func fireDue() {
    let now = Instant(ms: uptime())
    while let entry = queue.with({ $0.takeDue(at: now) }) { entry.call() }
  }
}
