import Foundation
import SunshineAgent
import SunshineCore

/// The model device (design D6.4): the app's graph in the driver's own process, on the simulated
/// platform, without pixels, fonts or system dialogs. It is the implementers' test on Linux and
/// never the product owner's evidence. Trust-critical (QA-8).
///
/// `ModelScreen` reads the elements, `ModelTouch` operates them, `ModelProcess` starts and ends the
/// app; the parts that the steps of an area need are in `Model<Area>.swift`.
final class ModelDevice: Device {
  let kind = DeviceKind.model
  let side: any Side
  let touch: any Touch
  let screen: any Screen
  let system: any DeviceSystem
  let process: any AppProcess

  /// `folder`: where the app's files lie; the device owns it.
  @MainActor
  init(factory: AppFactory, folder: String) {
    let process = ModelProcess(factory: factory, folder: folder)
    let screen = ModelScreen(process: process)
    self.process = process
    self.screen = screen
    side = ModelSide(process: process)
    touch = ModelTouch(process: process, screen: screen)
    system = ModelSystem(process: process, screen: screen)
  }

  /// The model with the self-test's app instead of Sunshine.
  @MainActor
  static func stub(folder: String) -> ModelDevice { ModelDevice(factory: StubApp.factory, folder: folder) }

  /// What the model cannot do, with its reason, by the table of D6.6.
  static func cannot(_ what: String) -> SideError { SideError(.notOnThisDevice, "needs the simulator: \(what)") }
}

/// The device around the app. What is not here is in `ModelDeviceLifecycle.swift` and
/// `ModelLocationStorage.swift`.
@MainActor
final class ModelSystem: DeviceSystem {
  let process: ModelProcess
  let screen: ModelScreen

  init(process: ModelProcess, screen: ModelScreen) {
    self.process = process
    self.screen = screen
  }

  func prepare(window: WindowMetrics) async throws {
    guard WindowMetrics.devices.contains(where: { $0.width == window.width && $0.height == window.height }) else {
      throw ModelDevice.cannot("no device has a window of \(Int(window.width)) × \(Int(window.height)) pt")
    }
    screen.reset()
    process.prepare()
  }

  func leaveApp() async throws { try process.leave() }
  func returnToApp() async throws { try process.comeBack() }
  func appIsInFront() async throws -> Bool { process.isInFront }
}
