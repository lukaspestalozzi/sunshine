// Whether the device is online, for every part of the app (STATE-2).
import SunshinePlatform

@MainActor public final class Connectivity: Service {
  private let platform: Platform
  private let changes = Observers<Bool>()
  private var last: Bool

  public init(platform: Platform) {
    self.platform = platform
    last = platform.connectivity.isOnline
    platform.connectivity.onChange { [weak self] in self?.changed(to: $0) }
  }

  public var isOnline: Bool { platform.connectivity.isOnline }

  /// Calls `f` with the new state at every change, in the order in which the listeners were added.
  public func onChange(_ f: @escaping @MainActor (Bool) -> Void) { changes.add(f) }

  /// The system reports a change of its paths also where the answer stays the same.
  private func changed(to isOnline: Bool) {
    guard isOnline != last else { return }
    last = isOnline
    changes.tell(isOnline)
  }

  public func shutDown() { changes.removeAll() }
}
