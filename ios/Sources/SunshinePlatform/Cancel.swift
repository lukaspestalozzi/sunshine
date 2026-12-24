import Synchronization

/// Ends something that was started: a timer, a motion, a computation, a request. Cancelling twice,
/// or after the end, does nothing. Dropping the value cancels nothing.
public final class Cancel: Sendable {
  private let action: Mutex<(@Sendable () -> Void)?>

  /// `action` runs at most once, at the first `cancel()`, on the thread that calls it.
  public init(_ action: @escaping @Sendable () -> Void) {
    self.action = Mutex(action)
  }

  private init() {
    self.action = Mutex(nil)
  }

  /// The `Cancel` of something that has ended already: it does nothing.
  public static func ended() -> Cancel { Cancel() }

  public func cancel() {
    let first = action.withLock { stored in
      defer { stored = nil }
      return stored
    }
    first?()
  }
}
