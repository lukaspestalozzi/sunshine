// The harness app in its scene (design D6.1, D6.5): connects the agent with the driver on the Mac
// and shows the app that the agent builds for each scenario. Trust-critical (QA-8).
import SunshineAgent
import SunshineApple
import SunshinePlatform
import UIKit

/// The launch arguments, from the driver's `simctl launch`:
///
///     --port <n>               the driver's port on the loopback, which the simulator shares
///     --stub                   the stub of the self-test in place of Sunshine
///     --discard-restoration    the saved state of the scene is not used (step 54, spike S4)
///
/// A start from the icon has none: it takes the port and the stub of the last start that had them.
struct AgentStart: Codable {
  var port: UInt16
  var isStub: Bool
  var discardsState = false

  private static var file: URL { URL.libraryDirectory.appending(path: "harness-start.json") }

  static func read(_ arguments: [String]) -> AgentStart? {
    if let i = arguments.firstIndex(of: "--port"), i + 1 < arguments.count, let port = UInt16(arguments[i + 1]) {
      let start = AgentStart(port: port, isStub: arguments.contains("--stub"))
      try? JSONEncoder().encode(start).write(to: file)
      var now = start
      now.discardsState = arguments.contains("--discard-restoration")
      return now
    }
    return (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(AgentStart.self, from: $0) }
  }
}

@MainActor public final class AgentController {
  private let makeRoot: @MainActor (GraphApp) -> UIViewController
  private var agent: Agent?
  private var screen: ScreenAgent?
  private var server: LinkServer?
  /// What the system keeps of the scene, from the moment the app leaves the front until it is back.
  private var kept: NSUserActivity?
  private var isInBackground = false
  private var backgroundTime = UIBackgroundTaskIdentifier.invalid

  /// `makeRoot`: the screen of Sunshine, as the delivered app shows it.
  public init(makeRoot: @escaping @MainActor (GraphApp) -> UIViewController) { self.makeRoot = makeRoot }

  public func begin(in window: UIWindow, restoring activity: NSUserActivity?) {
    window.rootViewController = UIViewController()
    window.backgroundColor = .white
    window.makeKeyAndVisible()
    guard let start = AgentStart.read(CommandLine.arguments) else { return }
    let screen = ScreenAgent(window: window)
    let agent = Agent(
      factory: start.isStub ? StubApp.factory : .sunshine, backing: DeviceBacking(),
      restored: start.discardsState ? nil : SceneActivity.data(of: activity))
    agent.show = { [weak self] app in self?.show(app, in: window) }
    agent.screenIsBusy = { [weak screen] in screen?.unsettled() ?? [] }
    agent.readPixels = { [weak screen] area in
      guard let screen else { throw SideError(.broken, "the window has gone") }
      return try screen.pixels(area)
    }
    self.agent = agent
    self.screen = screen
    connect(to: start.port)
  }

  // MARK: The window (D6.5 steps 1 and 7)

  private func show(_ app: (any HostedApp)?, in window: UIWindow) {
    window.rootViewController?.dismiss(animated: false)
    window.endEditing(true)
    if let app = app as? GraphApp {
      window.rootViewController = makeRoot(app)
    } else if let app = app as? StubApp {
      window.rootViewController = StubScreen(app: app)
    } else {
      window.rootViewController = UIViewController()
    }
    window.layoutIfNeeded()
  }

  // MARK: The link

  private func connect(to port: UInt16) {
    let controller = self
    let thread = Thread {
      guard let socket = AgentController.connected(to: port) else { return }
      DispatchQueue.main.async { MainActor.assumeIsolated { controller.serve(socket) } }
    }
    thread.name = "sunshine.agent-connect"
    thread.start()
  }

  /// Tries for a minute: the driver listens before it starts the app.
  private nonisolated static func connected(to port: UInt16) -> StreamSocket? {
    for _ in 0..<600 {
      if let socket = try? StreamSocket.connect(port: port) { return socket }
      Thread.sleep(forTimeInterval: 0.1)
    }
    return nil
  }

  private func serve(_ socket: StreamSocket) {
    let server = LinkServer(socket)
    self.server = server
    server.serve({ [weak self] request in
      guard let self else { return .failed(SideError(.broken, "the agent has gone")) }
      return await self.answer(request)
    })
  }

  /// The messages about the scene and the window are answered here, the others by the agent.
  private func answer(_ request: SideRequest) async -> SideResponse {
    guard let agent, let screen else { return .failed(SideError(.broken, "the agent has not begun")) }
    screen.messageCame()
    guard case .read(.other(let name, let values)) = request else { return await agent.answer(request) }
    switch name {
    case "harness-window": return .answer(.texts(screen.metrics()))
    case "harness-background": return .answer(.bool(isInBackground && kept != nil))
    case "harness-front":
      return .answer(.bool(screen.window.windowScene?.activationState == .foregroundActive))
    case "harness-anchor":
      screen.placeAnchor(values.compactMap(Double.init))
      return .answer(.none)
    default: return await agent.answer(request)
    }
  }

  // MARK: The scene (D5.6)

  public func enteredBackground() {
    isInBackground = true
    // The system would stop the process at once, and the driver still speaks with it.
    if backgroundTime == .invalid {
      backgroundTime = UIApplication.shared.beginBackgroundTask(withName: "the driver's steps") { [weak self] in
        MainActor.assumeIsolated { self?.endBackgroundTime() }
      }
    }
    _ = restorationActivity()
  }

  public func enteredForeground() {
    endBackgroundTime()
    // The scene also comes to the front when it connects.
    guard isInBackground else { return }
    isInBackground = false
    guard kept != nil else { return }
    kept = nil
    try? agent?.returnToFront()
  }

  private func endBackgroundTime() {
    guard backgroundTime != .invalid else { return }
    UIApplication.shared.endBackgroundTask(backgroundTime)
    backgroundTime = .invalid
  }

  public func restorationActivity() -> NSUserActivity? {
    guard kept == nil, let agent, agent.app != nil else { return kept }
    try? agent.leaveFront()
    kept = agent.savedState.map { SceneActivity.make($0) }
    return kept
  }
}
