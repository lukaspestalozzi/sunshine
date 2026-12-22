import Foundation

/// A value that arrives once, and that compute threads wait for: an elevation tile whose request is
/// open. While a thread waits, its job is not busy (`Tasks.waiting`); from the moment of `open` it
/// is busy again, also before the thread has woken up, so the app never looks idle in between
/// (design D5.3).
public final class Latch<T: Sendable>: @unchecked Sendable {
  private let tasks: any Tasks
  private let label: String
  private let arrival = NSCondition()
  // Guarded by `arrival`:
  private var arrived: T?
  private var waiters = 0
  private var tokens: [BusyToken] = []

  public init(_ tasks: any Tasks, _ label: String) {
    self.tasks = tasks
    self.label = label
  }

  /// The value, if it has arrived; never blocks.
  public var value: T? {
    arrival.lock()
    defer { arrival.unlock() }
    return arrived
  }

  /// Gives the value to every thread that waits or will wait. Only the first call counts.
  public func open(_ value: T) {
    arrival.lock()
    defer { arrival.unlock() }
    guard arrived == nil else { return }
    tokens = (0..<waiters).map { _ in tasks.busy(label) }
    arrived = value
    arrival.broadcast()
  }

  /// Blocks the calling compute thread until the value has arrived. Never call it on the main
  /// thread, which is where values arrive.
  public func wait() -> T {
    arrival.lock()
    if let arrived {
      arrival.unlock()
      return arrived
    }
    waiters += 1
    arrival.unlock()
    let value = tasks.waiting(label) {
      arrival.lock()
      defer { arrival.unlock() }
      while true {
        if let arrived { return arrived }
        arrival.wait()
      }
    }
    // The job counts by itself again; the token that covered the waking up can go.
    arrival.lock()
    let token = tokens.popLast()
    arrival.unlock()
    token?.end()
    return value
  }
}
