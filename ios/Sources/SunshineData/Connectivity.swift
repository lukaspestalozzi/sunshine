// Whether the device is online, for every part of the app (STATE-2). Stub: package 17 writes the
// body.
import SunshinePlatform

@MainActor public final class Connectivity: Service {
  private let platform: Platform
  private let changes = Observers<Bool>()

  public init(platform: Platform) {
    self.platform = platform
    platform.connectivity.onChange { [weak self] in self?.changes.tell($0) }
  }

  public var isOnline: Bool { platform.connectivity.isOnline }

  /// Calls `f` with the new state at every change.
  public func onChange(_ f: @escaping @MainActor (Bool) -> Void) { changes.add(f) }

  public func shutDown() { changes.removeAll() }
}
