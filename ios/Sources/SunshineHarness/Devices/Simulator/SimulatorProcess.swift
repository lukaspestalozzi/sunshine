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
  /// How often in a row a started process did not connect: after two times no further one is started,
  /// so that an app that crashes at its start gives a report and not the job's limit.
  private var misses = 0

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

  func start() async throws {
    guard !link.isOpen else { return }
    guard misses < 2 else { throw SideError(.broken, "the harness app does not start: see its log and crash reports") }
    // The start of Hands installs the app again, which would end a process that already runs.
    try await hands.send(HandsCommand("ping"))
    switch next {
    case .fresh:
      var arguments = ["--port", "\(listener.port)", "--discard-restoration"]
      if settings.isStub { arguments.append("--stub") }
      try await simctl.run(
        "launch", options: ["--terminate-running-process"], [settings.bundle] + arguments, seconds: limit)
    case .fromIcon: try await touchIcon()
    }
    try await connect()
    next = .fresh
  }

  func end(_ how: EndKind) async throws {
    if how == .powerLoss { throw ConnectedSimulator.missing("a power loss") }
    next = how == .closedByUser || how == .discarded ? .fresh : .fromIcon
    let wasOpen = link.isOpen
    do {
      try await simctl.run("terminate", [settings.bundle])
    } catch {
      // Without a process there is nothing to end; a process that stays is a fault.
      if wasOpen { throw error }
    }
    link.close()
  }

  private func connect() async throws {
    let end = Date(timeIntervalSinceNow: limit)
    while true {
      let left = end.timeIntervalSinceNow
      guard left > 0 else {
        misses += 1
        throw SideError(.broken, "the harness app did not connect within \(Int(limit)) s")
      }
      let socket: StreamSocket
      do {
        socket = try await blocking { [listener] in try listener.accept(timeoutMs: Int32(left * 1000)) }
      } catch LinkError.timeout { continue }
      link.open(LinkSide(socket))
      // The connection of a process that has ended since may still wait here.
      do {
        guard case .hello = try await link.send(.hello) else { throw SideError(.broken, "the agent does not greet") }
        misses = 0
        return
      } catch is LinkError { continue }
    }
  }

  /// The user starts the app from the Home Screen, wherever the icon lies on it.
  private func touchIcon() async throws {
    try await hands.send(HandsCommand("home"))
    var icon = HandsCommand("look")
    icon.place = "board"
    icon.type = "icon"
    icon.named = "Sunshine"
    icon.seconds = 3
    for _ in 0..<5 {
      let found = try await hands.send(icon)
      if found.exists == true, found.hittable == true {
        icon.command = "touch"
        try await hands.send(icon)
        return
      }
      var swipe = HandsCommand("swipe")
      swipe.to = "left"
      try await hands.send(swipe)
    }
    throw SideError(.broken, "the Home Screen shows no icon of Sunshine")
  }
}
