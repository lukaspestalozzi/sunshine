import Synchronization

/// State that several threads read and write, under a lock: what a compute thread needs beside the
/// main actor, such as the table of the tiles that a reader has handed out. It is the only way for
/// a module other than this one to share state between threads, so that every lock of the app is
/// one of the seam's (design D3). Never do slow work or call out while holding it.
///
/// A closure in the state belongs into a struct. One that is the state itself, or lies in a tuple,
/// is wrapped once more by every access, and the release of a long chain of wrappers overflows the
/// stack; the same holds for `Mutex`.
public final class Guarded<State: Sendable>: Sendable {
  private let state: Mutex<State>

  public init(_ state: State) {
    self.state = Mutex(state)
  }

  /// Reads or changes the state while no other thread does.
  public func with<R: Sendable>(_ body: (inout State) -> R) -> R {
    state.withLock { body(&$0) }
  }
}
