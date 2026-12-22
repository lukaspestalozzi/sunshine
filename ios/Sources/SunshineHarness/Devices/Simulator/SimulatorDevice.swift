import Foundation
import SunshineAgent

/// The simulator (design D6.1 to D6.3): the harness app in its own process, touched and read from
/// outside by Hands and by `simctl`. `ios/scripts/simulator.mjs` makes the simulator, starts Hands
/// and then this program, and names in `SUNSHINE_SIMULATOR` the file that describes them.
/// Trust-critical (QA-8).
enum SimulatorDevice {
  static func connect() throws -> any Device {
    guard let file = ProcessInfo.processInfo.environment["SUNSHINE_SIMULATOR"] else {
      throw StepError("no simulator: node ios/scripts/run.mjs sim <what> makes one and starts this program")
    }
    let settings = try JSONDecoder().decode(SimulatorSettings.self, from: try DriverFiles.data(file))
    return try ConnectedSimulator(settings, simctl: Simctl(udid: settings.udid))
  }
}

/// What `simulator.mjs` made.
struct SimulatorSettings: Codable, Sendable, Hashable {
  var udid: String
  /// Such as `iOS 27.1` and `iPhone 17`.
  var runtime: String
  var type: String
  var bundle: String
  /// The app's window: the whole screen in portrait.
  var width, height: Double
  /// The port on which Hands looks for the driver.
  var handsPort: UInt16
  /// The stub of the self-test in place of Sunshine.
  var isStub: Bool
}

struct ConnectedSimulator: Device {
  let kind: DeviceKind
  let side: any Side
  let touch: any Touch
  let screen: any Screen
  let system: any DeviceSystem
  let process: any AppProcess

  init(_ settings: SimulatorSettings, simctl: Simctl) throws {
    let link = SimulatorSide()
    let hands = HandsClient(try ListeningSocket(port: settings.handsPort), bundle: settings.bundle)
    let process = SimulatorProcess(settings, simctl: simctl, hands: hands, link: link, listener: try ListeningSocket())
    let screen = SimulatorScreen(hands: hands, side: link, simctl: simctl)
    kind = .simulator(runtime: settings.runtime, type: settings.type)
    side = link
    touch = SimulatorTouch(hands: hands, side: link)
    self.screen = screen
    system = SimulatorSystem(
      settings: settings, simctl: simctl, hands: hands, side: link, process: process, screen: screen)
    self.process = process
  }

  /// What package 42 adds; until then a scenario that needs it is `not run`.
  static func missing(_ what: String) -> SideError {
    SideError(.notOnThisDevice, "\(what) on the simulator is not built yet")
  }
}

/// Runs something that blocks on a queue of its own, not on a thread of Swift's pool.
func blocking<T: Sendable>(
  on queue: DispatchQueue = .global(), _ work: @escaping @Sendable () throws -> T
) async throws -> T {
  try await withCheckedThrowingContinuation { done in queue.async { done.resume(with: Result { try work() }) } }
}
