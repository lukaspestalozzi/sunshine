import Foundation
import SunshineApp
import SunshineCore
import SunshinePresentation
import SunshineState
import Testing

@testable import SunshineAgent
@testable import SunshineHarness

/// A device as the model but for its fingers: it is no `DoorTouch`, a list keeps the first pt of a drag
/// to itself, as UIKit's do, a slider's thumb ends beside the finger, and every event is counted.
private final class PhoneLike: Device {
  let kind = DeviceKind.simulator(runtime: "test", type: "test")
  let side: any Side
  let touch: any Touch
  let screen: any Screen
  let system: any DeviceSystem
  let process: any AppProcess
  let fingers: Fingers

  @MainActor
  init(_ model: ModelDevice, slop: Double, drift: Double) {
    fingers = Fingers(model: model.touch as! ModelTouch, slop: slop, drift: drift)
    (side, touch, screen, system, process) = (model.side, fingers, model.screen, model.system, model.process)
  }

  @MainActor
  final class Fingers: Touch {
    let model: ModelTouch
    let slop, drift: Double
    var events = 0
    init(model: ModelTouch, slop: Double, drift: Double) { (self.model, self.slop, self.drift) = (model, slop, drift) }

    func path(_ fingers: [[TimedPoint]]) async throws {
      events += 1
      var path = fingers[0]
      let (first, last) = (path[0], path[path.count - 1])
      if first.x == last.x, abs(last.y - first.y) > 0 {
        let way = last.y - first.y
        let kept = max(abs(way) - slop, 0) * (way < 0 ? -1 : 1)
        path = [first, TimedPoint(x: last.x, y: first.y + kept, ms: last.ms)]
      } else {
        path[path.count - 1].x += drift
      }
      try await model.path([path])
    }
    func tap(_ p: ScreenPoint, count: Int, fingers: Int) async throws {
      events += 1
      try await model.tap(p, count: count, fingers: fingers)
    }
    func pinch(about p: ScreenPoint, scale: Double) async throws { try await model.pinch(about: p, scale: scale) }
    func rotate(about p: ScreenPoint, degrees: Double) async throws {}
    func tilt(about p: ScreenPoint, by dy: Double) async throws {}
    func type(_ text: String) async throws { try await model.type(text) }
    func replaceText(with text: String) async throws { try await model.replaceText(with: text) }
    func key(_ k: Key) async throws { try await model.key(k) }
    func pick(date: CivilDate) async throws { try await model.pick(date: date) }
    func pick(time: WallTime) async throws { try await model.pick(time: time) }
  }
}

@MainActor
@Suite("The steps of gestures and controls", .timeLimit(.minutes(3)))
struct GesturesControlsStepsTests {
  /// The stub launched, with commands.
  private func launched(_ rig: Rig, on device: (any Device)? = nil, _ commands: [String] = []) async throws -> World {
    let scenario = try Rig.scenario("Given the app is launched")
    let world = try World(device: device ?? rig.device, scenario: scenario)
    _ = try await rig.device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    try await world.launch()
    for command in commands { try await rig.device.side.stub(command) }
    try await world.settle()
    return world
  }
  private func perform(_ text: String, _ rig: Rig, _ world: World) async throws {
    let call = try rig.runner.book.call(.init(keyword: "When", text: text, table: [], line: 1))
    let body = try #require(call.body)
    try await body(world, world.device, call.arguments)
    try await world.settle()
  }
  private var rows: [String] { (1...20).map { "text far-\($0) \($0)" } }
  private func offset(_ world: World) async throws -> Double {
    let snapshot = try await Snapshot(of: world)
    return try #require(snapshot.elements[try snapshot.element(.id("map-screen"))].scroll).offset
  }

  @Test("every text of these steps that the scenarios write is understood")
  func texts() async throws {
    let rig = try Rig()
    let mine = Set(62...69).union([74, 75, 77, 78]).union(80...89).union(92...99).union([221])
    var seen: Set<String> = []
    // Off the main actor: the generator takes longer than the limit of a step that another test measures.
    let features = try await Task.detached { try Repository.features() }.value
    let steps = features.flatMap(\.scenarios).flatMap(\.steps).filter { seen.insert($0.text).inserted }
    let calls = steps.compactMap { try? rig.runner.book.call($0) }.filter { mine.contains($0.number) }
    #expect(calls.count > 150)
    // What the stub does not have. Any other message would say that a text was not read.
    let missing = [
      "is not on the screen", "is not open", "no text field has the focus", "no dialog is open", "visible span",
      "offers no action", "does not scroll", "needs the simulator", "is not on the tape's day",
    ]
    for call in calls {
      let world = try await launched(rig)
      let body = try #require(call.body)
      do {
        try await body(world, rig.device, call.arguments)
      } catch {
        #expect(
          missing.contains { "\(error)".contains($0) },
          "step \(call.number) \(call.arguments.reading.parameters): \(error)")
      }
    }
  }

  @Test("each step takes the S that STEPS gives it")
  func clock() async throws {
    let rig = try Rig()
    let commands = ["controls", "action map Zoom in"]
    for (text, ms) in [
      ("the user drags the map 100 pt left", 1000), ("the user pans the map to Interlaken", 1000),
      ("the user flings the map up", 1000), ("the user taps the map at the crosshair", 1000),
      ("the user drags the time tape until the needle is at 14:00", 1000), ("the user goes back", 0),
      ("the user drags `#now-button` 10 pt up", 1000), ("the user types `a` in `#search-field`", 0),
      ("the user performs the accessibility action `Zoom in` on `#map`", 1000),
      ("the user performs the accessibility action `Later` on `#time-tape`", 0), ("the user searches for `a`", 1000),
      ("the user selects the time 10:00", 0), ("the user moves the slider `#stub-slider` to `50 %`", 0),
    ] {
      let world = try await launched(rig, commands)
      let before = world.now
      try await perform(text, rig, world)
      #expect(world.now - before == Int64(ms), "\(text)")
    }
  }

  @Test("a switch is tapped only when it is in the other state")
  func toggle() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    for (state, isOn) in [("off", false), ("on", true), ("on", true), ("off", false)] {
      try await perform("the user turns `#stub-switch` \(state)", rig, world)
      #expect(try rig.process.app().element("stub-switch").hostedIsOn == isOn)
    }
  }

  @Test("a list scrolls by the stated way, no further than it goes, where its first pt are lost")
  func scrollBy() async throws {
    let rig = try Rig()
    let phone = PhoneLike(rig.device, slop: 10, drift: 0)
    let world = try await launched(rig, on: phone, rows)
    try await perform("the user scrolls `#map-screen` down by 120 pt", rig, world)
    #expect(try await abs(offset(world) - 120) <= 0.5)
    #expect(phone.fingers.events == 2)
    try await perform("the user scrolls `#map-screen` up by 50 pt", rig, world)
    #expect(try await abs(offset(world) - 70) <= 0.5)
    try await perform("the user scrolls `#map-screen` up by 500 pt", rig, world)
    #expect(try await offset(world) <= 0.5)
  }

  @Test("a list scrolls until an element is in view and no further, with few events")
  func scrollUntil() async throws {
    let rig = try Rig()
    let phone = PhoneLike(rig.device, slop: 10, drift: 0)
    let world = try await launched(rig, on: phone, rows)
    try await perform("the user scrolls `#map-screen` until `#coordinates-text` is in view", rig, world)
    #expect(phone.fingers.events == 0)
    try await perform("the user scrolls `#map-screen` until `#far-20` is in view", rig, world)
    let snapshot = try await Snapshot(of: world)
    let frame = snapshot.elements[try snapshot.element(.id("far-20"))].frame
    #expect(abs(frame.maxY - 850) <= 1 && phone.fingers.events <= 4)
  }

  @Test("a slider reaches its stop where the thumb ends beside the finger", arguments: [0.0, 120, -120])
  func slider(_ drift: Double) async throws {
    let rig = try Rig()
    let phone = PhoneLike(rig.device, slop: 0, drift: drift)
    let world = try await launched(rig, on: phone)
    for stop in ["40 %", "20 %", "30 %"] {
      try await perform("the user moves the slider `#stub-slider` to `\(stop)`", rig, world)
      #expect(try rig.process.app().element("stub-slider").hostedValue == stop)
    }
    #expect(phone.fingers.events <= (drift == 0 ? 3 : 9))
  }

  @Test("on a phone a gesture fails under what covers the map")
  func covered() async throws {
    let rig = try Rig()
    let phone = PhoneLike(rig.device, slop: 0, drift: 0)
    let world = try await launched(rig, on: phone, ["text location-notice No", "frame location-notice 100 400 200 60"])
    let error = await #expect(throws: StepError.self) {
      try await perform("the user taps the map at the crosshair", rig, world)
    }
    #expect(error?.description.contains("covered by #location-notice") == true)
    #expect(phone.fingers.events == 0)
  }

  @Test(
    "a gesture of two fingers fails where something lies over one of them",
    arguments: [
      ("the user pinches the map to zoom out by 1 level", 80.0),
      ("the user pinches the map to zoom in by 1 level", -40),
      ("the user tries to rotate the map with two fingers", -80),
      ("the user tries to tilt the map with two fingers", 40),
    ])
  func coveredFinger(_ text: String, _ aside: Double) async throws {
    let rig = try Rig()
    let world = try await launched(rig, ["text location-notice No"])
    try await perform(text, rig, world)
    // A small notice over one finger, and not over the middle of the two.
    let crosshair = try await world.crosshair()
    try await rig.device.side.stub("frame location-notice \(crosshair.x + aside - 10) \(crosshair.y - 10) 20 20")
    try await world.settle()
    let error = await #expect(throws: StepError.self) { try await perform(text, rig, world) }
    #expect(error?.description.contains("covered by #location-notice") == true)
  }

  @Test("no finger comes down outside the window")
  func fingerOutside() async throws {
    let rig = try Rig()
    let world = try await launched(rig)
    let (near, far) = (ScreenPoint(x: 100, y: 400), ScreenPoint(x: 200, y: 400))
    _ = try await world.door(about: far, fingers: SimulatorTouch.pinch(about: far, scale: 0.25))
    let error = await #expect(throws: StepError.self) {
      _ = try await world.door(about: near, fingers: SimulatorTouch.pinch(about: near, scale: 0.25))
    }
    #expect(error?.description.contains("outside the window") == true)
  }

  @Test("texts and bounds are noted for later steps")
  func noted() async throws {
    let rig = try Rig()
    let world = try await launched(rig, ["frame now-button 10 20 30 40"])
    try await perform("the text of `#now-button` is noted as `before`", rig, world)
    try await perform("the bounds of `#now-button` are noted as `place`", rig, world)
    #expect(world.notedTexts == ["before": "Now"])
    #expect(world.notedBounds == ["place": ScreenRect(x: 10, y: 20, width: 30, height: 40)])
  }
}

/// The agent's answers and the model's pickers on Sunshine itself.
@MainActor
@Suite("Gestures and controls on the app's graph", .timeLimit(.minutes(1)))
struct GesturesControlsGraphTests {
  private func launched(_ body: (World, ModelDevice) async throws -> Void) async throws {
    let folder = NSTemporaryDirectory() + "sunshine-gestures-\(UUID().uuidString)"
    defer { try? FileManager.default.removeItem(atPath: folder) }
    let device = ModelDevice(factory: .sunshine, folder: folder)
    let world = try World(device: device, scenario: try Rig.scenario("Given the app is launched"))
    _ = try await device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    try await world.launch()
    try await world.settle()
    try await body(world, device)
    _ = try await device.side.newScenario(ScenarioSeed(name: "b", state: world.state))
  }

  @Test("a position and its point on the map, and back")
  func points() async throws {
    try await launched { world, device in
      let centre = try await world.point(of: LatLon(lat: 46.8182, lon: 8.2275))
      #expect(abs(centre.x - 200) < 1e-6 && abs(centre.y - 425) < 1e-6)
      let east = try await world.point(of: LatLon(lat: 46.8182, lon: 8.3275))
      #expect(abs(east.x - 200 - 0.1 / 360 * 512 * 1024) < 1e-6)
      // The shorter way around the world.
      #expect(try await world.point(of: LatLon(lat: 0, lon: -171)).x < 200)
      #expect(try await world.point(of: LatLon(lat: 0, lon: -172)).x > 200)
      guard case .position(let place?) = try await device.side.read(.position(at: east)) else {
        Issue.record("no position")
        return
      }
      #expect(abs(place.lat - 46.8182) < 1e-9 && abs(place.lon - 8.3275) < 1e-9)
    }
  }

  @Test("the pickers take what their dialogs offer, and only while they are open")
  func pickers() async throws {
    try await launched { world, device in
      await #expect(throws: SideError.self) { try await device.touch.pick(time: WallTime(hour: 9, minute: 5)) }
      try await world.tap(.id("date-button"))
      try await world.settle()
      await #expect(throws: SideError.self) {
        try await device.touch.pick(date: CivilDate(year: 1999, month: 12, day: 31))
      }
      try await world.pick(CivilDate(year: 2100, month: 12, day: 31))
      let app = try #require(try (device.process as! ModelProcess).app() as? GraphApp)
      #expect(app.graph.screen.datePicker.date == CivilDate(year: 2100, month: 12, day: 31))
    }
  }

  /// Round 7 on the simulator: "not idle within 60 s; busy: timer page, a display frame". That is what the
  /// wait says of an app that is not stuck when a tap has used up the time: it reads the app a single
  /// time, just when the page begins to come.
  @Test("the time that a finger takes is none of the wait for idle")
  func slowTouch() async throws {
    try await launched { world, _ in
      world.beginStep(limitMs: 400)
      try await Task.sleep(for: .milliseconds(500))
      try await world.tap(.id("settings-button"))
      try await world.settle()
      // The waits of one step count together.
      world.beginStep(limitMs: 0)
      await #expect(throws: StepError.self) { try await world.settle() }
    }
  }

  @Test("a drag up or down from a slider scrolls its page, and one along it moves the thumb")
  func slider() async throws {
    try await launched { world, device in
      let app = try #require(try (device.process as! ModelProcess).app() as? GraphApp)
      app.graph.router.open(.settings)
      try await world.settle()
      let opacity = app.graph.screen.settings.opacity
      func shown(_ id: String) async throws -> ElementSnapshot {
        try #require(try await device.screen.snapshot().first { $0.id == id })
      }
      func drag(right x: Double, down y: Double) async throws {
        let c = try await shown("setting-overlay-opacity").frame.centre
        // Not where the thumb is.
        let start = TimedPoint(x: c.x - 100, y: c.y, ms: 0)
        try await device.touch.path([[start, TimedPoint(x: start.x + x, y: c.y + y, ms: 300)]])
        try await world.settle()
      }
      let before = opacity.index
      try await drag(right: 40, down: -200)
      #expect(opacity.index == before)
      #expect(try await shown("settings-page").scroll?.offset == 200)
      try await drag(right: 250, down: 20)
      #expect(opacity.index > before)
      #expect(try await shown("settings-page").scroll?.offset == 200)
      // The world keeps what a step has chosen, for the overlay's colours.
      #expect(world.overlayOpacity.value == 0.6)
      let book = try StepBook(vocabulary: Repository.vocabulary(), registry: Registry.all(), allowMissing: true)
      let step = try Rig.scenario("When the user moves the slider `#setting-overlay-opacity` to `80 %`").steps[0]
      let call = try book.call(step)
      let body = try #require(call.body)
      try await body(world, device, call.arguments)
      #expect(world.overlayOpacity.value == 0.8)
    }
  }

  @Test("the map fills the window, and a finger's samples are in pt of the view that it touches")
  func views() async throws {
    try await launched { world, device in
      let app = try #require(try (device.process as! ModelProcess).app() as? GraphApp)
      let map = try app.element("map")
      #expect(app.hostedFrame(of: map) == ScreenRect(x: 0, y: 0, width: 400, height: 850))
      let crosshair = try app.element("crosshair")
      #expect(app.hostedFrame(of: crosshair) == ScreenRect(x: 188, y: 413, width: 24, height: 24))
      let chrome = app.graph.screen.map.chrome
      #expect(app.hostedFrame(of: chrome.buttons.settings) == nil, "nobody has measured it")
      chrome.measured(.settingsButton, LayoutSize(width: 48, height: 48))
      let place = try #require(chrome.layout.frames[.settingsButton])
      #expect(
        app.hostedFrame(of: chrome.buttons.settings) == ScreenRect(x: place.x, y: place.y, width: 48, height: 48))

      let now = world.now
      let path = [TimedPoint(x: 110, y: 720, ms: 0), TimedPoint(x: 160, y: 721, ms: 20)]
      let tape = GraphApp.events([path], in: ScreenRect(x: 10, y: 700, width: 380, height: 44), at: now)
      #expect(tape.map { $0.map(\.x) } == [[100], [150]] && tape.map { $0.map(\.y) } == [[20], [21]])
      #expect(tape.map { $0.map(\.phase) } == [[.began], [.ended]] && tape[0][0].at == now)
      #expect(GraphApp.events([path, path], in: nil, at: now).map { $0.map(\.x) } == [[110, 110], [160, 160]])
    }
  }

  @Test("the state for the system is read while the app goes on in front")
  func savedState() async throws {
    try await launched { world, device in
      let app = try #require(try (device.process as! ModelProcess).app() as? GraphApp)
      try await world.tap(.id("settings-button"))
      try await world.settle()
      let saved = try JSONDecoder().decode(SavedState.self, from: app.hostedSavedState())
      #expect(saved.page == .settings && saved == app.graph.savedState())
      let background = try JSONDecoder().decode(SavedState.self, from: app.hostedEnteredBackground())
      #expect(background == saved)
      app.hostedEnteredForeground()
    }
  }

  @Test("a tap outside the dialog closes it, and a key that the app does not take is not said to be taken")
  func outsideAndKeys() async throws {
    try await launched { world, device in
      let app = try #require(try (device.process as! ModelProcess).app() as? GraphApp)
      try await world.tap(.id("date-button"))
      try await world.settle()
      #expect(app.graph.screen.dialog == .date)
      app.hostedTapOutsideDialog()
      try await world.settle()
      #expect(app.graph.screen.dialog == nil && app.graph.screen.sheet.dialog == nil)
      // The dialog is gone without S (design D5.2).
      #expect(world.now == world.start)
      #expect(!app.hostedKey("Escape") && !app.hostedKey("Enter"))
    }
  }
}
