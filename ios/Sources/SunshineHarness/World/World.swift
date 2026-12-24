import Foundation
import SunshineAgent
import SunshineCore

/// The simulated world of one scenario (STEPS section 4): S, the servers and the request log, what
/// the scenario has stated of the device, and where the app is in its life. It is the driver's, so
/// it outlives every end of the app's process. Trust-critical (QA-8).
///
/// The packages of the steps add their parts as extensions and keep their own values in `extras`.
@MainActor
public final class World {
  public let device: any Device
  public let scenario: Scenario
  /// The instant at which the scenario began (STEPS 5.1); step 1 moves it.
  public internal(set) var start: Instant
  /// S.
  public internal(set) var now: Instant
  /// The seam's state as the scenario has stated it; change it with `tell`.
  public internal(set) var state: SeamState
  public let servers = Servers()
  public internal(set) var log = RequestLog()

  // MARK: The app's life

  public enum Life: Sendable, Equatable {
    /// Never started, closed, or its process has ended: the next start is step 51 or 56.
    case notRunning
    case inFront
    case inBackground
  }
  public internal(set) var life = Life.notRunning
  /// The instants of the launches and restoring returns, in order.
  public internal(set) var launches: [Instant] = []
  /// Whether the system holds saved state of the app, so that a return restores it (VIEW-4).
  public internal(set) var systemHoldsState = false
  /// The zone of the app: the device's at its start or its last return to the front (CLOCK-1).
  public internal(set) var appZone: any ZoneRules
  /// What the scenario stores before the next launch (steps 33 to 37, 52, 257, 258).
  public internal(set) var seeds: [StorageSeed] = []
  /// The window that the scenario has: its tag's, or step 44's.
  public var window: WindowMetrics

  // MARK: What the scenario has seen

  /// The addresses that the app has opened outside itself, across launches (111, 112).
  public internal(set) var openedAddresses: [String] = []
  /// How often the app has opened its page in the Settings app (113).
  public internal(set) var appSettingsOpened = 0
  /// The hook's records of the processes that have ended; `records()` adds the running one's.
  var earlierRecords = HookRecords()
  /// Step 221: texts and bounds noted under a label.
  public var notedTexts: [String: String] = [:]
  public var notedBounds: [String: ScreenRect] = [:]
  /// Values of a package's own, by its own keys.
  public var extras: [String: any Sendable] = [:]
  /// What fails the scenario besides its steps (STEPS 4.7), the first one first.
  public var violations: [String] = []

  /// The agent's number of each request in the log.
  var sideIDs: [Int: Int] = [:]
  /// The write at which the process is ending.
  var endingTile: StoringTile?
  /// Commands to the stub that wait for its launch.
  var stubCommands: [String] = []

  /// The real-time limit of the step in work; the runner sets it (design D6.8).
  public var stepLimitMs = StepLimits.step
  /// How long the step has waited for idle: this alone has the limit (STEPS 5.5). What a finger or a reading
  /// takes on the simulator is not the app's work; the limit of the scenario holds for it.
  var waited = Duration.zero
  /// Whether a step has reached its limit: the app is then not at rest and its process of no use.
  public internal(set) var isAtLimit = false

  /// STEPS 4.1.
  public static let standardStart = CivilDate(year: 2025, month: 12, day: 21)
  public static let standardZone = "Europe/Zurich"

  public init(device: any Device, scenario: Scenario, window: WindowMetrics = .standard) throws {
    self.device = device
    self.scenario = scenario
    self.window = window
    let zone = try Zones.table(Self.standardZone)
    let noon = Zones.instants(Self.standardStart, try WrittenTime("12:00"), in: zone)[0]
    start = noon
    now = noon
    state = SeamState(now: noon, zone: zone)
    appZone = zone
  }

  public var isRunning: Bool { life != .notRunning }

  func beginStep(limitMs: Int) {
    stepLimitMs = limitMs
    waited = .zero
  }

  func waitedMs() -> Int {
    Int(waited.components.seconds * 1000 + waited.components.attoseconds / 1_000_000_000_000_000)
  }

  // MARK: Stating the world

  /// Step 1: only before the first launch and before S has moved.
  func setStart(_ t: Instant) throws {
    guard launches.isEmpty, now == start else { throw StepError("the current time is set before the launch only") }
    start = t
    now = t
    state.now = t
  }

  /// Step 2. The scenario's start keeps its wall-clock time where step 1 has not stated one yet.
  public func setZone(_ id: String) async throws {
    let zone = try Zones.table(id)
    if launches.isEmpty, now == start {
      let (date, seconds) = Zones.wallClock(start, in: state.zone)
      let time = String(format: "%02d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
      guard let first = Zones.instants(date, try WrittenTime(time), in: zone).first else {
        throw StepError("\(date) \(time) does not occur in \(id)")
      }
      start = first
      now = first
      state.now = first
    }
    try await tell(.zone(zone))
    if !isRunning { appZone = zone }
  }

  /// States a part of the seam: the driver keeps it, and the running process hears it now.
  public func tell(_ c: LocationCommand) async throws {
    state.apply(c)
    if await device.process.isRunning { try await device.side.location(c) }
  }
  public func tell(_ c: StorageCommand) async throws {
    if case .seed(let seed) = c { return try store(seed) }
    state.apply(c)
    if await device.process.isRunning { try await device.side.storage(c) }
  }
  public func tell(_ c: SystemCommand) async throws {
    state.apply(c)
    if await device.process.isRunning { try await device.side.system(c) }
  }
  public func tell(_ c: BackgroundCommand) async throws {
    state.apply(c)
    if await device.process.isRunning { try await device.side.background(c) }
  }
  public func tell(_ c: OverrideCommand) async throws {
    state.apply(c)
    if await device.process.isRunning { try await device.side.overrides(c) }
  }
  public func tell(_ c: ConnectivityState) async throws {
    state.connectivity = c
    if await device.process.isRunning { try await device.side.setConnectivity(c) }
  }

  /// Keeps data for the app's storage; the next launch writes them first, in the steps' order, so
  /// that tiles hold what the servers would answer then (steps 37 and 257).
  public func store(_ seed: StorageSeed) throws {
    guard !isRunning else { throw StepError("data are stored before a launch, not while the app runs") }
    seeds.append(seed)
  }

  // MARK: The app's life

  /// Step 51: the user starts the app from its icon. σ is the step's.
  public func launch() async throws {
    if life == .inBackground { return try await comeBack() }
    guard life == .notRunning else { throw StepError("the app runs in the foreground already") }
    try await startProcess(.launch)
  }

  /// Step 56: the user comes back; where the process has ended, the system restores the app.
  public func comeBack() async throws {
    switch life {
    case .inFront: throw StepError("the app is in the foreground already")
    case .notRunning:
      try await runAgent()
      // Without its state the app would begin with a launch, and a check that a launch meets as well would
      // pass for the return.
      if systemHoldsState, let missing = try await device.process.missingState() {
        throw StepError("the system did not give the app its state back: \(missing)")
      }
      try await startProcess(systemHoldsState ? .restore : .launch)
    case .inBackground:
      appZone = state.zone
      life = .inFront
      try await device.system.returnToApp()
    }
  }

  /// Step 55: the user leaves the app without closing it.
  public func leave() async throws {
    guard life == .inFront else { throw StepError("the app is not in the foreground") }
    try await device.system.leaveApp()
    systemHoldsState = true
    life = .inBackground
  }

  private func startProcess(_ start: LaunchRequest.Start) async throws {
    try await runAgent()
    // Also a process that runs since before the scenario's first step: the app starts with S and the
    // zone as steps 1 and 2 have stated them since.
    state.now = now
    try await device.side.resume(state)
    try await writeStoredData()
    for seed in seeds { try await device.side.storage(.seed(seed)) }
    seeds = []
    appZone = state.zone
    systemHoldsState = false
    launches.append(now)
    life = .inFront
    try await device.side.launch(LaunchRequest(start: start, window: window))
    for command in stubCommands { try await device.side.stub(command) }
    stubCommands = []
  }

  /// Starts the process, if none runs, with the agent alone: the app in it is not started.
  private func runAgent() async throws {
    // None of the step's wait for idle: the simulator's start of a process has a limit of its own, and
    // takes minutes on a device that has just booted.
    if await !device.process.isRunning { try await device.process.start() }
  }

  /// Who reads the app's stored data, also while the app is not running (6.14): after step 61 the
  /// process has ended, and the agent of a new one reads its files.
  func storedData() async throws -> any Side {
    if await !device.process.isRunning {
      try await runAgent()
      try await device.side.resume(state)
    }
    return device.side
  }

  /// Steps 54, 58 and 59: the app's process ends in one of the ways of `EndKind`.
  public func end(_ how: EndKind) async throws {
    guard isRunning else { throw StepError("the app is not running") }
    if how == .endedInBackground, life == .inFront { try await leave() }
    try await keepRecords()
    try await device.process.end(how)
    processHasEnded()
    systemHoldsState = how != .closedByUser && systemHoldsState
    if case .whenInUse = state.location.access, state.location.isForThisSessionOnly {
      // `Allow Once` ends with the session (G6): the next launch asks again.
      state.apply(.access(.notDetermined, forThisSessionOnly: false))
    }
  }

  /// Steps 61 and 219: the write that they arm has begun.
  func processEndsWhileStoring() async throws {
    guard let tile = endingTile else { throw StepError("the process ends in a write that no step has armed") }
    endingTile = nil
    state.apply(.endProcess(at: nil))
    try await keepRecords()
    try await device.process.end(tile.losesPower ? .powerLoss : .whileStoring)
    processHasEnded()
  }

  private func processHasEnded() {
    life = .notRunning
    for r in log.entries where r.end == nil {
      log.end(r.index, .processEnded, at: now)
      servers.drop(r.index)
    }
    sideIDs = [:]
  }

  private func keepRecords() async throws {
    earlierRecords = try await records()
  }

  /// The hook's records of the whole scenario, across launches (206, 238 to 242, 248).
  public func records() async throws -> HookRecords {
    guard isRunning, case .records(let now) = try await device.side.read(.records) else { return earlierRecords }
    return earlierRecords.followed(by: now)
  }

  // MARK: Reading what a step writes

  /// The instant that a step's `{instant}` names, for `{duration} after {request}` once that request
  /// was sent; nil before.
  public func instant(_ written: WrittenInstant) throws -> Instant? {
    switch written {
    case .elapsed(let ms): return start + ms
    case .date(let date, let time): return try instant(date, time)
    case .after(let ms, let reference): return log.request(reference).map { $0.sentAt + ms }
    }
  }

  /// A time of a date in the app's zone (STEPS 3.2 `{time}`): it occurs exactly once there.
  public func instant(_ date: CivilDate, _ time: WrittenTime) throws -> Instant {
    let all = Zones.instants(date, time, in: appZone)
    guard all.count == 1 else {
      throw StepError("\(date) \(time.hour):\(time.minute) occurs \(all.count) times in \(appZone.id)")
    }
    return all[0]
  }

  /// The selected date: that of the instant under the needle, which the tape's state `needle-time`
  /// gives. The app writes an instant of STEPS 10.3 as whole milliseconds since 1970.
  public func selectedDate() async throws -> CivilDate {
    guard case .states(let states) = try await device.side.read(.states(id: "time-tape")),
      let ms = states["needle-time"].flatMap({ Int64($0) })
    else { throw StepError("the time tape has no state needle-time") }
    return Zones.wallClock(Instant(ms: ms), in: appZone).0
  }

  func describe(_ t: Instant) -> String {
    let (date, seconds) = Zones.wallClock(t, in: appZone)
    let ms = (t.ms % 1000 + 1000) % 1000
    let clock = String(format: "%02d:%02d:%02d.%03d", seconds / 3600, seconds / 60 % 60, seconds % 60, ms)
    return "\(date) \(clock) (\(String(format: "%.3f", Double(t - start) / 1000)) s)"
  }
}

/// The real-time limits of D6.8, in milliseconds. A limit never moves S and is never a pass.
public enum StepLimits {
  /// STEPS 5.5 asks for 60 s at least. Near a pole the app reads 3200 elevation tiles: on GitHub's Intel Macs
  /// one to over two minutes' work (round 9).
  public static let step = 240_000
  /// After a step that makes a whole `Sun & shade` day compute at the reference view (STEPS 5.5).
  public static let wholeDay = 300_000
  public static let scenario = 360_000
  /// A journey, or a scenario with a restart of the device: over 12 min on a slow one of GitHub's Intel Macs, when XCTest gave up its
  /// first try to reach the restarted simulator (round 10).
  public static let longScenario = 1_200_000
  /// A timing step, which may compute 16 whole days: on GitHub's Intel Macs 3 min once, over 5 min another
  /// time (rounds 9 and 10).
  public static let measurement = 600_000
  /// A timing scenario: two such steps.
  public static let timingScenario = 1_200_000
}
