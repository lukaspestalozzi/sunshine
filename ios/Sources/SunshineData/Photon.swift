// The requests to Photon: one in progress (FIND-2, NETW-7). Stub: package 17 writes the body.
import SunshineCore
import SunshinePlatform

@MainActor public final class Photon: Service {
  private let platform: Platform
  private let scheduler: Scheduler

  public init(platform: Platform, scheduler: Scheduler) {
    self.platform = platform
    self.scheduler = scheduler
  }

  /// Searches for a text near `bias`; the request before is dropped. An unreadable answer fails with
  /// `network`.
  public func search(
    _ text: String, bias: LatLon, _ done: @escaping @MainActor (Result<[Place], RequestFailure>) -> Void
  ) -> Cancel {
    platform.clock.after(0, "search") { done(.failure(.dropped)) }
  }
}
