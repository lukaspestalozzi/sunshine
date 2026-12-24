import Foundation
import SunshineCore
import SunshinePlatform

// The values that the driver and the agent exchange (design D6.2). Every length is in pt, with the
// origin at the window's top left corner, x to the right and y downwards. The names begin with
// `Screen` where Apple's Foundation has a type of the plain name.

public struct ScreenPoint: Hashable, Sendable, Codable {
  public var x: Double
  public var y: Double
  public init(x: Double, y: Double) {
    self.x = x
    self.y = y
  }
}

public struct ScreenRect: Hashable, Sendable, Codable {
  public var x, y, width, height: Double
  public init(x: Double, y: Double, width: Double, height: Double) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }

  public var maxX: Double { x + width }
  public var maxY: Double { y + height }
  public var centre: ScreenPoint { ScreenPoint(x: x + width / 2, y: y + height / 2) }
  public func contains(_ p: ScreenPoint) -> Bool { p.x >= x && p.x < maxX && p.y >= y && p.y < maxY }
  /// The part that both hold; nil when they share none.
  public func intersection(_ o: ScreenRect) -> ScreenRect? {
    let left = max(x, o.x)
    let top = max(y, o.y)
    let right = min(maxX, o.maxX)
    let bottom = min(maxY, o.maxY)
    guard right > left, bottom > top else { return nil }
    return ScreenRect(x: left, y: top, width: right - left, height: bottom - top)
  }
}

/// The app's window: its size, its safe area and its pixels per pt (steps 44, 45, 130, 210).
public struct WindowMetrics: Hashable, Sendable, Codable {
  public var width, height: Double
  public var top, bottom, left, right: Double
  public var scale: Double
  public init(
    width: Double, height: Double, top: Double = 0, bottom: Double = 0, left: Double = 0, right: Double = 0,
    scale: Double = 3
  ) {
    self.width = width
    self.height = height
    self.top = top
    self.bottom = bottom
    self.left = left
    self.right = right
    self.scale = scale
  }

  /// STEPS 4.1: 400 × 850 pt in portrait, with an iPhone's insets.
  public static let standard = WindowMetrics(width: 400, height: 850, top: 59, bottom: 34)
}

/// Bytes that travel beside a message's JSON, in a binary frame of their own (`Link/Framing.swift`).
public struct Blob: Hashable, Sendable {
  public var data: Data
  public init(_ data: Data) { self.data = data }
}

// MARK: The simulated device

/// Steps 5 to 7. A network without internet access reports itself, and every request fails.
public enum ConnectivityState: String, Sendable, Codable, CaseIterable {
  case online, onlineThroughMobileData, offline, withoutInternet
}

/// How a request ends or goes on; the servers are the driver's (STEPS 4.2).
public struct HttpDelivery: Sendable, Codable {
  public enum What: Sendable, Codable {
    /// A connection stands and nothing else comes yet (step 10).
    case connected
    /// The whole answer, headers and body together.
    case answer(status: Int, headers: [String: String], body: Blob)
    case failure(HttpFailure)
  }
  /// The number that the request's `SideEvent.request` gave.
  public var request: Int
  public var what: What
  public init(request: Int, what: What) {
    self.request = request
    self.what = what
  }
}

/// Everything that the simulated platform holds and that a new process of the app must find again:
/// the driver keeps it and sends it at a scenario's start and after every start of the process.
/// `apply` is how a command changes it, on both sides, so that they cannot differ.
public struct SeamState: Sendable, Codable, Equatable {
  public var now: Instant
  public var zone: TableZone
  public var connectivity = ConnectivityState.online
  public var location = LocationState()
  public var storage = StorageState()
  public var system = SystemState()
  public var backgroundWorkIsRefused = false
  public var overrides = OverrideState()

  public init(now: Instant, zone: TableZone) {
    self.now = now
    self.zone = zone
  }

  public mutating func apply(_ c: LocationCommand) { location.apply(c) }
  public mutating func apply(_ c: StorageCommand) { storage.apply(c) }
  public mutating func apply(_ c: SystemCommand) {
    switch c {
    case .reduceMotion(let on): system.reduceMotion = on
    case .screenReader(let on): system.screenReaderOn = on
    case .zone(let zone): self.zone = zone
    }
  }
  public mutating func apply(_ c: BackgroundCommand) {
    if case .refuse(let refuse) = c { backgroundWorkIsRefused = refuse }
  }
  public mutating func apply(_ c: OverrideCommand) { overrides.apply(c) }
}

public struct LocationState: Sendable, Codable, Equatable {
  public var servicesEnabled = true
  public var access = LocationAccess.notDetermined
  /// `Allow Once`: the access ends with the session (`precise for this session only`).
  public var isForThisSessionOnly = false
  public var lastKnown: Position?
  /// The device's heading (step 203), which no part of the seam gives to the app.
  public var heading: Double?
  public init() {}

  public mutating func apply(_ c: LocationCommand) {
    switch c {
    case .services(let on): servicesEnabled = on
    case .access(let new, let once):
      access = new
      isForThisSessionOnly = once
    case .lastKnown(let position): lastKnown = position
    case .report(let position): lastKnown = position
    case .heading(let angle): heading = angle
    }
  }
}

public enum LocationCommand: Sendable, Codable, Equatable {
  /// Step 25.
  case services(on: Bool)
  /// Step 26, and step 29 where the dialog is the seam's. A change tells the app.
  case access(LocationAccess, forThisSessionOnly: Bool = false)
  /// Step 28: before the launch.
  case lastKnown(Position)
  /// Step 27: reaches the app only while it asks for positions, else becomes the last known one.
  case report(Position)
  /// Step 203: recorded; the seam has no heading (POS-4).
  case heading(Double)
}

public struct StorageState: Sendable, Codable, Equatable {
  /// 64 GiB: enough for everything (STEPS 4.1).
  public static let enough: Int64 = 64 << 30
  public var freeBytes = StorageState.enough
  /// Step 38 `full`: no tile can be written.
  public var isFull = false
  /// Step 41: the next removal of them fails.
  public var failsNextRemovalOfPlaces = false
  public var failsNextRemovalOfTiles = false
  /// Steps 61 and 219: the process ends in the next write of this tile.
  public var endsAtTile: StoringTile?
  public init() {}

  public mutating func apply(_ c: StorageCommand) {
    switch c {
    case .freeBytes(let bytes):
      freeBytes = bytes
      isFull = false
    case .condition(.sufficient):
      freeBytes = StorageState.enough
      isFull = false
    case .condition(.low):
      freeBytes = 499 << 20
      isFull = false
    case .condition(.full):
      freeBytes = 0
      isFull = true
    case .failRemoval(.savedPlaces): failsNextRemovalOfPlaces = true
    case .failRemoval(.browsedTiles): failsNextRemovalOfTiles = true
    case .endProcess(let tile): endsAtTile = tile
    case .seed: break
    }
  }
}

public struct StoringTile: Sendable, Codable, Equatable {
  public var kind: TileKind
  public var key: TileKey
  /// Step 219: what is not yet on the medium is lost too.
  public var losesPower: Bool
  public init(kind: TileKind, key: TileKey, losesPower: Bool) {
    self.kind = kind
    self.key = key
    self.losesPower = losesPower
  }
}

public enum StorageCommand: Sendable, Codable, Equatable {
  public enum Condition: String, Sendable, Codable { case low, full, sufficient }
  public enum Removal: String, Sendable, Codable { case savedPlaces, browsedTiles }
  /// Step 39.
  case freeBytes(Int64)
  /// Step 38.
  case condition(Condition)
  /// Step 41.
  case failRemoval(Removal)
  /// Steps 61 and 219: arms the end; nil disarms it.
  case endProcess(at: StoringTile?)
  /// Steps 33 to 37, 52, 257, 258: writes data in the app's own format, before a launch.
  case seed(StorageSeed)
}

/// Data that a scenario puts into the app's storage.
public enum StorageSeed: Sendable, Codable, Equatable {
  /// Step 52: the last view, at which the next launch starts.
  case lastView(LatLon, zoom: Double)
  /// Steps 33 and 35, a row each: the setting's entry label and its value as the page shows it.
  case setting(name: String, value: String)
  /// Step 34.
  case unreadableSettings
  /// Step 36: `body` is Photon's answer.
  case answer(text: String, lat: Double, lon: Double, body: Blob, receivedAt: Instant)
  /// Steps 37 and 257: a browsed tile, or a stored 404 with an empty body.
  case tile(TileKind, TileKey, status: Int, headers: [String: String], body: Blob, receivedAt: Instant)
  /// Step 257, after its tiles: `keptTiles` in the app's own order (`SideQuery.regionTiles`).
  case region(centre: LatLon, zoom: Double, window: WindowMetrics, keptTiles: Int, completedAt: Instant?)
  /// Step 258.
  case generated(places: Int, answers: Int, newestAt: Instant)
}

public struct SystemState: Sendable, Codable, Equatable {
  public var reduceMotion = false
  public var screenReaderOn = false
  public init() {}
}

/// The device's settings that reach the app through the seam (steps 2 and 48).
public enum SystemCommand: Sendable, Codable, Equatable {
  case reduceMotion(Bool)
  case screenReader(Bool)
  /// Step 2: the device's zone; the running app keeps its own until it returns to the front.
  case zone(TableZone)
}

public enum BackgroundCommand: Sendable, Codable, Equatable {
  /// Step 255: the system ends the running continued-processing task.
  case stop
  /// The system refuses every new task.
  case refuse(Bool)
}

public struct OverrideState: Sendable, Codable, Equatable {
  public struct Horizon: Sendable, Codable, Equatable {
    public var at: LatLon
    public var horizon: StatedHorizon
  }
  public var horizons: [Horizon] = []
  public var sun: StatedSun?
  public init() {}

  public mutating func apply(_ c: OverrideCommand) {
    switch c {
    case .horizon(let at, let horizon):
      horizons.removeAll { $0.at == at }
      horizons.append(Horizon(at: at, horizon: horizon))
    case .sun(let sun): self.sun = sun
    }
  }

  /// STEPS 4.3: within 0.00015° in latitude and in longitude; of two, the nearer one.
  public func horizon(near p: LatLon) -> StatedHorizon? {
    let near = horizons.filter { abs($0.at.lat - p.lat) <= 0.00015 && abs($0.at.lon - p.lon) <= 0.00015 }
    let distance = { (h: Horizon) in
      (h.at.lat - p.lat) * (h.at.lat - p.lat) + (h.at.lon - p.lon) * (h.at.lon - p.lon)
    }
    return near.min { distance($0) < distance($1) }?.horizon
  }
}

public enum OverrideCommand: Sendable, Codable, Equatable {
  /// Steps 23 and 24.
  case horizon(at: LatLon, StatedHorizon)
  /// Step 202.
  case sun(StatedSun?)
}

// MARK: The app

/// What a new scenario starts from (design D6.5): a fresh install with this world around it.
public struct ScenarioSeed: Sendable, Codable {
  public var name: String
  public var state: SeamState
  public init(name: String, state: SeamState) {
    self.name = name
    self.state = state
  }
}

/// What the teardown of the last scenario found (design D6.5).
public struct IsolationReport: Sendable, Codable, Equatable {
  /// What of the last scenario is still there: a graph that is alive, a thread that has not ended, a
  /// file that could not be removed. Empty: the new scenario starts clean.
  public var leaks: [String]
  public init(leaks: [String] = []) { self.leaks = leaks }
  public var isClean: Bool { leaks.isEmpty }
}

public struct LaunchRequest: Sendable, Codable {
  public enum Start: String, Sendable, Codable {
    /// A launch (VIEW-5).
    case launch
    /// The system gives back the state that it kept (VIEW-4); a launch where it kept none.
    case restore
    /// The app is built and not started: it shows, computes and asks for nothing. The timing steps run
    /// its works alone (STEPS 6.16).
    case built
  }
  public var start: Start
  public var window: WindowMetrics
  public init(start: Start = .launch, window: WindowMetrics = .standard) {
    self.start = start
    self.window = window
  }
}

/// What happened when S moved.
public struct DueReport: Sendable, Codable, Equatable {
  /// How many timers and frames of motions fired.
  public var fired: Int
  public init(fired: Int) { self.fired = fired }
}

/// The answer to `idle` (design D5.3).
public struct IdleReport: Sendable, Codable {
  public enum Outcome: String, Sendable, Codable {
    case idle
    /// Not idle within the limit; `busy` names what the app was still doing.
    case limit
    /// A write that steps 61 and 219 arm has begun: the driver now ends the process.
    case processEnding
  }
  public var outcome: Outcome
  /// The busy jobs, the due timers and the pending redraws, by their labels; what of the screen has
  /// not settled (on the simulator).
  public var busy: [String]
  /// What the app did since the last report, in order.
  public var events: [SideEvent]
  /// Whether the app did anything in this wait: a timer, a job, a redraw or a motion.
  public var didWork: Bool
  public init(outcome: Outcome, busy: [String] = [], events: [SideEvent] = [], didWork: Bool = true) {
    self.didWork = didWork
    self.outcome = outcome
    self.busy = busy
    self.events = events
  }
}

/// What the app does to the world, reported with the next `IdleReport`: S stands still until then,
/// so nothing is late, and the order is the app's own.
public enum SideEvent: Sendable, Codable, Equatable {
  /// A request was handed to the network (STEPS 5.4).
  case request(id: Int, url: String, headers: [String: String], at: Instant)
  /// The app gave a request up before its end.
  case cancelled(id: Int, at: Instant)
  /// An address was opened outside the app (step 111).
  case opened(String)
  case appSettingsOpened
  case processEnding(StoringTile)
}

/// A finger's position at a time of the gesture, in milliseconds from its start.
public struct TimedPoint: Hashable, Sendable, Codable {
  public var x, y: Double
  public var ms: Double
  public init(x: Double, y: Double, ms: Double) {
    self.x = x
    self.y = y
    self.ms = ms
  }
}

// MARK: Readings

/// What a step reads through the agent. Each case says which steps use it.
public enum SideQuery: Sendable, Codable, Equatable {
  /// The readable states of STEPS 10.3 of an element (147 to 160, 235 to 237, 261).
  case states(id: String)
  /// The symbol and its set of every icon on the screen (139, 233).
  case symbols
  /// 141 to 143, 238, 247.
  case camera
  /// Where the map draws a position now, and the reverse (3.5; 64, 157).
  case point(of: LatLon)
  case position(at: ScreenPoint)
  /// The middle of the strip's step that holds an instant (3.5; 78, 135).
  case tapePoint(of: Instant)
  /// The dot and its accuracy circle (157, 158, 235).
  case positionDot
  /// The overlay's cells in an area: 144 and 145 where the device has no pixels.
  case overlayCells(ScreenRect)
  /// The map tiles that are drawn now (240).
  case drawnTiles
  /// The hook's records of this process (206, 238, 239, 241, 242, 248).
  case records
  /// 32, 204, 205; 31, 256 where the dialog is the seam's.
  case location
  /// 161, 182.
  case system
  /// 255.
  case backgroundTask
  /// 177.
  case storedTile(TileKind, TileKey)
  /// 178.
  case storedBytes(TileKind)
  /// 179: the titles of the saved places, in their order.
  case savedPlaces
  /// 180.
  case savedAnswer(text: String)
  /// 260: the regions of the list with their status lines, the top one first.
  case regions
  /// 257: the tiles of a region in the order in which the app downloads them.
  case regionTiles(centre: LatLon, zoom: Double, window: WindowMetrics)
  /// Anything else that a package needs: a name and values that its handler knows.
  case other(name: String, values: [String])
}

public enum SideAnswer: Sendable, Codable, Equatable {
  case none
  case states([String: String])
  case symbols([IconReading])
  case camera(CameraReading)
  case point(ScreenPoint?)
  case position(LatLon?)
  case positionDot(PositionDotReading?)
  case cells([CellReading])
  case tiles([DrawnTile])
  case records(HookRecords)
  case location(LocationReading)
  case system(SystemReading)
  case backgroundTask(BackgroundTaskReading?)
  case storedTile(StoredTileReading?)
  case number(Double)
  case bool(Bool)
  case texts([String])
  case regions([RegionReading])
  case tileKeys([TileOfKind])
}

public struct IconReading: Sendable, Codable, Equatable {
  /// The test id of the element that shows it, or of the nearest one around it.
  public var id: String
  public var symbol: String
  public var set: String
  public init(id: String, symbol: String, set: String = "Material Symbols Rounded") {
    self.id = id
    self.symbol = symbol
    self.set = set
  }
}

public struct CameraReading: Sendable, Codable, Equatable {
  public var centre: LatLon
  public var zoom: Double
  public var bearing: Double
  public var tilt: Double
  public init(centre: LatLon, zoom: Double, bearing: Double = 0, tilt: Double = 0) {
    self.centre = centre
    self.zoom = zoom
    self.bearing = bearing
    self.tilt = tilt
  }
}

public struct PositionDotReading: Sendable, Codable, Equatable {
  public var place: LatLon
  /// `fresh` or `old`.
  public var age: String
  /// Metres on the ground.
  public var accuracy: Double
  public init(place: LatLon, age: String, accuracy: Double) {
    self.place = place
    self.age = age
    self.accuracy = accuracy
  }
}

public struct CellReading: Sendable, Codable, Equatable {
  public var frame: ScreenRect
  /// `sun`, `shade` or `unknown`.
  public var state: String
  public init(frame: ScreenRect, state: String) {
    self.frame = frame
    self.state = state
  }
}

/// What the app reported to the hook since the process started.
public struct HookRecords: Sendable, Codable, Equatable {
  public struct TakenPosition: Sendable, Codable, Equatable {
    public var position: Position
    public var at: Instant
  }
  public struct TileRead: Sendable, Codable, Equatable {
    public var tile: TileOfKind
    public var at: Instant
  }
  public var frames: [FrameReport] = []
  public var computations: [ComputationEvent] = []
  public var positions: [TakenPosition] = []
  public var tileReads: [TileRead] = []
  public init() {}

  /// These and then those of a later process: a step counts across launches.
  public func followed(by later: HookRecords) -> HookRecords {
    var all = self
    all.frames += later.frames
    all.computations += later.computations
    all.positions += later.positions
    all.tileReads += later.tileReads
    return all
  }
}

public struct TileOfKind: Sendable, Codable, Hashable {
  public var kind: TileKind
  public var key: TileKey
  public init(kind: TileKind, key: TileKey) {
    self.kind = kind
    self.key = key
  }
}

public struct LocationReading: Sendable, Codable, Equatable {
  /// Whether a request for positions runs (step 32), and at the highest accuracy (step 205).
  public var isReceiving = false
  public var wantsBestAccuracy = false
  /// How often the app has asked for access while in use.
  public var questions = 0
  /// Whether the system's question is open; only where the dialog is the seam's.
  public var dialogIsOpen = false
  public init() {}
}

public struct SystemReading: Sendable, Codable, Equatable {
  public var keepsScreenOn = false
  /// Every address that the app has opened outside itself, in order (111, 112).
  public var opened: [String] = []
  /// How often it has opened its page in the Settings app (113).
  public var appSettingsOpened = 0
  public init() {}
}

public struct BackgroundTaskReading: Sendable, Codable, Equatable {
  public var title: String
  public var subtitle = ""
  public var done: Int64 = 0
  public var total: Int64 = 0
  public init(title: String) { self.title = title }
}

public struct StoredTileReading: Sendable, Codable, Equatable {
  public var isNotPublished: Bool
  public var bytes: Int
  public init(isNotPublished: Bool, bytes: Int) {
    self.isNotPublished = isNotPublished
    self.bytes = bytes
  }
}

public struct RegionReading: Sendable, Codable, Equatable {
  public var name: String
  public var status: String
  public init(name: String, status: String) {
    self.name = name
    self.status = status
  }
}

/// An area of the window whose pixels a step judges (135 to 137, 140, 144 to 146, 230, 235, 239).
public struct PixelArea: Sendable, Codable, Equatable {
  public var frame: ScreenRect
  public init(_ frame: ScreenRect) { self.frame = frame }
}

/// Pixels as sRGB with 8 bits per channel, R G B A, row by row from the top.
public struct PixelBlock: Sendable, Codable, Equatable {
  public var width, height: Int
  /// Pixels per pt.
  public var scale: Double
  public var rgba: Blob
  public init(width: Int, height: Int, scale: Double, rgba: Blob) {
    self.width = width
    self.height = height
    self.scale = scale
    self.rgba = rgba
  }
}

/// Step 195: a work of STEPS 6.16 on the view of step 194.
public struct WorkRequest: Sendable, Codable, Equatable {
  /// The raw value of `SunshineEngine.Work`, such as `freshDay`.
  public var work: String
  public var window: WindowMetrics
  public var centre: LatLon
  public var zoom: Double
  public var at: Instant
  /// The shade resolution as the Settings page writes it.
  public var resolution: String
  public var repetitions: Int
  public init(
    work: String, window: WindowMetrics, centre: LatLon, zoom: Double, at: Instant, resolution: String = "Normal",
    repetitions: Int
  ) {
    self.work = work
    self.window = window
    self.centre = centre
    self.zoom = zoom
    self.at = at
    self.resolution = resolution
    self.repetitions = repetitions
  }
}

public struct WorkResult: Sendable, Codable, Equatable {
  /// Real milliseconds, one entry per repetition.
  public var durationsMs: [Double]
  /// The elevation tiles that the cold run read.
  public var tiles: [TileKey]
  public init(durationsMs: [Double], tiles: [TileKey]) {
    self.durationsMs = durationsMs
    self.tiles = tiles
  }
}
