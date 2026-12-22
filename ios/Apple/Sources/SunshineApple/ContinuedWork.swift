// One continued-processing task between the app and the system (APPLE-3), without the system's types.
import SunshinePlatform

/// The system starts its task a moment after the app has asked for it, and may stop it at any time.
/// Before the start, what the app reports is kept for it; after the end or the stop, nothing reaches
/// the system or the app any more.
public final class ContinuedWork: BackgroundTask {
  /// What the system shows of the work.
  public struct Shown: Sendable, Equatable {
    public var subtitle: String
    public var done: Int64
    public var total: Int64
  }

  /// The system's running task; its members are called on the main thread.
  public struct Running: Sendable {
    var show: @MainActor @Sendable (_ title: String, Shown) -> Void
    var complete: @MainActor @Sendable (_ success: Bool) -> Void

    public init(
      show: @escaping @MainActor @Sendable (_ title: String, Shown) -> Void,
      complete: @escaping @MainActor @Sendable (_ success: Bool) -> Void
    ) {
      self.show = show
      self.complete = complete
    }
  }

  private struct State: Sendable {
    var shown: Shown?
    var running: Running?
    /// How the work ended; nil while it goes on.
    var success: Bool?
    var hasAppEndedIt = false
  }

  private let title: String
  private let onStop: @MainActor () -> Void
  private let state = Guarded(State())

  public init(title: String, onStop: @escaping @MainActor () -> Void) {
    self.title = title
    self.onStop = onStop
  }

  // MARK: From the app

  public func report(subtitle: String, done: Int64, total: Int64) {
    let shown = Shown(subtitle: subtitle, done: done, total: total)
    let running = state.with { state -> Running? in
      guard state.success == nil, state.shown != shown else { return nil }
      state.shown = shown
      return state.running
    }
    if let running { onMain { [title] in running.show(title, shown) } }
  }

  public func end(success: Bool) {
    let running = state.with { state -> Running? in
      state.hasAppEndedIt = true
      guard state.success == nil else { return nil }
      state.success = success
      return state.running
    }
    if let running { onMain { running.complete(success) } }
  }

  // MARK: From the system

  /// The system runs the work's task now.
  public func started(_ running: Running) {
    let now = state.with { state -> State in
      state.running = running
      return state
    }
    onMain { [title] in
      if let shown = now.shown { running.show(title, shown) }
      if let success = now.success { running.complete(success) }
    }
  }

  /// The system ends the task, or the user did so where the system shows it. The app hears of it
  /// first: once the task is completed, the system may stop the app at any moment.
  public func stopped() {
    let (wasRunning, running) = state.with { state -> (Bool, Running?) in
      guard state.success == nil else { return (false, nil) }
      state.success = false
      return (true, state.running)
    }
    guard wasRunning else { return }
    onMain { [state, onStop] in
      if !state.with({ $0.hasAppEndedIt }) { onStop() }
      running?.complete(false)
    }
  }
}
