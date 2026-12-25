import Foundation
import SunshineCore
import SunshineEngine
import SunshinePlatform
import SunshineState
import Testing

@testable import SunshineAgent
@testable import SunshineHarness

@MainActor
@Suite("The steps of the map, the strip, the position and the timing", .timeLimit(.minutes(3)))
struct MapTimingStepsTests {
  private static let mine = Set(141...162).union(194...198).union(235...242).union([225, 247, 261])

  private func launched(_ rig: Rig, _ commands: [String] = []) async throws -> World {
    let world = try World(device: rig.device, scenario: try Rig.scenario("Given the app is launched"))
    _ = try await rig.device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    try await world.launch()
    for command in commands { try await rig.device.side.stub(command) }
    try await world.settle()
    return world
  }

  // MARK: The definitions

  @Test("every text of these steps that the scenarios write is understood")
  func texts() async throws {
    let rig = try Rig()
    let features = try await Task.detached { try Repository.features() }.value
    var seen: Set<String> = []
    let steps = features.flatMap(\.scenarios).flatMap(\.steps).filter { seen.insert($0.text).inserted }
    let calls = steps.compactMap { try? rig.runner.book.call($0) }.filter { Self.mine.contains($0.number) }
    // No scenario on iOS uses 149, 153, 162 and 235.
    #expect(Set(calls.map(\.number)).isSuperset(of: Self.mine.subtracting([149, 153, 162, 235])))
    // A strip of a whole day, so that every time of a scenario has its step.
    let noon = 1_766_314_800_000
    let day = (0..<288).map { "\(noon - 43_200_000 + $0 * 300_000) shade" }.joined(separator: ",")
    let commands = [
      "white", "cell 0 0 400 850 shade", "dot 46.6863 7.8632 fresh 100", "state sun-line style solid",
      "state sun-line azimuth 180", "state sun-line length 120", "state sun-symbol fill sun",
      "state sun-state state sun", "state time-tape-strip steps \(day)", "text debug-box Overlay tiles: network 0",
      "show time-tape", "show location-button", "show time-tape-strip",
    ]
    let world = try await launched(rig, commands)
    world.timedView = TimedViewReading(
      window: .standard, centre: LatLon(lat: 46, lon: 8), zoom: 12, at: world.now, resolution: "Normal")
    // What a check says when it has read its text and the stub does not fit. Any other message would say
    // that a text was not read.
    let unread = ["no zooms", "not a number", "no tolerance", "no instant", "no class", "not written", "no work:"]
    for call in calls {
      let body = try #require(call.body)
      do {
        try await body(world, rig.device, call.arguments)
      } catch {
        #expect(!unread.contains { "\(error)".hasPrefix($0) }, "step \(call.number): \(error)")
      }
    }
  }

  @Test("no step is left without a definition")
  func complete() throws {
    let rig = try Rig()
    #expect(rig.runner.book.missing.map(\.number) == [])
  }

  @Test("the works have the engine's names, in the order of STEPS")
  func works() throws {
    #expect(World.workNames == Work.allCases.map(\.rawValue))
    #expect(StepValues.works.count == Work.allCases.count)
  }

  // MARK: The overlay's classes

  @Test("the classes of the overlay's colours at an opacity", arguments: [0.2, 0.6, 0.9])
  func classes(opacity: Double) throws {
    let colours = OverlayColours(opacity: opacity)
    #expect(colours.fits(Colour8(247, 247, 247), .sun) && !colours.fits(Colour8(246, 255, 255), .sun))
    let shade = colours.shade
    #expect(colours.fits(Colour8(shade.r + 8, shade.g - 8, shade.b), .shade))
    #expect(!colours.fits(Colour8(shade.r + 9, shade.g, shade.b), .shade))
    #expect(!colours.fits(shade, .sun))
    let (fog, hatch) = (colours.fog, colours.hatch)
    let mix = Colour8((fog.r + hatch.r) / 2, (fog.g + hatch.g) / 2, (fog.b + hatch.b) / 2)
    #expect([fog, hatch, mix].allSatisfy { colours.fits($0, .unknown) })
    #expect(opacity < 0.5 || !colours.fits(shade, .unknown))
    #expect(!colours.fits(Colour8(0, 0, 0), .unknown))
  }

  @Test("at 60 % they are the colours that LOOK-3 gives")
  func colours() {
    let colours = OverlayColours(opacity: 0.6)
    #expect("\(colours.shade) \(colours.fog) \(colours.hatch)" == "#89A2C0 #EDF0F3 #A3AAB1")
  }

  /// The app is never asked: one that draws with another opacity than the scenario chose is wrong.
  @Test("the opacity is the one that the scenario's steps have chosen")
  func opacity() async throws {
    let rig = try Rig()
    let scenario = try Rig.scenario(
      """
      Given the stored settings are:
        | setting         | value |
        | Overlay opacity | 20 %  |
      And the stored settings cannot be read as a whole
      And the stored settings are:
        | setting          | value |
        | Overlay opacity  | 90 %  |
        | Shade resolution | Fast  |
      And the stored settings are:
        | setting         | value      |
        | Overlay opacity | unreadable |
      """)
    let world = try World(device: rig.device, scenario: scenario)
    _ = try await rig.device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    var chosen = [world.overlayOpacity.value]
    for step in scenario.steps {
      let call = try rig.runner.book.call(step)
      let body = try #require(call.body)
      try await body(world, rig.device, call.arguments)
      chosen.append(world.overlayOpacity.value)
    }
    #expect(chosen == [0.6, 0.2, 0.6, 0.9, 0.6])
    for (written, value) in [("80 %", 0.8), ("25 %", 0.6), ("90 %", 0.9), ("100 %", 0.6), ("20 %", 0.2), (nil, 0.6)] {
      world.choosesOpacity(written)
      #expect(
        world.overlayOpacity.value == value && world.overlayColours().shade == OverlayColours(opacity: value).shade)
    }
  }

  @Test("frames drawn before a step chose the opacity may have the old one, also at the same instant")
  func opacityOfFrames() async throws {
    func frame(_ opacity: Double) -> FrameReport {
      var frame = FrameReport(
        at: Instant(ms: 0), centre: LatLon(lat: 46, lon: 8), zoom: 12, tiles: [], widthPt: 402, heightPt: 874)
      frame.overlays = [DrawnOverlay(x: 0, y: 0, width: 402, height: 874, opacity: opacity, hardEdges: true)]
      return frame
    }
    let chosen = ChosenOpacity(value: 0.8, frames: 2)
    #expect(chosen.allows(frame(0.6), at: 0) && chosen.allows(frame(0.7), at: 1))
    #expect(!chosen.allows(frame(0.6), at: 2) && chosen.allows(frame(0.8), at: 2))
    #expect(chosen.percent(after: .arrowRight) == 90 && chosen.percent(after: .arrowDown) == 70)
    #expect(chosen.percent(after: .tab) == nil)
    #expect(ChosenOpacity(value: 0.9, frames: 0).percent(after: .arrowUp) == 90)
    #expect(ChosenOpacity(value: 0.2, frames: 0).percent(after: .arrowLeft) == 20)
    let world = try await launched(try Rig(), [])
    try await world.movesOpacity(by: .arrowLeft)
    #expect(world.overlayOpacity == ChosenOpacity(value: 0.5, frames: try await world.records().frames.count))
    try await world.movesOpacity(by: .escape)
    #expect(world.overlayOpacity.value == 0.5)
    #expect(World.isOpacity(.id("setting-overlay-opacity")) && World.isOpacity(.text("Overlay opacity")))
    #expect(!World.isOpacity(.id("time-tape")) && !World.isOpacity(nil))
  }

  @Test("a frame is astray where something glides, or a drawn tile is not where the camera puts it")
  func astray() {
    let centre = LatLon(lat: 46.6863, lon: 7.8632)
    let camera = Camera(centre: centre, zoom: 12.4)
    var frame = FrameReport(
      at: Instant(ms: 0), centre: centre, zoom: 12.4,
      tiles: tileLayout(camera, widthPt: 402, heightPt: 874).map {
        DrawnTile(key: $0.key, x: $0.x, y: $0.y, width: $0.width, height: $0.height)
      }, widthPt: 402, heightPt: 874)
    #expect(!frame.tiles.isEmpty && frame.astray == nil)
    frame.tiles[1].width += 0.6
    #expect(frame.astray?.contains("0.6 pt beside its place") == true)
    // Of a tile that stands in, what is drawn of it is judged.
    frame.tiles[1].share = 0.5
    #expect(frame.astray == nil)
    frame.motions = ["bounds"]
    #expect(frame.astray == "the map glides (bounds)")
    // A stand-in of a lower zoom on the other side of the 180° meridian.
    let east = FrameReport(
      at: Instant(ms: 0), centre: LatLon(lat: 0, lon: 180), zoom: 2,
      tiles: [DrawnTile(key: TileKey(z: 1, x: 0, y: 0), x: 200, y: 400 - 1024, width: 1024, height: 1024)],
      widthPt: 400, heightPt: 800)
    #expect(east.astray == nil)
  }

  @Test("the unknown class needs both colours of its hatching")
  func hatching() throws {
    let colours = OverlayColours(opacity: 0.6)
    let p = ScreenPoint(x: 1, y: 1)
    var judge = OverlayJudge(.unknown, colours)
    #expect(throws: StepError("no pixel of the map counts there")) { try judge.finish() }
    try judge.add(colours.fog, at: p)
    #expect(throws: StepError("there is no hatching")) { try judge.finish() }
    try judge.add(colours.hatch, at: p)
    try judge.finish()
    #expect(throws: StepError("the pixel at (1, 1) pt is #89A2C0, not unknown")) { try judge.add(colours.shade, at: p) }
  }

  @Test("cells lie over the map only, and each place has the class at its middle")
  func raster() {
    var raster = CellRaster(ScreenRect(x: 10, y: 20, width: 4, height: 2))
    raster.paint(ScreenRect(x: 0, y: 0, width: 13, height: 100), "sun")
    raster.paint(ScreenRect(x: 11.6, y: 21, width: 50, height: 1), "shade", onlyOverMap: true)
    #expect(raster.places.map(\.1) == ["sun", "sun", "sun", "", "sun", "sun", "shade", ""])
    #expect(raster.places[5].0 == ScreenPoint(x: 11.5, y: 21.5))
  }

  // MARK: The strip and the debug box

  @Test("the strip is read as it is written")
  func strip() throws {
    let steps = try StripStep.read("0 night,300000 not computed,600000 sun")
    #expect(steps.map(\.state) == ["night", "not computed", "sun"])
    let strip = Strip(steps: steps, end: Instant(ms: 900_000))
    #expect(try strip.holding(Instant(ms: 599_999)) == 1 && strip.holding(Instant(ms: 600_000)) == 2)
    #expect(throws: StepError.self) { try strip.holding(Instant(ms: 900_000)) }
    #expect(throws: StepError.self) { try strip.holding(Instant(ms: -1)) }
    for wrong in ["0", "0 dark", "x sun", "5 sun,5 sun"] {
      #expect(throws: StepError.self) { try StripStep.read(wrong) }
    }
  }

  @Test("the debug box's counts by source and need")
  func debugTiles() {
    let text =
      "Overlay tiles: network 1, storage 2, memory 3, unavailable 4 Horizon tiles: network 5, storage 6 Memory: 7"
    #expect(DebugTiles.count("storage", for: "overlay", in: text) == 2)
    #expect(DebugTiles.count("network", for: "horizon", in: text) == 5)
    #expect(DebugTiles.count("memory", for: "horizon", in: text) == nil)
    #expect(DebugTiles.count("memory", for: "overlay", in: "Horizon tiles: memory 1") == nil)
  }

  // MARK: The records

  @Test("a step is computed twice only after an end of its computation")
  func twice() {
    func event(_ step: Int64, _ phase: ComputationEvent.Phase, cell: Double = 2) -> ComputationEvent {
      ComputationEvent(
        kind: .overlay(
          OverlayStep(
            centre: LatLon(lat: 46, lon: 8), zoom: 12, widthPt: 400, heightPt: 850,
            date: CivilDate(year: 2025, month: 12, day: 21), cellPt: cell, stepMinutes: 5, step: Instant(ms: step))),
        phase: phase, at: Instant(ms: 0))
    }
    #expect(
      World.computedTwice([event(1, .started), event(1, .abandoned), event(1, .started), event(1, .ended)]) == nil)
    #expect(World.computedTwice([event(1, .ended), event(2, .started), event(1, .started, cell: 4)]) == nil)
    #expect(World.computedTwice([event(1, .started), event(1, .ended), event(1, .started)])?.step == Instant(ms: 1))
    let horizon = ComputationEvent(kind: .horizon, phase: .ended, at: Instant(ms: 0))
    #expect(World.computedTwice([horizon, horizon]) == nil)
  }

  @Test("positions are near around the 180° meridian too")
  func near() {
    #expect(LatLon(lat: 10, lon: 179.99999).isNear(LatLon(lat: 10, lon: -179.99999), 0.0001))
    #expect(!LatLon(lat: 10, lon: 20).isNear(LatLon(lat: 10.0002, lon: 20), 0.0001))
  }

  // MARK: The measurements

  @Test("a measurement is the median of its runs, and counts each tile once")
  func median() {
    let key = { (z: Int) in TileKey(z: z, x: 1, y: 1) }
    let measurement = Measurement(runs: [9, 1, 5, 2, 100], tiles: [key(12), key(12), key(13), key(14)])
    #expect(measurement.median == 5)
    #expect(Measurement(runs: [4, 1, 3, 2], tiles: []).median == 2.5)
    #expect(measurement.count(of: nil) == 3 && measurement.count(of: 12...13) == 2)
  }

  @Test("the app is built for a measurement and nothing of it starts")
  func built() async throws {
    let rig = try Rig()
    let world = try World(device: rig.device, scenario: try Rig.scenario("Given the app is launched"))
    _ = try await rig.device.side.newScenario(ScenarioSeed(name: "a", state: world.state))
    world.stubCommands = ["work altitude 7,7,1,2,3,4,50 12/1/2"]
    world.timedView = TimedViewReading(
      window: .standard, centre: LatLon(lat: 46, lon: 8), zoom: 12, at: world.now, resolution: "Fast")
    try await world.measure(StepValues.works[1], as: "a")
    // The cold run and the two that warm up take the first durations.
    #expect(try world.measurement("a").runs == [2, 3, 4, 50, 50])
    #expect(try await world.records().frames.isEmpty)
    #expect(world.launches.isEmpty)
    #expect(throws: StepError("nothing is measured as `b`")) { try world.measurement("b") }
  }

  @Test("the timing scenarios are chosen by the timing run alone")
  func selection() async throws {
    let features = try await Task.detached { try Repository.features() }.value
    let options = try RunOptions(["--only", "rule=BUDGET-5"])
    let weights = Weights(standard: 1, scenarios: [:])
    #expect(try Selection.scenarios(of: features, options, weights: weights).allSatisfy { !$0.isTiming })
    #expect(try Selection.scenarios(of: features, options, weights: weights, timing: true).count == 10)
  }
}
