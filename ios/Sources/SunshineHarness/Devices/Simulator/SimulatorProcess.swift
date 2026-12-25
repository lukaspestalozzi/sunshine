import Foundation
import SunshineAgent

/// The harness app's process. It connects to the driver by itself: `simctl` starts it with the port,
/// and a start from the icon finds the port of the start before (`AgentController`).
actor SimulatorProcess: AppProcess {
  private enum Next {
    /// By `simctl`, without the scene's saved state (spike S4: the launch flag of step 54).
    case fresh
    /// From the icon: only then the system gives the scene back its state (spike S4).
    case fromIcon
  }
  private let settings: SimulatorSettings
  private let simctl: Simctl
  private let hands: HandsClient
  private let link: SimulatorSide
  private let listener: ListeningSocket
  private let limit: Double
  private var next = Next.fresh
  /// What the system reads at the process's start: the language and the form of the clock (steps 48
  /// and 49), as launch arguments.
  private var deviceArguments = SimulatorSystem.startArguments()
  /// How often in a row a started process did not connect: after two times no further one is started,
  /// so that an app that crashes at its start gives a report and not the job's limit.
  private var misses = 0
  /// The same for the starts from the icon, which take their own way to the app.
  private var iconMisses = 0
  /// Whether the process that runs was started from the icon.
  private var isFromIcon = false
  /// When the app came to the front last.
  private var inFrontSince = Date.distantPast
  /// Whether the app has left the front since then.
  private var isBehind = false
  /// How long the app is in front at the least before its process may end there. iOS takes an end sooner after
  /// the start for a crash, and then gives no later process its scene's state, until the app is installed
  /// again: so it was after each of 9 ends within 12 s, and after none of 6 from 15 s on (rounds 8 to 10).
  private let crashSeconds: Double
  /// The number of the process that runs, and what holds up its priority while it is in the background.
  private var number: Int32?
  private var priority: Task<Void, Never>?
  /// How often the simulator was restarted because its own system had hung.
  private var rescues = 0

  /// What the system must give the next process of the scene: it took the state of the one that ended.
  private var isStateKept = false
  /// The system's files of the scene after that end and before the next start.
  private var sceneFiles: [String] = []
  /// The app's data on the Mac, where they are looked for.
  private var container: String?
  /// The app's settings when its process ended, as the system had them (`harness-settings`).
  private(set) var settingsAtEnd: Data?

  /// How long the system needs to store the scene's state after it has taken it (spike S4 waited so
  /// long, and the state came back 10 of 10 times on both runtimes).
  static let storesStateMs = 2000.0

  /// `limit`: the first start on a fresh simulator took up to 116 s (the spikes).
  init(
    _ settings: SimulatorSettings, simctl: Simctl, hands: HandsClient, link: SimulatorSide,
    listener: ListeningSocket, limit: Double = 300, crashSeconds: Double = 16
  ) {
    self.settings = settings
    self.simctl = simctl
    self.hands = hands
    self.link = link
    self.listener = listener
    self.limit = limit
    self.crashSeconds = crashSeconds
  }

  var isRunning: Bool { link.isOpen }

  /// A simulator's app is a process of the Mac: signal 0 only asks for it.
  var isAlive: Bool? { number.map { kill($0, 0) == 0 } }

  func cameToFront() {
    priority?.cancel()
    inFrontSince = Date()
    isBehind = false
  }

  /// The app is about to leave the front.
  func leavesFront() {
    isBehind = true
    guard let number else { return }
    priority?.cancel()
    priority = Task { await BackgroundPriority().keep(number) }
  }

  /// The next start has these arguments; the process that runs has read its own and ends.
  func setDeviceArguments(_ arguments: [String]) async throws {
    guard arguments != deviceArguments else { return }
    deviceArguments = arguments
    try await end(.discarded)
  }

  /// A new scenario begins with a clean process: what the system holds of the last one's scene is of no
  /// use to it, and a start by `simctl` needs no Home Screen. A process from the icon has the
  /// simulator's language and clock, not those of `deviceArguments`.
  func beginScenario() async throws {
    if link.isOpen, isFromIcon { try await end(.discarded) }
    if !link.isOpen { next = .fresh }
  }

  func start() async throws {
    guard !link.isOpen else { return }
    if next == .fromIcon { return try await startFromIcon() }
    guard misses < 2 else { throw SideError(.broken, "the harness app does not start: see its log and crash reports") }
    // The start of Hands installs the app again, which would end a process that already runs.
    try await hands.send(HandsCommand("ping"))
    var arguments = ["--port", "\(listener.port)"]
    // No scenario waits for it then: a process's first keyboard took over a minute on a busy Mac (round 8),
    // and 40 s in a later process of the same boot, after which iOS took the focus from the field.
    arguments += ["--warm-up", "--discard-restoration"]
    if settings.isStub { arguments.append("--stub") }
    let launch = [settings.bundle] + arguments + deviceArguments
    do {
      try await simctl.run("launch", options: ["--terminate-running-process"], launch, seconds: limit)
    } catch {
      // The start of Hands installs the app; where it is not there all the same, the driver does it.
      guard (try? await simctl.run("get_app_container", [settings.bundle, "app"])) == nil else { throw error }
      try await simctl.run("install", [settings.app], seconds: limit)
      try await simctl.run("launch", options: ["--terminate-running-process"], launch, seconds: limit)
    }
    guard try await connect(within: limit) else {
      misses += 1
      throw SideError(.broken, "the harness app did not connect within \(Int(limit)) s")
    }
    misses = 0
    isFromIcon = false
    cameToFront()
  }

  func end(_ how: EndKind) async throws {
    let wasOpen = link.isOpen
    isStateKept = false
    sceneFiles = []
    // In the middle of a write the app answers nothing.
    if wasOpen, how == .killed || how == .endedInBackground { isStateKept = try await waitForStoredState() }
    if isStateKept { container = await dataFolder() }
    // In the background there is no crash to wait for, and iOS ends the app there itself after a while.
    let hasLeft = if wasOpen, how == .discarded, !isBehind { await leaveFront() } else { isBehind || isStateKept }
    // A restart of the device makes iOS forget the crash.
    if wasOpen, !hasLeft, how != .powerLoss { try await waitOutCrash() }
    if wasOpen { settingsAtEnd = nil }
    if wasOpen, how == .killed || how == .endedInBackground || how == .closedByUser {
      settingsAtEnd = await settingsNow()
    }
    next = how == .closedByUser || how == .discarded ? .fresh : .fromIcon
    do {
      try await simctl.run("terminate", [settings.bundle])
    } catch {
      // Without a process there is nothing to end; a process that stays is a fault.
      if wasOpen { try await rescueDevice(from: error) }
      // The end between two scenarios has its purpose all the same; any other belongs to a step.
      if wasOpen, how != .discarded { throw error }
    }
    priority?.cancel()
    link.close()
    if isStateKept { sceneFiles.append("after the end \(filesOfScene())") }
    if how == .powerLoss { try await restartDevice() }
  }

  /// Where the app has left the front, until the system has stored what it took of the scene. Whether it
  /// has taken anything.
  private func waitForStoredState() async throws -> Bool {
    while let ms = try await link.device().savedForMs {
      if ms >= Self.storesStateMs { return true }
      try await Task.sleep(for: .milliseconds(Self.storesStateMs - ms + 10))
    }
    return false
  }

  /// The driver's own ends come after the Home button, which takes less time than `waitOutCrash`. Whether the
  /// app has left the front; where it has not, its process ends all the same.
  private func leaveFront() async -> Bool {
    guard hands.isConnected else { return false }
    leavesFront()
    guard (try? await hands.send(HandsCommand("home"))) != nil else { return false }
    let end = Date(timeIntervalSinceNow: 5)
    while end.timeIntervalSinceNow > 0 {
      guard let scene: SceneReading = try? await link.reading("harness-scene") else { return false }
      if scene.isInBackground { return true }
      try? await Task.sleep(for: .milliseconds(50))
    }
    return false
  }

  /// Until an end in front is no crash for iOS (`crashSeconds`). S does not move meanwhile.
  private func waitOutCrash() async throws {
    let left = crashSeconds + inFrontSince.timeIntervalSinceNow
    if left > 0 { try await Task.sleep(for: .seconds(left)) }
  }

  private func settingsNow() async -> Data? {
    guard case .texts(let texts) = try? await link.harness("harness-settings") else { return nil }
    return texts.first.flatMap { Data(base64Encoded: $0) }
  }

  // MARK: The state of the scene (steps 56, 58 and 59)

  func missingState() async throws -> String? {
    guard isStateKept else { return nil }
    let scene: SceneReading = try await link.reading("harness-scene")
    guard !scene.hasState else { return nil }
    return "\(scene.description); \(sceneFiles.joined(separator: "; "))"
  }

  private func dataFolder() async -> String? {
    guard let path = try? await simctl.run("get_app_container", [settings.bundle, "data"]) else { return nil }
    return String(decoding: path, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// The files in which iOS keeps the app's scenes, seen from the Mac: which of them hold the activity.
  private func filesOfScene() -> String {
    guard let container else { return "simctl gave no container" }
    let folder = container + "/Library/Saved Application State"
    let type = Data("\(settings.bundle).state".utf8)
    let files = ((try? FileManager.default.subpathsOfDirectory(atPath: folder)) ?? []).sorted().compactMap {
      name -> String? in
      guard let data = FileManager.default.contents(atPath: "\(folder)/\(name)") else { return nil }
      return "\(name) of \(data.count) bytes \(data.range(of: type) == nil ? "without" : "with") the activity"
    }
    return files.isEmpty ? "the system had no file of the scene" : "the system had \(files.joined(separator: ", "))"
  }

  /// Steps 60 and 219: the simulator shuts down and boots. Hands ends with it, and `simulator.mjs`
  /// starts it again. Whether the next start restores the app is the system's decision (G5).
  func restartDevice() async throws {
    priority?.cancel()
    link.close()
    // Whether it gives the state back is its own decision then (G5).
    isStateKept = false
    try await simctl.run("shutdown", seconds: 180)
    hands.forget()
    try await simctl.run("bootstatus", ["-b"], seconds: 900)
    next = .fromIcon
    // The device is of use again once Hands is back, which belongs to this step and not to the next one.
    try await hands.send(HandsCommand("ping"))
  }

  /// The simulator's own system can hang: in round 9 SpringBoard was gone after a start from the icon, no end
  /// reached the app any more, and the 31 scenarios after it failed. A restart lets the next one begin well.
  private func rescueDevice(from error: any Error) async throws {
    guard rescues < 2 else { throw error }
    rescues += 1
    print("note  the simulator no longer ends the app and is restarted: \(error)")
    try await restartDevice()
    next = .fresh
  }

  /// Whether the process that was started has connected.
  private func connect(within seconds: Double) async throws -> Bool {
    let end = Date(timeIntervalSinceNow: seconds)
    while true {
      let left = end.timeIntervalSinceNow
      guard left > 0 else { return false }
      let socket: StreamSocket
      do {
        socket = try await blocking { [listener] in try listener.accept(timeoutMs: Int32(left * 1000)) }
      } catch LinkError.timeout { continue }
      link.open(LinkSide(socket))
      // The connection of a process that has ended since may still wait here.
      do {
        guard case .hello(let process) = try await link.send(.hello) else {
          throw SideError(.broken, "the agent does not greet")
        }
        number = process
        return true
      } catch is LinkError { continue }
    }
  }

  /// A tap on the Home Screen can be lost: without a process after a while there is another one.
  private func startFromIcon() async throws {
    guard iconMisses < 2 else {
      throw SideError(.broken, "the harness app does not start from its icon: see the first such failure")
    }
    try await hands.send(HandsCommand("ping"))
    if isStateKept { sceneFiles.append("before the start \(filesOfScene())") }
    var tapped: [String] = []
    for _ in 0..<3 {
      tapped.append(try await touchIcon())
      if try await connect(within: min(limit, 20)) { return startedFromIcon() }
      // XCUIApplication.State: 0 unknown, 1 not running.
      let state = try await hands.send(HandsCommand("state")).number ?? 0
      if state > 1, try await connect(within: min(limit, 60)) { return startedFromIcon() }
      tapped[tapped.count - 1] += ", state \(Int(state))"
    }
    iconMisses += 1
    throw SideError(.broken, "the harness app did not start from its icon; tapped at \(tapped.joined(separator: "; "))")
  }

  private func startedFromIcon() {
    iconMisses = 0
    isFromIcon = true
    next = .fresh
    cameToFront()
  }

  /// The user starts the app from the Home Screen, on whatever page of it the icon lies. Gives the
  /// icon's place.
  private func touchIcon() async throws -> String {
    try await hands.send(HandsCommand("home"))
    var icon = HandsCommand("look")
    icon.place = "board"
    icon.type = "icon"
    icon.named = "Sunshine"
    icon.seconds = 3
    var seen: [String] = []
    for _ in 0..<5 {
      let found = try await hands.send(icon)
      let place = (found.frame ?? []).map { "\(Int($0))" }.joined(separator: " ")
      if found.exists == true, found.hittable == true {
        icon.command = "touch"
        try await hands.send(icon)
        return place
      }
      seen.append(found.exists == true ? place : "no icon")
      var swipe = HandsCommand("swipe")
      swipe.to = "left"
      try await hands.send(swipe)
    }
    throw SideError(
      .broken, "the Home Screen shows no icon of Sunshine that a finger reaches: \(seen.joined(separator: "; "))")
  }
}
