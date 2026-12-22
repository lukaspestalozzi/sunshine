import Foundation
import SunshineCore
import SunshinePlatform

/// The agent's side of the steps 2, 44 to 61, 209, 210, 219, 251 and 255. The agent itself answers what
/// they send (`system`, `resize`, `storage`, `background`). Here is what the self-test needs to see it
/// arrive: the command `device <what>` to the stub, which writes to `stub-device` what the app reads:
///
///     device zone            the app's time zone, such as `Europe/Zurich`
///     device started         S at the start of the app, in seconds since 1970
///     device window          the window that the app has, such as `400 × 850`
///     device reduce-motion · device screen-reader    `on` or `off`
///     device language        the first language and the region: `de-CH in CH`
///     device clock           `12-hour` or `24-hour`, as the system writes a time
///     device task            `running <title>`, or `none`: the continued-processing task
enum DeviceLifecycleHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? {
    // On the simulator the harness app answers this itself, by UIKit.
    if case .read(.other(name: "harness-device", values: _)) = r {
      throw SideError(.notOnThisDevice, "needs the simulator: UIKit's settings of the device")
    }
    guard case .stub(let command) = r, let stub = agent.app as? StubApp, command.hasPrefix("device ") else {
      return nil
    }
    guard let text = reading(String(command.dropFirst("device ".count)), agent) else { return nil }
    try stub.hostedCommand("text stub-device \(text)")
    return .done
  }

  @MainActor
  private static func reading(_ what: String, _ agent: Agent) -> String? {
    let platform = agent.platform
    switch what {
    case "zone": return platform.clock.zone.id
    case "started":
      return (try? agent.app?.element("time-tape").hostedStates["needle-time"]).flatMap { Int64($0) }
        .map { "\($0 / 1000)" }
    case "window": return "\(short(agent.window.width)) × \(short(agent.window.height))"
    case "reduce-motion": return platform.system.reduceMotion ? "on" : "off"
    case "screen-reader": return platform.system.screenReaderOn ? "on" : "off"
    case "language":
      return "\(Locale.preferredLanguages.first ?? "none") in \(Locale.current.region?.identifier ?? "none")"
    case "clock":
      let format = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current) ?? ""
      return format.contains("a") ? "12-hour" : "24-hour"
    case "task":
      return (platform.background as? SimulatedBackground)?.reading.map { "running \($0.title)" } ?? "none"
    default: return nil
    }
  }

  private static func short(_ n: Double) -> String { n == n.rounded() ? "\(Int(n))" : "\(n)" }
}
