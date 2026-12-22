import Foundation
import SunshineCore
import SunshinePlatform
import Synchronization

/// The stub of the self-test (design D6.7): a tiny app behind the seam and `HostedApp`, with one
/// element of every role, a map with a camera, a scene of stated colours, and a command for
/// everything that a scenario of the self-test must be able to cause. A harness that finds the
/// stub's faults can find the app's (QA-2). Trust-critical (QA-8).
///
/// The step `the stub does {text}` sends a command. Commands before the launch wait for it. An
/// element is named by its test id without `#`; the last word group of a command takes the rest of
/// the line. A command for an id that is not there makes a text element with it.
///
///     text <id> <text>          its visible text; `name`, `value`, `symbol` likewise
///     state <id> <state> <text> a readable state of STEPS 10.3
///     show <id> · hide <id> · enable <id> · disable <id> · select <id> · unselect <id>
///     on <id> · off <id> · focus <id> · remove <id>
///     action <id> <name>        an accessibility action, which writes to the log
///     link <id> <text>          a link in the element's line, which opens https://example.org/
///     frame <id> <x> <y> <w> <h>  its bounds, as the app's own layout gives them
///     camera <lat> <lon> <zoom> moves the map; `turn <bearing> <tilt>` turns it
///     fill <x> <y> <w> <h> <#RRGGBB>  a rectangle of the scene (drawn on the simulator)
///     timer <ms> <text>         writes the text to the log after so many ms of S
///     motion <ms>               a motion, whose progress is the state `progress` of `stub-log`
///     request <url> <Name: value>  sends a GET, with that header if one is given; `stub-answer` shows
///                               the status and size, or the failure
///     cancel                    gives up the requests in progress
///     job <ms>                  computes so long in real time, then writes `job done` to the log
///     setting <name> <text>     stores a setting; `stub-setting` shows the one named `shown`
///     local <name> <text>       the same in the store that stays on the device
///     tile <kind> <z/x/y>       stores a tile through `checkpoint`; the log says how it went
///     question · positions      asks for location access; asks for positions
///     open <address> · settings opens an address, the Settings app
///     awake <on|off>            keeps the screen on
///     dialog <title> · close    opens or closes a dialog with one button
///     task <title>              begins a background task
///     compute <started|ended>   reports a horizon computation to the hook
///     frame-drawn               reports a frame of the map to the hook
///     leak <graph|timer|job|request>  the end of the app leaves it behind
///     run-away                  a timer that sets itself again without a wait
/// The commands of the gestures, the pages and the pickers are in `StubGestures.swift`.
@MainActor
public final class StubApp: HostedApp {
  public static let factory = AppFactory(
    name: "the stub", make: { StubApp(platform: $0, window: $1) },
    seed: { platform, seed in
      switch seed {
      case .lastView(let centre, let zoom):
        platform.storage.local.set("view", .string("\(centre.lat) \(centre.lon) \(zoom)"))
      case .setting(let name, let value): platform.storage.settings.set(name, .string(value))
      default: return false
      }
      return true
    })

  /// A rectangle of the scene, in pt of the window, later ones on top.
  public struct Fill: Sendable, Hashable {
    public var frame: ScreenRect
    public var colour: String
  }

  public let root: StubElement
  /// The open dialog, over the page.
  public internal(set) var dialog: StubElement?
  public private(set) var fills: [Fill] = []
  public internal(set) var camera = CameraReading(centre: LatLon(lat: 46.8182, lon: 8.2275), zoom: 10)
  /// The stub's window is drawn again after this is called.
  public var onChange: @MainActor () -> Void = {}

  let platform: Platform
  private(set) var window: WindowMetrics
  /// What the gestures, pages and pickers need of their own (`StubGestures.swift`).
  var gestures = Gestures()
  private var cancels: [Cancel] = []
  private var requests: [Cancel] = []
  private var leaks: Set<String> = []
  private var database: SQLiteDatabase?
  private var taps = 0

  public init(platform: Platform, window: WindowMetrics) {
    self.platform = platform
    self.window = window
    root = StubElement("map-screen", "page")
    root.children = [
      StubElement("map", "image"), StubElement("coordinates-text", "text"), StubElement("stub-start", "text"),
      StubElement("stub-heading", "heading", "The stub"), StubElement("now-button", "button", "Now"),
      StubElement("location-button", "button"), StubElement("stub-switch", "toggle", "A switch"),
      StubElement("stub-slider", "slider"), StubElement("time-tape", "adjustable"),
      StubElement("stub-line", "text", "Data: © Example (CC-BY)"), StubElement("search-field", "field", "Search"),
      StubElement("stub-choices", "choiceGroup"), StubElement("stub-setting", "text"),
      StubElement("stub-answer", "text"),
    ]
    prepare()
  }

  private func prepare() {
    let element = { [root] (id: String) in root.children.first { $0.hostedID == id }! }
    element("map").onTouch = { [weak self] in self?.touchedMap($0) }
    element("now-button").onActivate = { [weak self] in
      guard let self else { return }
      taps += 1
      log("tapped \(taps)")
    }
    let location = element("location-button")
    location.symbol = "location_searching"
    location.states = ["symbol": "location_searching", "icon": "steady"]
    location.onActivate = { [weak self] in self?.log("tapped the location button") }
    let toggle = element("stub-switch")
    toggle.isOn = false
    toggle.onActivate = { [weak toggle] in toggle?.isOn?.toggle() }
    let slider = element("stub-slider")
    slider.stops = ["10 %", "20 %", "30 %", "40 %", "50 %"]
    slider.value = "30 %"
    let tape = element("time-tape")
    tape.states = ["needle-time": "\(platform.clock.now.ms)", "hour-labels": "0 6 12 18"]
    tape.actions = ["Earlier", "Later"]
    tape.onTouch = { [weak self] in self?.touchedTape($0) }
    tape.onAction = { [weak self] in self?.log("action \($0)") }
    element("stub-line").links = ["Example", "CC-BY"]
    element("stub-line").onLink = { [weak self] in self?.platform.system.open("https://example.org/\($0)") }
    let field = element("search-field")
    field.onActivate = { [weak self, weak field] in
      for one in self?.root.all ?? [] { one.hasFocus = false }
      field?.hasFocus = true
    }
    let options = ["Low", "Normal", "High"].map { StubElement("choice-option-\($0.lowercased())", "option", $0) }
    for option in options {
      option.isSelected = option.text == "Normal"
      option.onActivate = { [weak option] in
        for one in options { one.isSelected = false }
        option?.isSelected = true
      }
    }
    element("stub-choices").children = options
  }

  // MARK: HostedApp

  public var hostedRoots: [any HostedElement] { [gestures.page ?? root] + (dialog.map { [$0] } ?? []) }

  public func hostedStart(restoring saved: Data?) {
    let parts = (platform.storage.local.value("view")?.text ?? "").split(separator: " ").compactMap { Double($0) }
    if parts.count == 3 { camera = CameraReading(centre: LatLon(lat: parts[0], lon: parts[1]), zoom: parts[2]) }
    find("stub-start").text = saved.map { "restored \(String(decoding: $0, as: UTF8.self))" } ?? "launched"
    find("stub-setting").text = platform.storage.settings.value("shown")?.text ?? "no setting"
    moved()
  }

  public func hostedEnteredBackground() -> Data { hostedSavedState() }
  public func hostedSavedState() -> Data {
    let log = root.all.first { $0.hostedID == "stub-log" }
    return Data((log?.text ?? "").utf8)
  }
  public func hostedEnteredForeground() { log("returned") }

  public func hostedShutDown(_ done: @escaping @MainActor () -> Void) {
    if !leaks.contains("timer") { for one in cancels { one.cancel() } }
    if !leaks.contains("request") { for one in requests { one.cancel() } }
    if leaks.contains("graph") {
      // A cycle, as a forgotten closure makes one.
      onChange = { self.moved() }
    }
    if leaks.contains("job") {
      _ = platform.tasks.compute(
        "a job that never ends", .selected, { _ in while true { Thread.sleep(forTimeInterval: 0.01) } },
        then: { (_: Never) in })
    }
    database?.close()
    platform.tasks.main("the stub ends", done)
  }

  public func hostedResize(_ window: WindowMetrics) {
    self.window = window
    log("resized to \(Self.short(window.width)) × \(Self.short(window.height))")
  }

  public func hostedFrame(of element: any HostedElement) -> ScreenRect? {
    guard let element = element as? StubElement else { return nil }
    // The map fills the window; the rows of the list stand above it.
    if element.frame == nil, element.hostedID == "map" {
      return ScreenRect(x: 0, y: 0, width: window.width, height: window.height)
    }
    return element.frame
  }

  public func hostedTouch(_ id: String, _ fingers: [[TimedPoint]], in view: ScreenRect?) { find(id).onTouch(fingers) }
  public func hostedBack() { wentBack() }
  public func hostedDismiss(_ element: any HostedElement) { dismissed(element) }
  public func hostedTapOutsideDialog() { dialog = nil }
  public func hostedKey(_ name: String) -> Bool {
    log("key \(name)")
    return true
  }

  public func hostedRead(_ q: SideQuery) -> SideAnswer? {
    switch q {
    case .camera: return .camera(camera)
    case .point(let place):
      let (x, y) = Self.world(place, camera.zoom)
      let (cx, cy) = Self.world(camera.centre, camera.zoom)
      return .point(ScreenPoint(x: window.width / 2 + x - cx, y: window.height / 2 + y - cy))
    case .other("tape", _): return tapeReading
    default: return nil
    }
  }

  // MARK: Commands

  public func hostedCommand(_ command: String) throws {
    let words = command.split(separator: " ").map(String.init)
    /// The words from the i-th one on, as one text.
    func rest(_ i: Int) -> String { words.dropFirst(i).joined(separator: " ") }
    func number(_ i: Int) throws -> Double {
      guard i < words.count, let n = Double(words[i]) else {
        throw SideError(.refused, "the stub misses a number: \(command)")
      }
      return n
    }
    let target = words.count > 1 ? words[1] : ""
    switch words.first ?? "" {
    case "text": find(target).text = rest(2)
    case "name": find(target).name = rest(2)
    case "value": find(target).value = rest(2)
    case "symbol":
      find(target).symbol = rest(2)
      find(target).states["symbol"] = rest(2)
    case "state" where words.count > 2: find(target).states[words[2]] = rest(3)
    case "show": find(target).isShown = true
    case "hide": find(target).isShown = false
    case "enable": find(target).isEnabled = true
    case "disable": find(target).isEnabled = false
    case "select": find(target).isSelected = true
    case "unselect": find(target).isSelected = false
    case "on": find(target).isOn = true
    case "off": find(target).isOn = false
    case "focus": find(target).hasFocus = true
    case "remove": root.remove(target)
    case "action":
      find(target).actions.append(rest(2))
      find(target).onAction = { [weak self] in self?.log("action \($0)") }
    case "link":
      find(target).links.append(rest(2))
      find(target).onLink = { [weak self] _ in self?.platform.system.open("https://example.org/") }
    case "frame":
      find(target).frame = ScreenRect(x: try number(2), y: try number(3), width: try number(4), height: try number(5))
    case "camera":
      camera.centre = LatLon(lat: try number(1), lon: try number(2))
      camera.zoom = try number(3)
      moved()
    case "turn":
      camera.bearing = try number(1)
      camera.tilt = try number(2)
    case "fill" where words.count == 6:
      let frame = ScreenRect(x: try number(1), y: try number(2), width: try number(3), height: try number(4))
      fills.append(Fill(frame: frame, colour: words[5]))
    case "timer":
      let text = rest(2)
      cancels.append(platform.clock.after(Int64(try number(1)), "the stub's timer") { [weak self] in self?.log(text) })
    case "motion":
      let motion = platform.clock.animate(Int64(try number(1)), "the stub's motion") { [weak self] progress in
        self?.find("stub-log").states["progress"] = "\(Int(progress * 100))"
      }
      cancels.append(motion)
    case "run-away": runAway()
    case "request": send(target, header: rest(2))
    case "cancel":
      for one in requests { one.cancel() }
      requests = []
    case "job": compute(ms: try number(1))
    case "setting": platform.storage.settings.set(target, .string(rest(2)))
    case "local": platform.storage.local.set(target, .string(rest(2)))
    case "tile" where words.count == 3: try store(target, words[2])
    case "question": platform.location.requestWhenInUse()
    case "positions":
      platform.location.start(bestAccuracy: true) { [weak self] position in
        guard let self else { return }
        platform.hook?.positionTaken(position, at: platform.clock.now)
        log("at \(Self.written(position.place))")
      }
    case "open": platform.system.open(rest(1))
    case "settings": platform.system.openAppSettings()
    case "awake": platform.system.keepScreenOn(target == "on")
    case "dialog":
      let button = StubElement("dialog-ok", "button", "OK")
      button.onActivate = { [weak self] in self?.dialog = nil }
      dialog = StubElement("choice-dialog", "dialog", rest(1))
      dialog?.children = [button]
    case "close": dialog = nil
    case "task":
      let task = platform.background.begin(title: rest(1)) { [weak self] in self?.log("the task was stopped") }
      if task == nil { log("the task was refused") }
    case "compute" where target == "started" || target == "ended":
      platform.hook?.computation(
        ComputationEvent(kind: .horizon, phase: target == "started" ? .started : .ended, at: platform.clock.now))
    case "frame-drawn": drawn()
    case "leak" where ["graph", "timer", "job", "request"].contains(target): leaks.insert(target)
    default:
      guard try gesturesCommand(words) else { throw SideError(.refused, "the stub does not know: \(command)") }
    }
    onChange()
  }

  /// The element with the id; made at the end of the page when there is none.
  func find(_ id: String) -> StubElement {
    if let element = (root.all + (gestures.page?.all ?? []) + (dialog?.all ?? [])).first(where: { $0.hostedID == id }) {
      return element
    }
    let element = StubElement(id, "text")
    (gestures.page ?? root).children.append(element)
    return element
  }

  /// The log is on the map screen, whatever page is open.
  func log(_ text: String) {
    if !root.all.contains(where: { $0.hostedID == "stub-log" }) {
      root.children.append(StubElement("stub-log", "text"))
    }
    find("stub-log").text = text
    onChange()
  }

  func moved() {
    find("coordinates-text").text = Self.written(camera.centre)
    drawn()
    onChange()
  }

  private func drawn() {
    platform.hook?.frame(
      FrameReport(
        at: platform.clock.now, centre: camera.centre, zoom: camera.zoom, bearing: camera.bearing, tilt: camera.tilt))
  }

  private func runAway() {
    platform.clock.after(0, "the timer that runs away") { [weak self] in self?.runAway() }
  }

  private func send(_ url: String, header: String) {
    var headers = ["User-Agent": "stub/1"]
    if let colon = header.firstRange(of: ": ") {
      headers[String(header[..<colon.lowerBound])] = String(header[colon.upperBound...])
    }
    let request = platform.http.start(HttpRequest(url: url, headers: headers)) { [weak self] event in
      switch event {
      case .connected: self?.find("stub-answer").text = "connected"
      case .headers(let status, _): self?.find("stub-answer").text = "\(status)"
      case .mayBeConnected, .progress: break
      case .done(let body): self?.find("stub-answer").text += ", \(body.count) bytes"
      case .failed(let failure): self?.find("stub-answer").text = "failed: \(failure.rawValue)"
      }
    }
    requests.append(request)
  }

  private func compute(ms: Double) {
    let work: @Sendable (CancelFlag) -> Bool = { flag in
      let elapsed = monotonicStopwatch()
      while elapsed() < ms, !flag.isCancelled { Thread.sleep(forTimeInterval: 0.001) }
      return !flag.isCancelled
    }
    cancels.append(
      platform.tasks.compute("the stub's job", .selected, work, then: { [weak self] _ in self?.log("job done") }))
  }

  private func store(_ kind: String, _ key: String) throws {
    guard let kind = TileKind(rawValue: kind), let key = TileKey(key) else {
      throw SideError(.refused, "no tile \(key)")
    }
    let database = try database ?? platform.storage.database("stub.sqlite")
    self.database = database
    let storage = platform.storage
    platform.tasks.io(
      "the stub's tile", database,
      { db -> String in
        do {
          try db.execute("CREATE TABLE IF NOT EXISTS tiles (key TEXT PRIMARY KEY)")
          try db.transaction {
            _ = try db.run("INSERT OR REPLACE INTO tiles VALUES (?)", [.text("\(kind) \(key)")])
            try storage.checkpoint(.keepTile(kind, key))
          }
          let stored = try db.query("SELECT count(*) FROM tiles") { $0[0].integer ?? 0 }
          return "stored \(stored[0])"
        } catch let error as SQLiteError where error.isDiskFull {
          return "not stored: full"
        } catch {
          return "not stored"
        }
      }, then: { [weak self] in self?.log($0) })
  }

  // MARK: Numbers

  static func short(_ n: Double) -> String { n == n.rounded() ? "\(Int(n))" : "\(n)" }

  static func written(_ p: LatLon) -> String {
    let lat = String(format: "%.4f", abs(p.lat))
    let lon = String(format: "%.4f", abs(p.lon))
    return "\(lat)° \(p.lat < 0 ? "S" : "N"), \(lon)° \(p.lon < 0 ? "W" : "E")"
  }

  /// Web Mercator in pt at a map zoom of 256 pt per tile.
  static func world(_ p: LatLon, _ zoom: Double) -> (Double, Double) {
    let size = 256 * pow(2, zoom)
    let phi = p.lat * .pi / 180
    return ((p.lon + 180) / 360 * size, (1 - asinh(tan(phi)) / .pi) / 2 * size)
  }

  static func place(_ x: Double, _ y: Double, _ zoom: Double) -> LatLon {
    let size = 256 * pow(2, zoom)
    return LatLon(lat: atan(sinh(.pi * (1 - 2 * y / size))) * 180 / .pi, lon: x / size * 360 - 180)
  }
}

extension StoredValue {
  fileprivate var text: String? { if case .string(let text) = self { text } else { nil } }
}

@MainActor
public final class StubElement: HostedElement {
  public let hostedID: String
  public let hostedRole: String
  public var text: String
  public var isShown = true
  public var name: String?
  public var value: String?
  public var isEnabled = true
  public var isSelected: Bool?
  public var isOn: Bool?
  public var hasFocus = false
  public var symbol: String?
  public var states: [String: String] = [:]
  public var actions: [String] = []
  public var links: [String] = []
  public var stops: [String] = []
  /// A slider that no finger moves.
  var isStiff = false
  /// Its bounds where a command states them.
  public var frame: ScreenRect?
  public var children: [StubElement] = []
  var onActivate: @MainActor () -> Void = {}
  var onAction: @MainActor (String) -> Void = { _ in }
  var onLink: @MainActor (String) -> Void = { _ in }
  var onTouch: @MainActor ([[TimedPoint]]) -> Void = { _ in }
  var onChange: @MainActor (String) -> Void = { _ in }

  init(_ id: String, _ role: String, _ text: String = "") {
    hostedID = id
    hostedRole = role
    self.text = text
  }

  var all: [StubElement] { [self] + children.flatMap(\.all) }
  func remove(_ id: String) {
    children.removeAll { $0.hostedID == id }
    for child in children { child.remove(id) }
  }

  public var hostedIsShown: Bool { isShown }
  /// An empty field shows its placeholder.
  public var hostedText: String { hostedRole == "field" && !(value ?? "").isEmpty ? value! : text }
  public var hostedName: String? { name }
  public var hostedValue: String? { value }
  public var hostedIsEnabled: Bool { isEnabled }
  public var hostedIsSelected: Bool? { isSelected }
  public var hostedIsOn: Bool? { isOn }
  public var hostedHasFocus: Bool { hasFocus }
  public var hostedSymbol: String? { symbol }
  public var hostedStates: [String: String] { states }
  public var hostedActions: [String] { actions }
  public var hostedLinks: [String] { links }
  public var hostedStops: [String] { stops }
  public var hostedChildren: [any HostedElement] { children }
  public func hostedActivate() { onActivate() }
  public func hostedPerform(_ action: String) { onAction(action) }
  public func hostedOpenLink(_ text: String) { onLink(text) }
  public func hostedChangeText(_ text: String) {
    value = text
    onChange(text)
  }
  public func hostedMoveSlider(to stop: Int, letGo: Bool) {
    if !isStiff { value = stops[stop] }
  }
}
