// Whether the device is online (STATE-2, decision I7).
import Foundation
import Network
import SunshinePlatform

/// Online while the system has a usable path. Until the system's first answer, moments after the
/// start, the device counts as online.
public final class DeviceConnectivity: ConnectivitySource {
  private struct Device: Sendable {
    var isOnline = true
    var tell: (@MainActor (Bool) -> Void)?
  }
  private let device = Guarded(Device())
  private let monitor = NWPathMonitor()

  public init() {
    let device = device
    monitor.pathUpdateHandler = { path in
      let isOnline = path.status == .satisfied
      // Changed on the main thread, so that no change falls between a service's reading and its
      // `onChange`.
      onMain {
        let tell = device.with { device -> (@MainActor (Bool) -> Void)? in
          defer { device.isOnline = isOnline }
          return device.isOnline == isOnline ? nil : device.tell
        }
        tell?(isOnline)
      }
    }
    monitor.start(queue: DispatchQueue(label: "sunshine.connectivity"))
  }

  deinit { monitor.cancel() }

  public var isOnline: Bool { device.with { $0.isOnline } }
  public func onChange(_ f: @escaping @MainActor (Bool) -> Void) { device.with { $0.tell = f } }
}
