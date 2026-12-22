// The computations on the compute threads (design D4.3): selected work before background work
// (OVL-7, overview A20). Stub: package 21 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class Compute: Service {
  private let tasks: any Tasks

  public init(platform: Platform) {
    tasks = platform.tasks
  }

  /// Runs `work` for a need. A newer job of the same need and lane cancels the one before when
  /// `replacing` is set; `then` is called only for a job that nobody cancelled.
  public func run<T: Sendable>(
    _ label: String, for need: NeedID, _ lane: Lane, replacing: Bool = true,
    _ work: @escaping @Sendable (CancelFlag) -> T, then: @escaping @MainActor (T) -> Void
  ) -> Cancel {
    tasks.compute(label, lane, work, then: then)
  }

  /// Cancels every job of a need: nobody waits for it any more.
  public func drop(_ need: NeedID) {}
}
