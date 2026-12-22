import Foundation
import SunshineCore

/// The app's time (design D5.2). Every wait, age, window and timeout of the app reads it, and every
/// timer whose effect a user could notice is one of its entries.
public protocol Clock: Sendable {
  /// The device's time; the simulated S under test.
  var now: Instant { get }
  /// The device's zone as at the start or the last return to the front (CLOCK-1).
  var zone: any ZoneRules { get }
  /// Reads the device's zone again; called at a return to the front. The device may have slept: timers that
  /// became due meanwhile fire soon after this.
  func refreshZone()
  /// Calls `fire` once, `ms` milliseconds from now; a negative wait counts as 0. Entries that are
  /// due at the same instant fire in the order in which they were scheduled.
  @discardableResult
  func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel
  /// Calls `frame` at every display frame for `ms` milliseconds with the share that has passed; the
  /// last call has the progress 1. The first call comes after the start, not at it.
  func animate(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (_ progress: Double) -> Void) -> Cancel
  /// As `animate`, for a motion that only shows a change that has already happened: a page, a sheet or
  /// the details coming or going (LOOK-4); and for one that may outlast the settle second of a step: the
  /// glide of the time tape (INFO-5, STEPS 5.3). Under test it takes no S: the wait for idle draws its
  /// frames to the end, and until then the app is busy (design D5.2).
  func transition(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (_ progress: Double) -> Void) -> Cancel
  /// Calls `f` once, at the next display frame: for a redraw that follows input.
  func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel
  /// Calls `f` at every display frame until it is cancelled, for a decoration that never ends and
  /// changes nothing else: the pulse of the waiting location button. It never counts as work that
  /// the app still has to do (STEPS 5.2, design D5.3).
  func decorate(_ f: @escaping @MainActor () -> Void) -> Cancel
  /// Starts a stopwatch of real time, which gives the milliseconds since this call: for the app's
  /// own durations only (CFG-4), never for a wait.
  func stopwatch() -> @Sendable () -> Double
}

extension Clock {
  /// The same motion: right for a clock whose time runs by itself, such as the device's.
  public func transition(
    _ ms: Int64, _ label: String, _ frame: @escaping @MainActor (_ progress: Double) -> Void
  ) -> Cancel {
    animate(ms, label, frame)
  }

  /// By a chain of `onFrame`: right for a clock that nothing waits for, such as the device's.
  public func decorate(_ f: @escaping @MainActor () -> Void) -> Cancel {
    let chain = FrameChain(clock: self, f)
    chain.next()
    return Cancel { chain.stop() }
  }
}

private final class FrameChain: Sendable {
  private let clock: any Clock
  private let f: @MainActor () -> Void
  private let stopped = SharedFlag()

  init(clock: any Clock, _ f: @escaping @MainActor () -> Void) {
    self.clock = clock
    self.f = f
  }

  func next() {
    _ = clock.onFrame { [self] in
      guard !stopped.isSet else { return }
      f()
      next()
    }
  }

  func stop() { stopped.set() }
}

/// As `monotonicStopwatch`, but the time that the device sleeps counts too: for waits, which the user and the
/// servers measure by the clock on the wall (NETW-8, NETW-9). `ContinuousClock` is Darwin's
/// `mach_continuous_time` and Linux's `CLOCK_BOOTTIME`.
public func continuousStopwatch() -> @Sendable () -> Double {
  let start = ContinuousClock.now
  return { (ContinuousClock.now - start) / .milliseconds(1) }
}

/// A stopwatch on the machine's monotonic time, for the clocks' `stopwatch()`: the durations of work, in which
/// a sleep of the device does not count.
public func monotonicStopwatch() -> @Sendable () -> Double {
  let start = DispatchTime.now().uptimeNanoseconds
  return { Double(DispatchTime.now().uptimeNanoseconds - start) / 1_000_000 }
}
