import Foundation
import SunshineAgent
import SunshinePlatform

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
  /// The folder of the harness app that `simulator.mjs` installed, for steps 42 and 209.
  var app: String

  var isPad: Bool { width >= 600 }
}

struct ConnectedSimulator: Device {
  let kind: DeviceKind
  let side: any Side
  let touch: any Touch
  let screen: any Screen
  let system: any DeviceSystem
  let process: any AppProcess
  private let spending = Spending()

  init(_ settings: SimulatorSettings, simctl: Simctl) throws {
    var simctl = simctl
    simctl.spending = spending
    let still = Stillness()
    simctl.still = still
    let link = SimulatorSide(spending: spending, still: still, hangs: Self.look(at: settings.app))
    let hands = HandsClient(
      try ListeningSocket(port: settings.handsPort), bundle: settings.bundle, spending: spending, still: still)
    let process = SimulatorProcess(settings, simctl: simctl, hands: hands, link: link, listener: try ListeningSocket())
    let origin = WindowOrigin(ScreenPoint(x: 0, y: 0))
    let screen = SimulatorScreen(hands: hands, side: link, simctl: simctl, origin: origin, still: still)
    kind = .simulator(runtime: settings.runtime, type: settings.type)
    side = link
    touch = SimulatorTouch(hands: hands, side: link, screen: screen)
    self.screen = screen
    system = SimulatorSystem(
      settings: settings, simctl: simctl, hands: hands, side: link, process: process, screen: screen)
    self.process = process
  }

  func spent() -> String { spending.take() }

  /// Writes what every thread of the app does to a file beside the logs, for an app that does not answer. A
  /// simulator's processes are the Mac's own.
  private static func look(at app: String) -> @Sendable (String) -> Void {
    let name = URL(fileURLWithPath: app).deletingPathExtension().lastPathComponent
    let count = Guarded(0)
    return { message in
      let n = count.with { n -> Int in
        n += 1
        return n
      }
      // An app that hangs in every scenario says the same each time.
      guard n <= 10 else { return }
      let file = "ios/build/logs/hang-\(n)-\(message)"
      do {
        // What the Mac does meanwhile: the app may only be waiting for its turn.
        let all = try Simctl.execute(["/bin/ps", "-Aro", "pid,pri,pcpu,state,comm"], seconds: 30)
        try all.write(to: URL(fileURLWithPath: "\(file)-mac.txt"))
        _ = try Simctl.execute(["/usr/bin/sample", name, "1", "-mayDie", "-file", "\(file).txt"], seconds: 60)
      } catch { print("note  no look at the app that does not answer \(message): \(error)") }
    }
  }
}

/// Where the window's top left corner lies on the screen: beside it only in a window of the iPad.
/// Hands knows places of the screen, the harness those of the window.
typealias WindowOrigin = Guarded<ScreenPoint>

extension HandsCommand {
  /// The same command for a window at `origin`, by places of the screen.
  func inWindow(at origin: ScreenPoint) -> HandsCommand {
    guard origin != ScreenPoint(x: 0, y: 0), place == nil else { return self }
    var moved = self
    moved.place = "board"
    moved.x = x.map { $0 + origin.x }
    moved.y = y.map { $0 + origin.y }
    moved.toX = toX.map { $0 + origin.x }
    moved.toY = toY.map { $0 + origin.y }
    return moved
  }
}

/// Runs something that blocks on a queue of its own, not on a thread of Swift's pool.
func blocking<T: Sendable>(
  on queue: DispatchQueue = .global(), _ work: @escaping @Sendable () throws -> T
) async throws -> T {
  try await withCheckedThrowingContinuation { done in queue.async { done.resume(with: Result { try work() }) } }
}
