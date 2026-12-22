import Foundation
import SunshineCore
import SunshinePlatform
import Synchronization

/// The seam of a test build (design D5.1, D6.2): every part but the threads is stated by the driver.
/// Trust-critical (QA-8). One value serves one app: a new launch gets new threads and new parts,
/// built from the `SeamState` that the scenario has reached.
@MainActor
final class SimulatedPlatform {
  let clock: SimulatedClock
  let tasks: ThreadTasks
  let events = EventQueue()
  let http: SimulatedHttp
  let connectivity: SimulatedConnectivity
  let storage: SimulatedStorage
  let location: SimulatedLocation
  let background: SimulatedBackground
  let system: SimulatedSystem
  let hook: SimulatedHook
  let platform: Platform

  init(state: SeamState, backing: any StorageBacking, cores: Int) {
    clock = SimulatedClock(now: state.now, zone: state.zone)
    tasks = ThreadTasks(cores: cores)
    http = SimulatedHttp(clock: clock, events: events)
    connectivity = SimulatedConnectivity(state.connectivity)
    storage = SimulatedStorage(backing: backing, state: state.storage, events: events)
    location = SimulatedLocation(state.location, tasks: tasks)
    background = SimulatedBackground(refuses: state.backgroundWorkIsRefused)
    system = SimulatedSystem(state.system, events: events)
    hook = SimulatedHook(state.overrides)
    platform = Platform(
      clock: clock, tasks: tasks, http: http, connectivity: connectivity, storage: storage, location: location,
      background: background, system: system, hook: hook)
  }
}

/// What the app did to the world and the driver has not heard yet, in order.
final class EventQueue: Sendable {
  private let events = Mutex<[SideEvent]>([])
  func add(_ e: SideEvent) { events.withLock { $0.append(e) } }
  func take() -> [SideEvent] {
    events.withLock { events in
      defer { events = [] }
      return events
    }
  }
  var isEmpty: Bool { events.withLock { $0.isEmpty } }
}

/// The network at the boundary of the app's HTTP code: it hands every request to the driver, whose
/// servers decide on it, and hands the driver's answers back.
final class SimulatedHttp: HttpEngine {
  private struct Open {
    var events: @MainActor (HttpEvent) -> Void
    var isConnected = false
  }
  private struct State {
    var lastID = 0
    var open: [Int: Open] = [:]
  }

  private let state = Mutex(State())
  private let clock: SimulatedClock
  private let events: EventQueue

  init(clock: SimulatedClock, events: EventQueue) {
    self.clock = clock
    self.events = events
  }

  func start(_ r: HttpRequest, _ receiver: @escaping @MainActor (HttpEvent) -> Void) -> Cancel {
    let now = clock.now
    let id = state.withLock { state in
      state.lastID += 1
      state.open[state.lastID] = Open(events: receiver)
      // Inside the lock, so that the numbers and the reported order agree.
      events.add(.request(id: state.lastID, url: r.url, headers: r.headers, at: now))
      return state.lastID
    }
    return Cancel { [weak self] in
      guard let self, state.withLock({ $0.open.removeValue(forKey: id) }) != nil else { return }
      events.add(.cancelled(id: id, at: clock.now))
    }
  }

  /// Hands one delivery over; every event has returned when this returns. A request that the app has
  /// given up gets nothing.
  @MainActor
  func deliver(_ d: HttpDelivery) {
    let ends: Bool
    if case .connected = d.what { ends = false } else { ends = true }
    guard let open = state.withLock({ ends ? $0.open.removeValue(forKey: d.request) : $0.open[d.request] }) else {
      return
    }
    // Between two events the app may cancel the request: then the rest does not come.
    let cancelled = { [self] in !ends && state.withLock { $0.open[d.request] == nil } }
    switch d.what {
    case .connected:
      guard !open.isConnected else { return }
      state.withLock { $0.open[d.request]?.isConnected = true }
      if !cancelled() { open.events(.connected) }
    case .answer(let status, let headers, let body):
      if !open.isConnected { open.events(.connected) }
      open.events(.headers(status: status, headers))
      if !body.data.isEmpty { open.events(.progress(bytes: body.data.count)) }
      open.events(.done(body.data))
    case .failure(let failure):
      open.events(.failed(failure))
    }
  }

  /// The requests that are in progress.
  var open: [Int] { state.withLock { $0.open.keys.sorted() } }
}

/// Steps 5 to 7: a network without internet access is a connection to the platform (STATE-2).
final class SimulatedConnectivity: ConnectivitySource {
  // A type of its own, not a tuple: every access would wrap a bare closure once more (`Guarded`).
  private struct State {
    var network: ConnectivityState
    var listener: (@MainActor (Bool) -> Void)?
  }
  private let state: Mutex<State>
  init(_ network: ConnectivityState) { state = Mutex(State(network: network)) }

  var isOnline: Bool { state.withLock { $0.network != .offline } }
  func onChange(_ f: @escaping @MainActor (Bool) -> Void) { state.withLock { $0.listener = f } }

  @MainActor
  func set(_ network: ConnectivityState) {
    let (before, listener) = state.withLock { state in
      defer { state.network = network }
      return (state.network != .offline, state.listener)
    }
    if before != (network != .offline) { listener?(network != .offline) }
  }
}

/// The location seam (STEPS 4.4), as thin as Core Location: a request that starts hears the last
/// known position first, if the app may have it.
final class SimulatedLocation: LocationSystem {
  private struct State {
    var device: LocationState
    var reading = LocationReading()
    var receiver: (@MainActor (Position) -> Void)?
    var listener: (@MainActor () -> Void)?
  }
  private let state: Mutex<State>
  private let tasks: ThreadTasks

  init(_ device: LocationState, tasks: ThreadTasks) {
    state = Mutex(State(device: device))
    self.tasks = tasks
  }

  var servicesEnabled: Bool { state.withLock { $0.device.servicesEnabled } }
  var access: LocationAccess { state.withLock { $0.device.access } }
  var reading: LocationReading { state.withLock { $0.reading } }

  func requestWhenInUse() {
    state.withLock { state in
      guard state.device.access == .notDetermined else { return }
      state.reading.questions += 1
      state.reading.dialogIsOpen = true
    }
  }

  func onAccessChange(_ f: @escaping @MainActor () -> Void) { state.withLock { $0.listener = f } }

  func start(bestAccuracy: Bool, _ f: @escaping @MainActor (Position) -> Void) {
    let last = state.withLock { state -> Position? in
      state.receiver = f
      state.reading.isReceiving = true
      state.reading.wantsBestAccuracy = bestAccuracy
      return Self.mayReceive(state.device) ? state.device.lastKnown : nil
    }
    guard let last else { return }
    tasks.main("the last known position") { [weak self] in self?.receiver?(last) }
  }

  func stop() {
    state.withLock {
      $0.receiver = nil
      $0.reading.isReceiving = false
      $0.reading.wantsBestAccuracy = false
    }
  }

  @MainActor
  func apply(_ c: LocationCommand) {
    let (receiver, listener) = state.withLock {
      state -> ((@MainActor (Position) -> Void)?, (@MainActor () -> Void)?) in
      let before = state.device
      state.device.apply(c)
      switch c {
      case .access(let access, _):
        if access != .notDetermined { state.reading.dialogIsOpen = false }
        return (nil, before.access == access ? nil : state.listener)
      case .services: return (nil, before.servicesEnabled == state.device.servicesEnabled ? nil : state.listener)
      case .report: return (Self.mayReceive(state.device) ? state.receiver : nil, nil)
      case .lastKnown, .heading: return (nil, nil)
      }
    }
    if case .report(let position) = c { receiver?(position) }
    listener?()
  }

  private var receiver: (@MainActor (Position) -> Void)? { state.withLock { $0.receiver } }

  private static func mayReceive(_ device: LocationState) -> Bool {
    if case .whenInUse = device.access { return device.servicesEnabled }
    return false
  }
}

/// APPLE-3's continued-processing task, which the simulator does not have (D6.6, step 255).
final class SimulatedBackground: BackgroundWork {
  private struct Running {
    var id: Int
    var reading: BackgroundTaskReading
    var onStop: @MainActor () -> Void
  }
  private struct State {
    var refuses: Bool
    var lastID = 0
    var running: Running?
  }
  private let state: Mutex<State>
  init(refuses: Bool) { state = Mutex(State(refuses: refuses)) }

  var reading: BackgroundTaskReading? { state.withLock { $0.running?.reading } }

  func begin(title: String, onStop: @escaping @MainActor () -> Void) -> (any BackgroundTask)? {
    state.withLock { state in
      guard !state.refuses else { return nil }
      state.lastID += 1
      state.running = Running(id: state.lastID, reading: BackgroundTaskReading(title: title), onStop: onStop)
      return Handle(id: state.lastID, owner: self)
    }
  }

  /// False: no task runs that the system could end.
  @MainActor
  func apply(_ c: BackgroundCommand) -> Bool {
    switch c {
    case .refuse(let refuse):
      state.withLock { $0.refuses = refuse }
      return true
    case .stop:
      let running = state.withLock { state in
        defer { state.running = nil }
        return state.running
      }
      running?.onStop()
      return running != nil
    }
  }

  private final class Handle: BackgroundTask {
    let id: Int
    let owner: SimulatedBackground
    init(id: Int, owner: SimulatedBackground) {
      self.id = id
      self.owner = owner
    }
    func report(subtitle: String, done: Int64, total: Int64) {
      owner.state.withLock { state in
        guard state.running?.id == id else { return }
        state.running?.reading.subtitle = subtitle
        state.running?.reading.done = done
        state.running?.reading.total = total
      }
    }
    func end(success: Bool) { owner.state.withLock { if $0.running?.id == id { $0.running = nil } } }
  }
}

final class SimulatedSystem: SystemServices {
  private struct State {
    var device: SystemState
    var reading = SystemReading()
    var listener: (@MainActor () -> Void)?
  }
  private let state: Mutex<State>
  private let events: EventQueue
  init(_ device: SystemState, events: EventQueue) {
    state = Mutex(State(device: device))
    self.events = events
  }

  var reduceMotion: Bool { state.withLock { $0.device.reduceMotion } }
  var screenReaderOn: Bool { state.withLock { $0.device.screenReaderOn } }
  var reading: SystemReading { state.withLock { $0.reading } }
  func onSettingsChange(_ f: @escaping @MainActor () -> Void) { state.withLock { $0.listener = f } }
  func keepScreenOn(_ on: Bool) { state.withLock { $0.reading.keepsScreenOn = on } }
  func open(_ address: String) {
    state.withLock { $0.reading.opened.append(address) }
    events.add(.opened(address))
  }
  func openAppSettings() {
    state.withLock { $0.reading.appSettingsOpened += 1 }
    events.add(.appSettingsOpened)
  }

  @MainActor
  func set(_ device: SystemState) {
    let listener = state.withLock { state in
      defer { state.device = device }
      return state.device == device ? nil : state.listener
    }
    listener?()
  }
}

/// Keeps what the app reports (STEPS 4.6 items 3 and 7 to 12) and gives it the stated horizons and
/// the stated sun.
final class SimulatedHook: Hook, EngineOverrides {
  private let state: Mutex<(records: HookRecords, overrides: OverrideState)>
  init(_ overrides: OverrideState) { state = Mutex((HookRecords(), overrides)) }

  var records: HookRecords { state.withLock { $0.records } }
  func set(_ overrides: OverrideState) { state.withLock { $0.overrides = overrides } }

  func frame(_ f: FrameReport) { state.withLock { $0.records.frames.append(f) } }
  func computation(_ e: ComputationEvent) { state.withLock { $0.records.computations.append(e) } }
  func positionTaken(_ p: Position, at: Instant) {
    state.withLock { $0.records.positions.append(.init(position: p, at: at)) }
  }
  func tileRead(_ kind: TileKind, _ key: TileKey, at: Instant) {
    state.withLock { $0.records.tileReads.append(.init(tile: TileOfKind(kind: kind, key: key), at: at)) }
  }
  var overrides: any EngineOverrides { self }
  func horizon(at p: LatLon) -> StatedHorizon? { state.withLock { $0.overrides.horizon(near: p) } }
  var sun: StatedSun? { state.withLock { $0.overrides.sun } }
}
