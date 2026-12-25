import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineHarness

/// A runner on the model device with the stub, and scenarios written in the test.
@MainActor
final class Rig {
  let folder = NSTemporaryDirectory() + "sunshine-runner-\(UUID().uuidString)"
  let device: ModelDevice
  let runner: Runner

  init(modes: StepModes = StepModes(), options: Runner.Options = Runner.Options()) throws {
    device = ModelDevice.stub(folder: folder)
    let book = try StepBook(vocabulary: Repository.vocabulary(), registry: Registry.all(), allowMissing: true)
    runner = Runner(device: device, book: book, modes: modes, options: options)
  }
  deinit { try? FileManager.default.removeItem(atPath: folder) }

  var process: ModelProcess { device.process as! ModelProcess }

  static func scenario(_ steps: String, name: String = "a", tags: String = "@ios") throws -> Scenario {
    try Gherkin.read("Feature: test\n\(tags)\nScenario: \(name)\n\(steps)", file: "test.feature").scenarios[0]
  }

  func world() throws -> World { try World(device: device, scenario: try Self.scenario("Given the app is launched")) }
}

@MainActor
@Suite("The runner", .timeLimit(.minutes(2)))
struct RunnerTests {
  @Test("a step without a definition fails by its number, after the steps before it")
  func missing() async throws {
    let rig = try Rig()
    var registry = Registry()
    registry.base()
    let book = try StepBook(vocabulary: Repository.vocabulary(), registry: registry, allowMissing: true)
    let runner = Runner(device: rig.device, book: book, modes: StepModes(), options: Runner.Options())
    let result = await runner.run(
      try Rig.scenario("Given the app is launched\nWhen the user drags the time tape until the needle is at 10:00"))
    guard case .failed(let step) = result.outcome else {
      Issue.record("\(result.outcome)")
      return
    }
    #expect(step.index == 2 && step.message.hasPrefix("step 75 has no definition yet"))
  }

  @Test("a step without a pattern fails")
  func unknown() async throws {
    let result = await (try Rig()).runner.run(try Rig.scenario("Given the app is sunk"))
    guard case .failed(let step) = result.outcome else {
      Issue.record("\(result.outcome)")
      return
    }
    #expect(step.index == 1)
  }

  @Test("a step that the model cannot do makes the scenario not run, and nothing of it runs")
  func notRun() async throws {
    let rig = try Rig(modes: StepModes(rows: [54: .init(model: false, row: "54 the state is discarded")]))
    let result = await rig.runner.run(try Rig.scenario("Given the app is launched\nWhen the app is closed"))
    #expect(result.outcome == .notRun("needs the simulator for step 54 (D6.6: 54 the state is discarded)"))
    #expect(rig.process.agent?.app == nil)
  }

  @Test("only an app whose process has gone has ended; a broken link says so")
  func lostApp() {
    let reset = LinkError.broken("recv: Connection reset by peer")
    #expect(
      Runner.message(LinkError.closed, isAlive: false)
        == "the app ended unexpectedly (the link is closed by its other end)")
    #expect(
      Runner.message(reset, isAlive: true)
        == "the driver lost the app, which still runs: the link: recv: Connection reset by peer")
    #expect(Runner.message(reset, isAlive: nil) == "the driver lost the app: the link: recv: Connection reset by peer")
  }

  @Test("a window that no device has is not run")
  func window() async throws {
    let result = await (try Rig()).runner.run(
      try Rig.scenario("Given the app is launched", tags: "@ios @window-500x500"))
    guard case .notRun(let reason) = result.outcome else {
      Issue.record("\(result.outcome)")
      return
    }
    #expect(reason.contains("500"))
  }

  @Test("a step over its limit fails with what is busy, and the next scenario is not touched by it")
  func limit() async throws {
    var options = Runner.Options()
    // Only the step with the job, which runs until it is cancelled: no other step is timed here.
    options.stepMs = 200
    options.stepMsFrom = 2
    let rig = try Rig(options: options)
    let slow = await rig.runner.run(
      try Rig.scenario("Given the app is launched\nWhen the stub does `job 600000`"))
    guard case .failed(let step) = slow.outcome else {
      Issue.record("\(slow.outcome)")
      return
    }
    #expect(step.index == 2 && step.message.contains("the stub's job"), "\(step.message)")
    // The same device, with the limits of a run.
    let runner = Runner(device: rig.device, book: rig.runner.book, modes: StepModes())
    let next = await runner.run(try Rig.scenario("Given the app is launched\nThen `#stub-log` is not shown"))
    #expect(next.outcome == .passed)
  }

  @Test("what a scenario leaves behind is noted, and the next one gets a new process")
  func leak() async throws {
    let rig = try Rig()
    let first = await rig.runner.run(
      try Rig.scenario(
        "Given the app is launched\nWhen the stub does `leak timer`\nAnd the stub does `timer 9000 x`", name: "leaks"))
    #expect(first.outcome == .passed && first.notes.isEmpty)
    let agent = rig.process.agent
    let next = await rig.runner.run(try Rig.scenario("Given the app is launched"))
    #expect(next.outcome == .passed)
    #expect(next.notes.count == 1 && next.notes[0].hasPrefix("left behind by test: leaks: the timer"))
    #expect(rig.process.agent !== agent)
  }

  @Test("the tables of the steps' modes and the definitions fit each other")
  func modes() throws {
    var registry = Registry()
    registry.define(1, "datetime") { _, _, _ in }
    registry.define(2, "text") { _, _, _ in }
    let modes = StepModes(rows: [
      2: .init(model: true, row: ""), 3: .init(model: true, row: ""), 199: .init(model: true, row: ""),
    ])
    #expect(
      modes.findings(for: registry) == [
        "step 1 has a definition and no row in ios/harness/steps/",
        "step 3 has a row in ios/harness/steps/ and no definition",
      ])
  }
}

/// How the app's process ends and what the system keeps (steps 51 to 61).
@MainActor
@Suite("The app's life", .timeLimit(.minutes(1)))
struct LifeTests {
  func launched(_ rig: Rig) async throws -> World {
    let world = try rig.world()
    _ = try await rig.device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    try await world.launch()
    try await world.settle()
    return world
  }
  func start(_ rig: Rig) -> String? {
    try? rig.process.app().element("stub-start").hostedText
  }

  @Test("the user closes the app: the next launch is a new one, and the data stay")
  func closed() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    try await rig.device.side.stub("setting shown kept")
    try await world.end(.closedByUser)
    #expect(!world.isRunning && !world.systemHoldsState)
    try await world.launch()
    #expect(start(rig) == "launched")
    #expect(try rig.process.app().element("stub-setting").hostedText == "kept")
    #expect(world.launches.count == 2)
  }

  @Test("the process ends in the background: the return restores the scene")
  func restored() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    try await rig.device.side.stub("text stub-log here")
    try await world.end(.endedInBackground)
    #expect(world.systemHoldsState)
    try await world.comeBack()
    #expect(start(rig) == "restored here")
  }

  @Test("the system kills the app in front: nothing was kept, so the return is a launch")
  func killed() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    try await world.end(.killed)
    try await world.comeBack()
    #expect(start(rig) == "launched")
  }

  @Test("the app leaves the front and comes back in its process")
  func background() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    try await world.leave()
    await #expect(throws: StepError.self) { try await world.leave() }
    try await world.comeBack()
    #expect(try rig.process.app().element("stub-log").hostedText == "returned")
    #expect(world.launches.count == 1)
  }

  @Test("a request that the ended process had sent is over")
  func requests() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    world.servers.rules = { _, _ in ServerAnswer(.silence) }
    try await rig.device.side.stub("request https://photon.komoot.io/api/?q=a")
    try await world.settle()
    #expect(world.log.entries.count == 1 && world.log.entries[0].end == nil && world.servers.held.count == 1)
    try await world.end(.killed)
    #expect(world.log.entries[0].end == .processEnded && world.servers.held.isEmpty)
  }
}
