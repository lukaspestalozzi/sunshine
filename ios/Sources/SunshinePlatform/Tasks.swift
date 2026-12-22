import SunshineCore
import Synchronization

/// The app's work beside the main thread (design D5.1). The app starts no thread, no `Task` and no
/// queue of its own: everything runs through here, so that it can be counted ("idle", D5.3).
/// `ThreadTasks` is the one implementation, on the device and under test.
///
/// A job counts as busy from the call until its `then` has returned, so work that a `then` starts is
/// counted before the job ends.
public protocol Tasks: Sendable {
  /// How many computations run at once: one core is left to the main thread.
  var computeThreads: Int { get }
  /// Runs `work` on a compute thread and gives its result to `then`. A cancelled job that has not
  /// started never runs; one that runs sees its flag and is counted until it returns; its `then` is
  /// not called. Jobs of a lane start in the order of the calls, `selected` before `background`.
  func compute<T: Sendable>(
    _ label: String, _ lane: Lane, _ work: @escaping @Sendable (CancelFlag) -> T,
    then: @escaping @MainActor (T) -> Void
  ) -> Cancel
  /// Runs `work`, which reads or writes a file, on one of the I/O threads. Two jobs may run at once
  /// and end in any order; jobs that depend on each other use the form with a database.
  func io<T: Sendable>(_ label: String, _ work: @escaping @Sendable () -> T, then: @escaping @MainActor (T) -> Void)
  /// Runs `work` on the one I/O thread of the database: the jobs of a database run one after
  /// another, in the order of the calls, so a read sees every write that was asked for before it.
  func io<T: Sendable>(
    _ label: String, _ database: SQLiteDatabase, _ work: @escaping @Sendable (SQLiteDatabase) -> T,
    then: @escaping @MainActor (T) -> Void)
  /// Runs `f` at the next turn of the main thread.
  func main(_ label: String, _ f: @escaping @MainActor () -> Void)
  /// Counts work that the members above do not cover, until the token ends.
  func busy(_ label: String) -> BusyToken
  /// Runs `block`, which blocks the calling compute thread until something arrives. The job is not
  /// busy while it waits, and another job may use its place. Use `Latch`, which also counts the
  /// moment between the arrival and the thread's waking up.
  func waiting<T>(_ label: String, _ block: () -> T) -> T
}

/// `selected`: what the user waits for. `background`: the rest of the day, the agreement check.
public enum Lane: Sendable, Hashable, CaseIterable {
  case selected
  case background
}

/// Work that is counted as busy until `end()`, or until the token is dropped.
public final class BusyToken: Sendable {
  private let ending: Cancel

  public init(_ end: @escaping @Sendable () -> Void) {
    ending = Cancel(end)
  }

  deinit { ending.cancel() }

  public func end() { ending.cancel() }
}
