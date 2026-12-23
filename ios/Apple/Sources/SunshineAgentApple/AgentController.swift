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
///     --warm-up                loads the keyboard and the pickers before it connects
///     --discard-restoration    the saved state of the scene is not used (step 54, spike S4)
///
/// A start from the icon has none: it takes the port and the stub of the last start that had them.
struct AgentStart: Codable {
  var port: UInt16
  var isStub: Bool
  var discardsState = false
  var warmsUp = false

  private static var file: URL { URL.libraryDirectory.appending(path: "harness-start.json") }

  static func read(_ arguments: [String]) -> AgentStart? {
    if let i = arguments.firstIndex(of: "--port"), i + 1 < arguments.count, let port = UInt16(arguments[i + 1]) {
      let start = AgentStart(port: port, isStub: arguments.contains("--stub"))
      try? JSONEncoder().encode(start).write(to: file)
      var now = start
      now.discardsState = arguments.contains("--discard-restoration")
      now.warmsUp = arguments.contains("--warm-up")
      return now
    }
    return (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(AgentStart.self, from: $0) }
  }
}

/// What this process gave the system of its scene, in a file for the next one: it tells whether a state was
/// lost by the app or by the system.
private enum HandedState {
  private static var file: URL { URL.libraryDirectory.appending(path: "harness-handed.json") }

  /// What the process before this one left; it is read once.
  static func take() -> SceneReading.Handed? {
    defer { try? FileManager.default.removeItem(at: file) }
    return (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(SceneReading.Handed.self, from: $0) }
  }

  static func leave(_ handed: SceneReading.Handed) { try? JSONEncoder().encode(handed).write(to: file) }

  static func reading(_ activity: NSUserActivity?) -> SceneReading.Activity? {
    activity.map { SceneReading.Activity(type: $0.activityType, bytes: SceneActivity.data(of: $0)?.count) }
  }
}

/// What the system loads once after a boot, before the first scenario needs it: the first keyboard held
/// the app's main thread for 66 s on a busy Mac, in which XCTest waited for it, and the first wheels of a
/// clock took up to 26 s (round 8). The driver waits longer for a start than for a step. The field asks for
/// the keyboard of the app's own fields (`ElementField`): another one loads anew, once for 15 s, after which
/// iOS took the focus from the field that had it (round 12).
@MainActor private enum WarmUp {
  static func run(in window: UIWindow, then: @escaping @MainActor () -> Void) {
    let clock = UIDatePicker()
    clock.datePickerMode = .time
    clock.preferredDatePickerStyle = .wheels
    let calendar = UIDatePicker()
    calendar.datePickerMode = .date
    calendar.preferredDatePickerStyle = .inline
    let field = UITextField(frame: CGRect(x: 40, y: 80, width: 200, height: 40))
    field.autocorrectionType = .no
    field.autocapitalizationType = .none
    field.returnKeyType = .search
    let views: [UIView] = [clock, calendar, field]
    // The window takes part in the scene only after this call.
    after(0.5) {
      for view in views { window.addSubview(view) }
      window.layoutIfNeeded()
      _ = field.becomeFirstResponder()
      after(3) {
        _ = field.resignFirstResponder()
        for view in views { view.removeFromSuperview() }
        after(1, then)
      }
    }
  }

  private static func after(_ seconds: Double, _ f: @escaping @MainActor () -> Void) {
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { MainActor.assumeIsolated(f) }
  }
}

@MainActor public final class AgentController {
  private let makeRoot: @MainActor (GraphApp) -> UIViewController
  private var agent: Agent?
  private var screen: ScreenAgent?
  private var server: LinkServer?
  /// What the system keeps of the scene: made when the app went to the background, until it is back.
  private var kept: NSUserActivity?
  /// When the system asked for it: only then it stores it.
  private var takenAt: Double?
  private var isInBackground = false
  /// What came with the scene at the start.
  private var scene = SceneReading()
  private let question = LocationQuestion()
  private var backgroundTime = UIBackgroundTaskIdentifier.invalid

  /// `makeRoot`: the screen of Sunshine, as the delivered app shows it.
  public init(makeRoot: @escaping @MainActor (GraphApp) -> UIViewController) { self.makeRoot = makeRoot }

  public func begin(in window: UIWindow, restoring activity: NSUserActivity?) {
    window.rootViewController = UIViewController()
    window.backgroundColor = .white
    window.makeKeyAndVisible()
    guard let start = AgentStart.read(CommandLine.arguments) else { return }
    scene.session = window.windowScene?.session.persistentIdentifier ?? ""
    scene.came = HandedState.reading(activity)
    scene.handed = HandedState.take()
    let screen = ScreenAgent(window: window)
    // The harness app has the delivered app's resources.
    let licences =
      Bundle.main.url(forResource: "licences", withExtension: "json").flatMap { try? Data(contentsOf: $0) } ?? Data()
    let agent = Agent(
      factory: start.isStub ? StubApp.factory : .sunshine(licences: licences), backing: DeviceBacking(),
      restored: start.discardsState ? nil : SceneActivity.data(of: activity))
    agent.show = { [weak self] app in self?.show(app, in: window) }
    agent.screenIsBusy = { [weak screen] isLast in screen?.unsettled(isLast: isLast) ?? [] }
    agent.readPixels = { [weak screen] area in
      guard let screen else { throw SideError(.broken, "the window has gone") }
      return try screen.pixels(area)
    }
    agent.viewFrame = { [weak screen] id in screen?.frame(of: id) }
    self.agent = agent
    self.screen = screen
    if start.warmsUp {
      WarmUp.run(in: window) { [weak self] in self?.connect(to: start.port) }
    } else {
      connect(to: start.port)
    }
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

  /// The messages about the scene, the window and UIKit's own readings are answered here, the others by
  /// the agent.
  private func answer(_ request: SideRequest) async -> SideResponse {
    guard let agent, let screen else { return .failed(SideError(.broken, "the agent has not begun")) }
    screen.messageCame()
    var request = request
    if case .launch(var launch) = request {
      // The app begins in the window that is there. The driver has the one that the scenario states, and
      // the reference window of 400 × 850 pt stands for the iPhone's own (design D7.3).
      launch.window = screen.metrics()
      request = .launch(launch)
    }
    let response: SideResponse
    do {
      if let here = try answerHere(request, agent, screen) {
        response = here
      } else {
        response = await agent.answer(request)
      }
    } catch let error as SideError {
      return .failed(error)
    } catch {
      return .failed(SideError(.broken, "\(error)"))
    }
    if case .answer(.location(let reading)) = await agent.answer(.read(.location)) { question.follow(reading) }
    return response
  }

  /// nil: the message is the agent's.
  private func answerHere(_ request: SideRequest, _ agent: Agent, _ screen: ScreenAgent) throws -> SideResponse? {
    if case .accessibilityAction(let name, let id) = request, agent.app != nil {
      try screen.perform(name, on: id)
      return .done
    }
    guard case .read(.other(let name, let values)) = request else { return nil }
    let numbers = values.compactMap(Double.init)
    switch name {
    case "harness-window":
      let w = screen.metrics()
      return .answer(.texts([w.width, w.height, w.top, w.bottom, w.left, w.right, w.scale].map { "\($0)" }))
    case "harness-background": return .answer(.bool(isInBackground && kept != nil && takenAt != nil))
    case "harness-front":
      let state = screen.window.windowScene?.activationState
      // The system's question lies over the app, which stays in front.
      return .answer(.bool(state == .foregroundActive || state == .foregroundInactive && question.isOpen))
    case "harness-device":
      var reading = screen.device()
      reading.hasApp = agent.app != nil
      reading.asksForLocation = question.isOpen
      reading.savedForMs = isInBackground ? takenAt.map { (CACurrentMediaTime() - $0) * 1000 } : nil
      return try json(reading)
    case "harness-scene":
      scene.isInBackground = isInBackground
      return try json(scene)
    case "harness-typed": return try json(screen.typed(agent))
    case "harness-touches": return .answer(.texts(["\(screen.touches.lifted)"]))
    case "harness-location": return .answer(.bool(LocationQuestion.isUndecided))
    case "harness-settings":
      // As the system's defaults have them now, which reach the disk later.
      let values = UserDefaults.standard.persistentDomain(forName: Bundle.main.bundleIdentifier ?? "") ?? [:]
      let data = try PropertyListSerialization.data(fromPropertyList: values, format: .binary, options: 0)
      return .answer(.texts([data.base64EncodedString()]))
    case "harness-elements":
      var reading = screen.reading(of: agent.app)
      reading.asksForLocation = question.isOpen
      return try json(reading)
    case "harness-files": return try json(screen.files())
    case "harness-size": screen.setSize(numbers)
    case "harness-pick-date": try screen.pick(day: numbers.map { Int($0) })
    case "harness-picked-time": return .answer(.texts([try screen.pickedTime()]))
    case "harness-picker": return .answer(.texts(try screen.picker(in: values.first ?? "")))
    case "harness-slider":
      return .answer(.texts(screen.track(ofSliderAt: numbers).map { "\($0)" }))
    case "harness-edits-text": return .answer(.bool(screen.editsText))
    case "harness-replace-text": try screen.replaceText(with: values.first ?? "")
    case "harness-key": try screen.press(values.first ?? "")
    default: return nil
    }
    return .answer(.none)
  }

  private func json(_ reading: some Encodable) throws -> SideResponse {
    .answer(.texts([String(decoding: try JSONEncoder().encode(reading), as: UTF8.self)]))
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
    guard kept == nil, let agent, agent.app != nil else { return }
    try? agent.leaveFront()
    kept = agent.savedState.map { SceneActivity.make($0) }
  }

  public func enteredForeground() {
    endBackgroundTime()
    // The scene also comes to the front when it connects.
    guard isInBackground else { return }
    isInBackground = false
    takenAt = nil
    guard kept != nil else { return }
    kept = nil
    try? agent?.returnToFront()
  }

  private func endBackgroundTime() {
    guard backgroundTime != .invalid else { return }
    UIApplication.shared.endBackgroundTask(backgroundTime)
    backgroundTime = .invalid
  }

  /// The system asks when the scene leaves the front, and may ask before it says so: the app then goes
  /// on, and only its state is read, as in `SceneController`.
  public func restorationActivity() -> NSUserActivity? {
    let activity = isInBackground ? kept : (agent?.app?.hostedSavedState()).map { SceneActivity.make($0) }
    if activity != nil { takenAt = CACurrentMediaTime() }
    HandedState.leave(
      SceneReading.Handed(
        processID: ProcessInfo.processInfo.processIdentifier, activity: HandedState.reading(activity),
        isInBackground: isInBackground))
    return activity
  }
}
