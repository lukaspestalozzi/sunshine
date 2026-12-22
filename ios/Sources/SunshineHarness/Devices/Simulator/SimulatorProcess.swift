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
  /// Whether a process has loaded what the system loads once after a boot: the keyboard and the pickers.
  private var isWarm = false
  /// Whether the process that runs was started from the icon.
  private var isFromIcon = false

  /// How long the system needs to store the scene's state after it has taken it (spike S4 waited so
  /// long, and the state came back 10 of 10 times on both runtimes).
  static let storesStateMs = 2000.0

  /// `limit`: the first start on a fresh simulator took up to 116 s (the spikes).
  init(
    _ settings: SimulatorSettings, simctl: Simctl, hands: HandsClient, link: SimulatorSide,
    listener: ListeningSocket, limit: Double = 300
  ) {
    self.settings = settings
    self.simctl = simctl
    self.hands = hands
    self.link = link
    self.listener = listener
    self.limit = limit
  }

  var isRunning: Bool { link.isOpen }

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
    // No scenario waits for it then: the first keyboard took over a minute on a busy Mac (round 8).
    if !isWarm { arguments.append("--warm-up") }
    arguments.append("--discard-restoration")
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
    isWarm = true
    isFromIcon = false
  }

  func end(_ how: EndKind) async throws {
    let wasOpen = link.isOpen
    // In the middle of a write the app answers nothing.
    if wasOpen, how == .killed || how == .endedInBackground { try await waitForStoredState() }
    next = how == .closedByUser || how == .discarded ? .fresh : .fromIcon
    do {
      try await simctl.run("terminate", [settings.bundle])
    } catch {
      // Without a process there is nothing to end; a process that stays is a fault.
      if wasOpen { throw error }
    }
    link.close()
    if how == .powerLoss { try await restartDevice() }
  }

  /// Where the app has left the front, until the system has stored what it took of the scene.
  private func waitForStoredState() async throws {
    while let ms = try await link.device().savedForMs, ms < Self.storesStateMs {
      try await Task.sleep(for: .milliseconds(Self.storesStateMs - ms + 10))
    }
  }

  /// Steps 60 and 219: the simulator shuts down and boots. Hands ends with it, and `simulator.mjs`
  /// starts it again. Whether the next start restores the app is the system's decision (G5).
  func restartDevice() async throws {
    link.close()
    try await simctl.run("shutdown", seconds: 180)
    hands.forget()
    isWarm = false
    try await simctl.run("bootstatus", ["-b"], seconds: 900)
    next = .fromIcon
    // The device is of use again once Hands is back, which belongs to this step and not to the next one.
    try await hands.send(HandsCommand("ping"))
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
        guard case .hello = try await link.send(.hello) else { throw SideError(.broken, "the agent does not greet") }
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
