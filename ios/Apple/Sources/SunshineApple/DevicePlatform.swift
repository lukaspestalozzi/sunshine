// The real platform (design D5.7): what the delivered app has of the device.
import Foundation
import SunshinePlatform

extension Platform {
  /// The device's own platform; built once, when the scene connects.
  @MainActor public static func device() -> Platform {
    Platform(
      clock: DeviceClock(), tasks: ThreadTasks(cores: ProcessInfo.processInfo.activeProcessorCount),
      http: DeviceHttp(), connectivity: DeviceConnectivity(), storage: DeviceStorage(), location: DeviceLocation(),
      background: DeviceBackgroundWork(), system: DeviceSystemServices())
  }
}

/// Runs `f` at the next turn of the main thread, in the order of the calls.
func onMain(_ f: @escaping @MainActor @Sendable () -> Void) {
  DispatchQueue.main.async { MainActor.assumeIsolated { f() } }
}
