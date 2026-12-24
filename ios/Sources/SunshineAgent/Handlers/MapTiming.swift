import Foundation
import SunshineApp
import SunshineCore
import SunshineData
import SunshineEngine
import SunshinePlatform
import SunshineState

/// The agent's side of the steps 141 to 162, 194 to 198, 225, 235 to 242, 247, 261: the camera, the
/// position dot, the overlay's cells and the drawn tiles of the app, and the timed works. Package 13.
/// Trust-critical (QA-8).
///
/// `run` begins a work and returns at once: its tiles come from the driver's servers. With
/// `repetitions` 0 nothing is held in memory before it, the cold run. The driver then lets the app come
/// to rest and reads `.other("work")`: `done`, the milliseconds and the tiles that were read; or
/// `failed`.
///
/// Commands to the stub, beside those of `StubApp`:
///
///     white                            hides the page's list; the map is white and one tile fills it
///     cell <x> <y> <w> <h> <sun|shade|unknown>  a cell of the overlay at the opacity 60 %, drawn too
///     map-tile <z/x/y> <x> <y> <w> <h> draws a frame with this tile beside those of the last frame
///     map-overlays <hard|soft> <n>     draws a frame with so many overlays
///     map-faint <opacity>              draws a frame with one overlay of this opacity, 0 to 1
///     map-glides                       draws a frame in which the map's layers are still on their way
///     map-beside <pt>                  draws a frame with the window's size and its middle tile so far
///                                      right of where the camera puts it
///     dot <lat> <lon> <fresh|old> <m>  the position dot and its accuracy circle
///     overlay-step <started|ended|abandoned> <n>  reports the computation of the day's n-th step
///     work <name> <ms,ms,…> <z/x/y> …  how long the next runs of a work take, the last one again and
///                                      again, and the tiles that they read
enum MapTimingHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? {
    if let graph = (agent.app as? GraphApp)?.graph {
      switch r {
      case .read(let query): return read(query, graph, agent).map { .answer($0) }
      case .run(let request):
        try run(request, graph)
        return .work(WorkResult(durationsMs: [], tiles: []))
      default: return nil
      }
    }
    guard let stub = agent.app as? StubApp else { return nil }
    switch r {
    case .read(let query): return try read(query, stub, agent).map { .answer($0) }
    case .run(let request):
      try run(request, stub)
      return .work(WorkResult(durationsMs: [], tiles: []))
    case .stub(let command): return try perform(command, stub, agent) ? .done : nil
    default: return nil
    }
  }

  // MARK: The app

  @MainActor
  private static func read(_ query: SideQuery, _ graph: AppGraph, _ agent: Agent) -> SideAnswer? {
    let camera = graph.camera.camera
    let scene = graph.screen.map.scene
    switch query {
    case .camera:
      // Only what is drawn can be turned or tilted: the state has neither. The view says it as it stands
      // now, since no frame need come after a turn; while a page covers the map, the last frame does.
      let drawn = scene.frameNow() ?? agent.records.frames.last
      return .camera(
        CameraReading(centre: camera.centre, zoom: camera.zoom, bearing: drawn?.bearing ?? 0, tilt: drawn?.tilt ?? 0))
    case .positionDot:
      let dot = scene.position
      guard dot.dot.isShown, let centre = dot.centre else { return .positionDot(nil) }
      let place = camera.position(
        right: centre.x - graph.camera.widthPt / 2, below: centre.y - graph.camera.heightPt / 2)
      let metres = dot.accuracyRadiusPt * groundMetresPerPt(latitude: place.lat, mapZoom: camera.zoom)
      return .positionDot(PositionDotReading(place: place, age: dot.dot.states["age"] ?? "", accuracy: metres))
    case .overlayCells(let area):
      guard let cells = scene.overlay.image?.cells else { return .cells([]) }
      let frame = scene.overlay.frame
      let (columns, rows) = (cells.grid.columns, cells.grid.rows)
      let (width, height) = (frame.width / Double(columns), frame.height / Double(rows))
      var found: [CellReading] = []
      for (i, state) in cells.states.enumerated() {
        let place = ScreenRect(
          x: frame.x + Double(i % columns) * width, y: frame.y + Double(i / columns) * height, width: width,
          height: height)
        guard place.intersection(area) != nil else { continue }
        found.append(CellReading(frame: place, state: SunState(rawValue: state).map { "\($0)" } ?? "?"))
      }
      return .cells(found)
    case .drawnTiles: return .tiles(agent.records.frames.last?.tiles ?? [])
    case .other("work", _): return .texts(written(graph.works.last))
    default: return nil
    }
  }

  @MainActor
  private static func run(_ request: WorkRequest, _ graph: AppGraph) throws {
    guard let work = Work(rawValue: request.work) else {
      throw SideError(.broken, "the engine has no work \(request.work)")
    }
    let resolution = try resolution(request)
    let zone = graph.platform.clock.zone
    let area = OverlayArea(
      centre: request.centre, mapZoom: request.zoom, widthPt: request.window.width, heightPt: request.window.height)
    let view = TimedView(
      area: area, day: day(of: civilDate(of: request.at, in: zone), in: zone), selected: request.at,
      resolution: resolution)
    if request.repetitions == 0 { graph.works.forget() }
    graph.works.run(work, view: view) { _ in }
  }

  /// The names of the Settings page (CFG-1).
  private static func resolution(_ request: WorkRequest) throws -> Resolution {
    let resolutions = ["Fast": Resolution.fast, "Normal": .normal, "Detailed": .detailed]
    guard let resolution = resolutions[request.resolution] else {
      throw SideError(.refused, "no shade resolution \(request.resolution)")
    }
    return resolution
  }

  private static func written(_ run: Works.Run?) -> [String] {
    guard let run else { return ["running"] }
    switch run.result {
    case .done(let ms, _): return ["done", "\(ms)"] + run.tiles.map(\.description)
    case .failed(let reason): return ["failed", reason]
    }
  }

  // MARK: The stub

  /// Where the stub keeps what these commands say: an element that is never shown.
  private static let store = "stub-map"

  /// The colours at the opacity 60 % over white (LOOK-3).
  private static let shade = "#89A2C0"
  private static let fog = "#EDF0F3"
  private static let hatch = "#A3AAB1"

  @MainActor
  private static func notes(_ stub: StubApp) -> StubElement {
    let element = stub.find(store)
    element.isShown = false
    return element
  }

  @MainActor
  private static func read(_ query: SideQuery, _ stub: StubApp, _ agent: Agent) throws -> SideAnswer? {
    switch query {
    case .positionDot:
      guard let dot = stub.root.all.first(where: { $0.hostedID == "position-dot" && $0.isShown }) else {
        return .positionDot(nil)
      }
      let numbers = (notes(stub).states["dot"] ?? "").split(separator: " ").compactMap { Double($0) }
      guard numbers.count == 3 else { return .positionDot(nil) }
      return .positionDot(
        PositionDotReading(
          place: LatLon(lat: numbers[0], lon: numbers[1]), age: dot.states["age"] ?? "", accuracy: numbers[2]))
    case .overlayCells(let area):
      let cells = notes(stub).states["cells"].map { $0.split(separator: ",") } ?? []
      return .cells(
        cells.compactMap { cell in
          let words = cell.split(separator: " ")
          let n = words.compactMap { Double($0) }
          let frame = ScreenRect(x: n[0], y: n[1], width: n[2], height: n[3])
          return frame.intersection(area) == nil ? nil : CellReading(frame: frame, state: String(words[4]))
        })
    case .drawnTiles: return .tiles(agent.records.frames.last?.tiles ?? [])
    case .other("work", _):
      return .texts((notes(stub).states["last"] ?? "running").split(separator: " ").map(String.init))
    default: return nil
    }
  }

  @MainActor
  private static func run(_ request: WorkRequest, _ stub: StubApp) throws {
    _ = try resolution(request)
    let notes = notes(stub)
    guard let written = notes.states["work-\(request.work)"] else {
      notes.states["last"] = "failed the stub has no work \(request.work)"
      return
    }
    var words = written.split(separator: " ").map(String.init)
    var durations = words[0].split(separator: ",").map(String.init)
    notes.states["last"] = (["done", durations[0]] + words.dropFirst()).joined(separator: " ")
    if durations.count > 1 { durations.removeFirst() }
    words[0] = durations.joined(separator: ",")
    notes.states["work-\(request.work)"] = words.joined(separator: " ")
  }

  @MainActor
  private static func perform(_ command: String, _ stub: StubApp, _ agent: Agent) throws -> Bool {
    let words = command.split(separator: " ").map(String.init)
    let numbers = words.dropFirst().compactMap { Double($0) }
    let hook = agent.platform.hook
    let now = agent.platform.clock.now
    let last = agent.records.frames.last?.tiles ?? []
    func frame(
      _ tiles: [DrawnTile], _ overlays: [DrawnOverlay] = [], width: Double = 0, height: Double = 0,
      motions: [String] = []
    ) {
      let camera = stub.camera
      hook?.frame(
        FrameReport(
          at: now, centre: camera.centre, zoom: camera.zoom, bearing: camera.bearing, tilt: camera.tilt, tiles: tiles,
          overlays: overlays, widthPt: width, heightPt: height, motions: motions))
    }
    func overlay(_ opacity: Double, isHard: Bool) -> DrawnOverlay {
      DrawnOverlay(
        x: 0, y: 0, width: agent.window.width, height: agent.window.height, opacity: opacity, hardEdges: isHard)
    }
    switch (words.first ?? "", numbers.count) {
    case ("white", 0):
      for element in stub.root.children where element.hostedID != "map" { element.isShown = false }
      let window = agent.window
      try stub.hostedCommand("fill 0 0 \(window.width) \(window.height) #FFFFFF")
      frame([DrawnTile(key: TileKey(z: 0, x: 0, y: 0), x: 0, y: 0, width: window.width, height: window.height)])
    case ("cell", 4) where words.count == 6:
      let notes = notes(stub)
      let place = words[1...4].joined(separator: " ")
      notes.states["cells"] = ((notes.states["cells"].map { [$0] } ?? []) + ["\(place) \(words[5])"])
        .joined(separator: ",")
      switch words[5] {
      case "sun": try stub.hostedCommand("fill \(place) #FFFFFF")
      case "shade": try stub.hostedCommand("fill \(place) \(shade)")
      case "unknown":
        try stub.hostedCommand("fill \(place) \(fog)")
        for x in stride(from: numbers[0], to: numbers[0] + numbers[2], by: 6) {
          try stub.hostedCommand("fill \(x) \(numbers[1]) 2 \(numbers[3]) \(hatch)")
        }
      default: throw SideError(.refused, "the stub has no such cell: \(command)")
      }
    case ("map-tile", 4) where words.count == 6:
      guard let key = TileKey(words[1]) else { throw SideError(.refused, "no tile \(words[1])") }
      let tile = DrawnTile(key: key, x: numbers[0], y: numbers[1], width: numbers[2], height: numbers[3])
      frame(last + [tile])
    case ("map-overlays", 1) where words.count == 3:
      frame(last, [DrawnOverlay](repeating: overlay(0.6, isHard: words[1] == "hard"), count: Int(numbers[0])))
    case ("map-faint", 1): frame(last, [overlay(numbers[0], isHard: true)])
    case ("map-glides", 0): frame(last, motions: ["position"])
    case ("map-beside", 1):
      let (width, height) = (agent.window.width, agent.window.height)
      let camera = Camera(centre: stub.camera.centre, zoom: stub.camera.zoom)
      guard let tile = tileLayout(camera, widthPt: width, heightPt: height).first else { return false }
      let drawn = DrawnTile(key: tile.key, x: tile.x + numbers[0], y: tile.y, width: tile.width, height: tile.height)
      frame([drawn], width: width, height: height)
    case ("dot", 3) where words.count == 5:
      notes(stub).states["dot"] = "\(words[1]) \(words[2]) \(words[4])"
      stub.find("position-dot").states["age"] = words[3]
      _ = stub.find("position-accuracy")
    case ("overlay-step", 1) where words.count == 3:
      guard let phase = ComputationEvent.Phase(rawValue: words[1]) else {
        throw SideError(.refused, "no phase \(words[1])")
      }
      let day = day(of: civilDate(of: now, in: agent.platform.clock.zone), in: agent.platform.clock.zone)
      let step = OverlayStep(
        centre: stub.camera.centre, zoom: stub.camera.zoom, widthPt: agent.window.width,
        heightPt: agent.window.height, date: day.date, cellPt: 4, stepMinutes: 5,
        step: day.start + Int64(numbers[0]) * 300_000)
      hook?.computation(ComputationEvent(kind: .overlay(step), phase: phase, at: now))
    case ("work", _) where words.count >= 3:
      notes(stub).states["work-\(words[1])"] = words.dropFirst(2).joined(separator: " ")
    default: return false
    }
    stub.onChange()
    return true
  }
}
