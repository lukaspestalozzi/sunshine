import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineHarness

@Suite("The window and the text size of a device")
struct DeviceWindowTests {
  @Test("a device turned twice has its window again, and its insets turn with it")
  func turned() {
    for window in WindowMetrics.devices {
      #expect(window.turned.turned == window)
      #expect(window.turned.width == window.height && window.turned.height == window.width)
      #expect(WindowMetrics.fullScreen(width: window.height, height: window.width) == window.turned)
    }
    let phone = WindowMetrics(width: 402, height: 874, top: 62, bottom: 34)
    #expect(phone.turned == WindowMetrics(width: 874, height: 402, bottom: 21, left: 62, right: 62))
    let pad = WindowMetrics.device(width: 820, height: 1180)
    #expect(pad.turned == WindowMetrics(width: 1180, height: 820, top: 24, bottom: 20, scale: 2))
  }

  @Test("no device has a window of another size")
  func unknown() {
    #expect(WindowMetrics.fullScreen(width: 700, height: 500) == nil)
    #expect(WindowMetrics.fullScreen(width: 410, height: 1180) == nil)
  }

  @Test(
    "a text size in percent is the size of Dynamic Type whose body text is nearest",
    arguments: [
      (80.0, "XS", 2.4), (85, "XS", -2.6), (100, "L", 0), (200, "AccessibilityL", -5.9),
      (310, "AccessibilityXXXL", 1.8),
    ])
  func textSizes(percent: Double, category: String, error: Double) {
    let size = DynamicType.nearest(to: percent)
    #expect(size.category == category && abs(size.percent - percent - error) < 0.06, "\(size)")
  }
}

@MainActor
@Suite("The steps of the device and the app's life", .serialized, .timeLimit(.minutes(2)))
struct DeviceLifecycleStepsTests {
  private static let numbers: Set<Int> = [2, 44, 45, 46, 48, 49, 55, 56, 57, 58, 59, 60, 61, 209, 210, 219, 251, 255]

  /// The steps of this package in the app's scenarios: each scenario that states something no scenario
  /// before it did.
  @Test("every device that a scenario states is taken, on the device whose tag it has")
  func written() async throws {
    let rig = try Rig()
    let folder = rig.folder + "-whole"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let device = WholeDevice(folder: folder)
    var seen: Set<String> = []
    var defined: Set<Int> = []
    for scenario in try Repository.features().flatMap(\.scenarios) {
      let calls = scenario.steps.compactMap { try? rig.runner.book.call($0) }.filter {
        Self.numbers.contains($0.number)
      }
      let texts = calls.map {
        "\(scenario.window) \($0.number) \($0.arguments.reading.parameters) \($0.arguments.reading.words)"
      }
      guard !seen.isSuperset(of: texts) else { continue }
      seen.formUnion(texts)
      await Task.yield()
      _ = try await device.send(.newScenario(ScenarioSeed(name: scenario.id, state: SeamState.plain())))
      let world = try World(device: device, scenario: scenario, window: scenario.window)
      for call in calls {
        defined.insert(call.number)
        await Task.yield()
        // What runs before these steps in the scenario: an app that runs, or is closed.
        if [55, 58, 59, 60, 255].contains(call.number), world.life == .notRunning { try await world.launch() }
        if call.number == 56, world.life == .inFront { try await world.leave() }
        if call.number == 209, world.isRunning { try await world.end(.closedByUser) }
        do {
          let body = try #require(call.body)
          try await body(world, device, call.arguments)
        } catch {
          // The stub downloads nothing.
          if call.number == 255, "\(error)".contains("no continued-processing task runs") { continue }
          Issue.record("\(scenario.id), step \(call.number): \(error)")
        }
      }
      if await !device.isRunning { try await device.start() }
    }
    // Step 210 stands in no scenario of the app (G12), and step 219 in none since the change device-journeys.
    #expect(defined == Self.numbers.subtracting([210, 219]))
    #expect(seen.count > 40)
  }

  /// The scenarios of the self-test that need the simulator, with their expected outcomes.
  @Test("the self-test's scenarios of the steps that the model cannot do hold on a device that can")
  func selftest() async throws {
    let folder = NSTemporaryDirectory() + "sunshine-lifecycle-\(UUID().uuidString)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let device = WholeDevice(folder: folder)
    let book = try StepBook(vocabulary: Repository.vocabulary(), registry: Registry.all(), allowMissing: true)
    let modes = try StepModes(folder: "\(Repository.root)/ios/harness/steps")
    let runner = Runner(device: device, book: book, modes: modes)
    let features = try Gherkin.readAll(in: "\(Repository.root)/ios/harness/selftest")
    // Those of the text size stand with the other pairs of D6.5 point 3.
    let ours =
      features.filter { $0.capability == "device-lifecycle" }.flatMap(\.scenarios)
      + features.filter { $0.capability == "isolation" }.flatMap(\.scenarios).filter {
        $0.name.contains("the text size")
      }
    // The language and the form of the clock are the system's: no double has them.
    let scenarios = try ours.filter {
      let numbers = Set(try $0.steps.map { try book.call($0).number })
      let needs = !numbers.isDisjoint(with: [9046, 9048]) || numbers.contains { modes.needsSimulator($0) }
      return needs && !numbers.contains(49)
    }
    #expect(scenarios.count == 13)
    for scenario in scenarios {
      let result = SelftestCommand.judged(await runner.run(scenario))
      #expect(result.outcome == .passed, "\(scenario.name): \(result.outcome)")
    }
  }

  @Test("a return without the state that the system took fails, and says what the system had")
  func lostState() async throws {
    let folder = NSTemporaryDirectory() + "sunshine-lifecycle-\(UUID().uuidString)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let device = WholeDevice(folder: folder)
    let world = try Rig().world()
    let own = try World(device: device, scenario: world.scenario)
    _ = try await device.send(.newScenario(ScenarioSeed(name: "a", state: own.state)))
    try await own.launch()
    try await own.end(.endedInBackground)
    device.lost = "no file"
    await #expect(throws: StepError("the system did not give the app its state back: no file")) {
      try await own.comeBack()
    }
    // A launch needs none.
    try await own.launch()
    try await own.end(.closedByUser)
    try await own.comeBack()
    try await own.end(.endedInBackground)
    device.lost = nil
    try await own.comeBack()
    #expect(own.isRunning)
  }

  @Test("the app starts with S and the zone as they are when it starts, in a process that ran before")
  func world() async throws {
    let rig = try Rig()
    let world = try rig.world()
    _ = try await rig.device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    try await world.setZone("America/New_York")
    try world.setStart(try world.instant(CivilDate(year: 2025, month: 7, day: 1), WrittenTime("06:00")))
    try await world.advance(byMs: 60_000)
    try await world.launch()
    let clock = try #require(rig.process.agent).platform.clock
    #expect(clock.zone.id == "America/New_York")
    // 06:01 in New York in summer.
    #expect(clock.now == Instant(ms: 1_751_364_060_000))
  }

  @Test("a screen that goes off over another app brings nothing back when it goes on")
  func screen() async throws {
    let rig = try Rig()
    let world = try rig.world()
    try await world.launch()
    try await world.leave()
    try await world.turnScreen(on: false)
    try await world.turnScreen(on: true)
    #expect(world.life == .inBackground)
    await #expect(throws: StepError.self) { try await world.turnScreen(on: true) }
    try await world.comeBack()
    try await world.turnScreen(on: false)
    #expect(world.life == .inBackground)
    await #expect(throws: StepError.self) { try await world.turnScreen(on: false) }
    try await world.turnScreen(on: true)
    #expect(world.life == .inFront)
  }

  @Test("an app that ends while the screen is off is restored when it goes on")
  func screenAndEnd() async throws {
    let rig = try Rig()
    let result = await rig.runner.run(
      try Rig.scenario(
        """
        Given the app is launched
        When the stub does `text stub-log noted`
        And the screen turns off
        And the app's process ends
        And the screen turns on
        Then `#stub-start` shows `restored noted`
        """))
    #expect(result.outcome == .passed)
  }

  @Test("on the model a running app stays on its device, and the iPad's small window is made full again")
  func modelWindow() async throws {
    let rig = try Rig()
    let system = rig.device.system
    let pad = WindowMetrics.device(width: 820, height: 1180)
    try await system.setWindow(width: 820, height: 1180, aboutThatSize: false)
    #expect(try await rig.device.screen.window() == pad)
    try await rig.device.side.launch(LaunchRequest(window: pad))
    try await system.setWindow(width: 410, height: 1180, aboutThatSize: true)
    #expect(try await rig.device.screen.window().width == 410)
    try await system.setWindow(width: 820, height: 1180, aboutThatSize: false)
    #expect(try await rig.device.screen.window() == pad)
    let error = await #expect(throws: SideError.self) {
      try await system.setWindow(width: 400, height: 850, aboutThatSize: false)
    }
    #expect(error?.kind == .notOnThisDevice)
  }

  @Test("the window that a step states is the next launch's, also while no process runs")
  func windowOfTheNextLaunch() async throws {
    let rig = try Rig()
    let world = try rig.world()
    try await world.launch()
    try await world.processEnds()
    try await world.rotate(to: .landscape)
    #expect(world.window == WindowMetrics.standard.turned)
    try await world.launch()
    #expect(try await rig.device.screen.window() == WindowMetrics.standard.turned)
  }
}

extension SeamState {
  /// STEPS 4.1.
  fileprivate static func plain() throws -> SeamState {
    SeamState(now: Instant(ms: 1_766_314_800_000), zone: try Zones.table("Europe/Zurich"))
  }
}
