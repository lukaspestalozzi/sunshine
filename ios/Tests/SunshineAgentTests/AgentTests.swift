import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineAgent

/// The agent with the stub's app: a scenario's life, the parts of the simulated seam and the idle
/// condition (design D5.2, D5.3, D6.5), the same through a socket and without one.
@MainActor
@Suite("The agent", .timeLimit(.minutes(1)))
struct AgentTests {
  static let now = Instant(ms: 1_766_314_800_000)
  static let place = LatLon(lat: 46.6863, lon: 7.8632)
  static let tile = TileKey(z: 12, x: 2137, y: 1445)

  /// An agent in a folder of its own, the driver's end to it, and what the app did so far.
  @MainActor
  final class Rig {
    let folder = NSTemporaryDirectory() + "sunshine-agent-\(UUID().uuidString)"
    let agent: Agent
    let side: any Side
    var events: [SideEvent] = []

    init(byLink: Bool = false) throws {
      let agent = Agent(factory: StubApp.factory, backing: FileBacking(folder: folder), cores: 2)
      agent.teardownLimitMs = 300
      self.agent = agent
      if byLink {
        let (driver, app) = try StreamSocket.pair()
        LinkServer(app).serve { await agent.answer($0) }
        side = LinkSide(driver)
      } else {
        side = DirectSide { agent }
      }
    }
    deinit { try? FileManager.default.removeItem(atPath: folder) }

    @discardableResult
    func scenario() async throws -> [String] {
      try await side.newScenario(ScenarioSeed(name: "a", state: SeamState(now: AgentTests.now, zone: Self.utc))).leaks
    }
    static let utc = TableZone(id: "UTC", initialOffset: 0, rows: [])

    func launched() async throws {
      try await scenario()
      try await side.launch(LaunchRequest())
      try await idle()
    }
    @discardableResult
    func idle(limitMs: Int = 5000) async throws -> IdleReport {
      let report = try await side.idle(limitMs: limitMs)
      events += report.events
      return report
    }
    func does(_ command: String) async throws {
      try await side.stub(command)
      try await idle()
    }
    func text(_ id: String) -> String? { try? agent.running().element(id).hostedText }
  }

  @Test("a scenario runs alike through the link and without it", arguments: [false, true])
  func bothSides(_ byLink: Bool) async throws {
    let rig = try Rig(byLink: byLink)
    try await rig.launched()
    try await rig.does("timer 500 rang")
    #expect(try await rig.side.nextDue() == Self.now + 500)
    #expect(try await rig.side.setTime(Self.now + 499) == DueReport(fired: 0))
    #expect(rig.text("stub-log") == nil)
    #expect(try await rig.side.setTime(Self.now + 500) == DueReport(fired: 1))
    #expect(rig.text("stub-log") == "rang")
    #expect(
      try await rig.side.read(.camera) == .camera(CameraReading(centre: LatLon(lat: 46.8182, lon: 8.2275), zoom: 10)))
    await #expect(throws: SideError.self) { try await rig.side.launch(LaunchRequest()) }
    #expect(try await rig.scenario() == [])
  }

  @Test("idle waits for a computation, and gives up after its limit with the job's name")
  func idle() async throws {
    let rig = try Rig()
    try await rig.launched()
    try await rig.does("job 50")
    #expect(rig.text("stub-log") == "job done")
    try await rig.side.stub("job 400")
    let report = try await rig.idle(limitMs: 50)
    #expect(report.outcome == .limit)
    #expect(report.busy == ["the stub's job"])
    #expect(try await rig.idle().outcome == .idle)
  }

  @Test("a request reaches the driver, and its answer the app; a cancelled one hears nothing")
  func requests() async throws {
    let rig = try Rig()
    try await rig.launched()
    try await rig.does("request https://photon.komoot.io/api/?q=a")
    guard case .request(let id, let url, _, let at) = rig.events.last else {
      Issue.record("no request in \(rig.events)")
      return
    }
    #expect(url == "https://photon.komoot.io/api/?q=a" && at == Self.now)
    try await rig.side.deliver(
      HttpDelivery(request: id, what: .answer(status: 200, headers: [:], body: Blob(Data([1, 2])))))
    try await rig.idle()
    #expect(rig.text("stub-answer") == "200, 2 bytes")
    try await rig.does("request https://photon.komoot.io/api/?q=b")
    try await rig.does("cancel")
    #expect(rig.events.last == .cancelled(id: id + 1, at: Self.now))
    try await rig.side.deliver(HttpDelivery(request: id + 1, what: .failure(.timeout)))
    try await rig.idle()
    #expect(rig.text("stub-answer") == "200, 2 bytes")
  }

  @Test("a full storage refuses a tile; the process ends at a tile and the write is lost")
  func storage() async throws {
    let rig = try Rig()
    try await rig.launched()
    try await rig.does("tile map 12/2137/1444")
    #expect(rig.text("stub-log") == "stored 1")
    try await rig.side.storage(.condition(.full))
    try await rig.does("tile map \(Self.tile)")
    #expect(rig.text("stub-log") != "stored 2")
    try await rig.side.storage(.condition(.sufficient))
    let end = StoringTile(kind: .map, key: Self.tile, losesPower: false)
    try await rig.side.storage(.endProcess(at: end))
    try await rig.side.stub("tile map \(Self.tile)")
    #expect(try await rig.idle().outcome == .processEnding)
    #expect(rig.events.last == .processEnding(end))
    #expect(await rig.agent.endProcess() == [])

    let next = Agent(factory: StubApp.factory, backing: FileBacking(folder: rig.folder), cores: 2)
    let side = DirectSide { next }
    try await side.resume(rig.agent.state)
    try await side.launch(LaunchRequest())
    try await side.stub("tile map 12/2137/1446")
    _ = try await side.idle(limitMs: 5000)
    #expect(try next.running().element("stub-log").hostedText == "stored 2")
  }

  @Test(
    "the teardown names what the app leaves behind",
    arguments: [
      ("leak timer", "timer 5000 x", "timer"), ("leak request", "request https://photon.komoot.io/api/?q=a", "request"),
      ("leak graph", "text stub-log x", "graph"), ("leak job", "text stub-log x", "a job that never ends"),
    ])
  func leaks(_ leak: String, _ command: String, _ named: String) async throws {
    let rig = try Rig()
    try await rig.launched()
    try await rig.does(leak)
    try await rig.does(command)
    let leaks = try await rig.scenario()
    #expect(leaks.contains { $0.contains(named) }, "\(leaks)")
  }

  @Test("the next scenario finds a fresh install and the stated world")
  func wiped() async throws {
    let rig = try Rig()
    try await rig.launched()
    try await rig.does("setting shown left behind")
    try await rig.does("local kept yes")
    try await rig.does("tile map \(Self.tile)")
    try await rig.side.setConnectivity(.offline)
    try await rig.side.system(.reduceMotion(true))
    #expect(try await rig.scenario() == [])
    #expect(rig.agent.platform.storage.settings.keys.isEmpty && rig.agent.platform.storage.local.keys.isEmpty)
    #expect(rig.agent.platform.connectivity.isOnline && !rig.agent.platform.system.reduceMotion)
    #expect(try FileManager.default.contentsOfDirectory(atPath: rig.folder + "/databases") == [])
  }

  @Test("the system restores the scene that it kept, once")
  func restores() async throws {
    let rig = try Rig()
    try await rig.launched()
    try await rig.does("timer 0 seen")
    try rig.agent.leaveFront()
    let next = Agent(
      factory: StubApp.factory, backing: FileBacking(folder: rig.folder), restored: rig.agent.savedState, cores: 2)
    let side = DirectSide { next }
    try await side.resume(rig.agent.state)
    try await side.launch(LaunchRequest(start: .restore))
    #expect(try next.running().element("stub-start").hostedText == "restored seen")
    #expect(next.savedState == nil)
  }

  @Test("a saved state that the app cannot read is an error, not a launch")
  func unreadableState() async throws {
    let folder = NSTemporaryDirectory() + "sunshine-agent-\(UUID().uuidString)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let agent = Agent(
      factory: .sunshine, backing: FileBacking(folder: folder), restored: Data(#"{"page":"map"}"#.utf8), cores: 2)
    agent.teardownLimitMs = 300
    let side = DirectSide { agent }
    let error = await #expect(throws: SideError.self) { try await side.launch(LaunchRequest(start: .restore)) }
    #expect(error?.description.hasPrefix("the app cannot read its saved state of 14 bytes: ") == true)
  }

  @Test("what the system had of the scene says where a state was lost")
  func sceneReading() {
    var scene = SceneReading()
    scene.session = "0741C760-6E46"
    #expect(
      scene.description
        == "the system asked the process before for nothing; the scene 0741C760 came with no activity")
    let activity = SceneReading.Activity(type: "com.sunshine.app.state", bytes: 312)
    scene.handed = SceneReading.Handed(processID: 5, activity: activity, isInBackground: true)
    #expect(!scene.hasState)
    scene.came = SceneReading.Activity(type: "other", bytes: nil)
    #expect(
      scene.description == "process 5 gave the activity com.sunshine.app.state with 312 bytes in the background; "
        + "the scene 0741C760 came with the activity other with no state")
    #expect(!scene.hasState)
    scene.came = activity
    #expect(scene.hasState)
  }

  @Test("a typed text has arrived when the field and the app's model both have it")
  func typed() {
    let empty = TypedReading(shown: "", known: "Search for a place")
    let reading = { TypedReading(shown: $0, known: $1) }
    #expect(!empty.hasTaken("eiger", since: empty))
    #expect(!reading("eig", "eig").hasTaken("eiger", since: empty))
    #expect(!reading("eiger", "Search for a place").hasTaken("eiger", since: empty))
    #expect(!reading("eiger", "eige").hasTaken("eiger", since: empty))
    #expect(reading("eiger", "eiger").hasTaken("eiger", since: empty))
    // Where the model has no such field, UIKit's text alone counts.
    #expect(reading("eiger", nil).hasTaken("eiger", since: empty) && TypedReading().hasTaken("eiger", since: empty))
    // Return and Backspace.
    #expect(reading("eiger", "eiger").hasTaken("\n", since: reading("eiger", "eiger")))
    #expect(!reading("eige", "eiger").hasTaken("\u{8}", since: reading("eiger", "eiger")))
    #expect(!reading("e", "e").hasTaken("\u{8}", since: reading("e", "e")))
    #expect(reading("", "Search").hasTaken("\u{8}", since: reading("e", "e")))
    #expect(reading("", "Search").hasTaken("\u{8}", since: reading("", "Search")))
  }

  @Test("the text of the edited field in the model, by its id or by the focus")
  func knownText() async throws {
    let rig = try Rig()
    #expect(rig.agent.knownText(of: "search-field") == nil)
    try await rig.launched()
    let field = try rig.agent.running().element("search-field")
    field.hostedChangeText("eiger")
    #expect(rig.agent.knownText(of: "search-field") == "eiger" && rig.agent.knownText(of: nil) == nil)
    field.hostedActivate()
    #expect(rig.agent.knownText(of: nil) == "eiger")
  }
}

/// The parts of the seam that the driver states.
@MainActor
@Suite("The simulated platform")
struct SimulatedPlatformTests {
  let parts: SimulatedPlatform
  let position = Position(place: AgentTests.place, accuracy: 12, takenAt: AgentTests.now)

  init() {
    parts = SimulatedPlatform(
      state: SeamState(now: AgentTests.now, zone: TableZone(id: "UTC", initialOffset: 0, rows: [])),
      backing: FileBacking(folder: NSTemporaryDirectory() + "sunshine-parts-\(UUID().uuidString)"), cores: 1)
  }

  @Test("positions come only with access and with the services on")
  func location() {
    var heard: [Position] = []
    var changes = 0
    parts.location.onAccessChange { changes += 1 }
    parts.location.requestWhenInUse()
    parts.location.requestWhenInUse()
    #expect(parts.location.reading.questions == 2 && parts.location.reading.dialogIsOpen)
    parts.location.start(bestAccuracy: true) { heard.append($0) }
    parts.location.apply(.report(position))
    #expect(heard.isEmpty)
    parts.location.apply(.access(.whenInUse(precise: true)))
    #expect(changes == 1 && !parts.location.reading.dialogIsOpen)
    parts.location.apply(.report(position))
    #expect(heard == [position])
    parts.location.apply(.services(on: false))
    parts.location.apply(.report(position))
    #expect(heard.count == 1 && changes == 2)
    parts.location.stop()
    parts.location.apply(.services(on: true))
    parts.location.apply(.report(position))
    #expect(heard.count == 1 && !parts.location.reading.isReceiving)
  }

  @Test("a network without internet access counts as a connection")
  func connectivity() {
    var heard: [Bool] = []
    parts.connectivity.onChange { heard.append($0) }
    for network in [ConnectivityState.withoutInternet, .offline, .offline, .onlineThroughMobileData] {
      parts.connectivity.set(network)
    }
    #expect(heard == [false, true])
  }

  @Test("the system ends or refuses the background task")
  func background() {
    var stops = 0
    #expect(!parts.background.apply(.stop))
    let task = parts.background.begin(title: "Download") { stops += 1 }
    task?.report(subtitle: "half", done: 1, total: 2)
    #expect(parts.background.reading?.subtitle == "half" && parts.background.reading?.total == 2)
    #expect(parts.background.apply(.stop) && stops == 1 && parts.background.reading == nil)
    #expect(parts.background.apply(.refuse(true)))
    #expect(parts.background.begin(title: "Download") {} == nil)
  }

  @Test("only the next removal fails")
  func removal() throws {
    parts.storage.apply(.failRemoval(.savedPlaces))
    try parts.storage.checkpoint(.removeTiles)
    #expect(throws: SimulatedStorage.RemovalFailed.self) { try parts.storage.checkpoint(.removePlaces) }
    try parts.storage.checkpoint(.removePlaces)
    parts.storage.endProcess()
    #expect(throws: SimulatedStorage.ProcessEnded.self) { try parts.storage.checkpoint(.removePlaces) }
  }

  @Test("the stated horizon holds within its radius")
  func horizon() {
    let stated = StatedHorizon(lower: [Float](repeating: 1, count: 360))
    var overrides = OverrideState()
    overrides.apply(.horizon(at: AgentTests.place, stated))
    parts.hook.set(overrides)
    #expect(parts.hook.horizon(at: AgentTests.place) == stated)
    #expect(parts.hook.horizon(at: LatLon(lat: 45, lon: 7)) == nil)
  }
}
