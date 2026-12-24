// The fake platform of the unit tests (design D5.1): no thread, no network, no waiting. The app
// never uses it. The scenarios run on `SunshineAgent`'s simulated platform instead.
//
//   let fake = FakePlatform()
//   let store = TileStore(platform: fake.platform)
//   store.read(.map, key) { got = $0 }
//   fake.settle()                       // runs the I/O job and then its `then`
//   fake.http.open[0].answer(body: png) // a request that the test answers itself
//   fake.advance(10_000)                // fires what is due on the way, and settles in between
//
// As on a device, no callback runs inside the call that asked for it: jobs, answers and timers wait
// for `settle()` or `advance(_:)`. Code that blocks a compute thread (`Latch.wait`) needs real
// threads: `FakePlatform(threads: ThreadTasks(cores: 3))`, and `await fake.settled()`.

import Foundation
import SunshineCore
import Synchronization

@MainActor
public final class FakePlatform {
  public let clock: ManualClock
  /// The inline tasks; nil when the platform was made with threads.
  public let tasks: InlineTasks?
  public let threads: ThreadTasks?
  public let http: ScriptedHttp
  public let connectivity: FakeConnectivity
  public let storage: FakeStorage
  public let location = FakeLocation()
  public let background = FakeBackgroundWork()
  public let system = FakeSystem()
  public let hook = RecordingHook()

  /// The seam with these parts, for the code under test.
  public let platform: Platform

  /// `now`: 2025-12-21 12:00:00 in UTC when nothing else is given.
  public init(
    now: Instant = Instant(ms: 1_766_318_400_000), zone: any ZoneRules = FixedZone(), threads: ThreadTasks? = nil
  ) {
    let clock = ManualClock(now: now, zone: zone)
    let connectivity = FakeConnectivity()
    let http = ScriptedHttp(connectivity: connectivity)
    let storage = FakeStorage()
    let inline = threads == nil ? InlineTasks() : nil
    let tasks: (any Tasks)? = threads ?? inline
    self.clock = clock
    self.tasks = inline
    self.threads = threads
    self.http = http
    self.connectivity = connectivity
    self.storage = storage
    platform = Platform(
      clock: clock, tasks: tasks!, http: http, connectivity: connectivity, storage: storage, location: location,
      background: background, system: system, hook: hook)
  }

  /// Runs everything that needs no time: jobs, answers, timers that are due, redraws; until nothing
  /// is left. With threads, use `settled()`.
  public func settle() {
    precondition(threads == nil, "with real threads: await settled()")
    while step() {}
  }

  /// `settle()` for a platform with threads: also waits until they are quiet.
  public func settled() async {
    while true {
      if let threads, threads.busyCount > 0 {
        await withCheckedContinuation { done in threads.whenQuiet { done.resume() } }
      }
      if !step(), (threads?.busyCount ?? 0) == 0 { return }
    }
  }

  /// Moves the clock by `ms` through every instant at which something is due, and settles at each.
  public func advance(_ ms: Int64) {
    let end = clock.now + ms
    settle()
    while let due = clock.nextDue, due <= end {
      clock.set(due)
      settle()
    }
    clock.set(end)
    settle()
  }

  /// Closes the databases and removes their folder; at the end of a test that opened one.
  public func cleanUp() {
    storage.cleanUp()
  }

  private func step() -> Bool {
    if tasks?.runNext() == true { return true }
    if http.deliverNext() { return true }
    return clock.fireNext()
  }
}

/// A clock that stands until the test moves it.
public final class ManualClock: Clock {
  private struct State {
    var now: Instant
    var zone: any ZoneRules
    var deviceZone: any ZoneRules
    var timers = TimerQueue()
    var transitions = TransitionQueue()
    var frames: [(id: UInt64, call: @MainActor () -> Void)] = []
    var lastFrame: UInt64 = 0
  }

  private let state: Mutex<State>

  public init(now: Instant, zone: any ZoneRules = FixedZone()) {
    state = Mutex(State(now: now, zone: zone, deviceZone: zone))
  }

  public var now: Instant { state.withLock { $0.now } }
  public var zone: any ZoneRules { state.withLock { $0.zone } }
  public func refreshZone() { state.withLock { $0.zone = $0.deviceZone } }

  @discardableResult
  public func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
    let id = state.withLock { $0.timers.after(ms, from: $0.now, label, fire) }
    return Cancel { [weak self] in self?.state.withLock { $0.timers.cancel(id) } }
  }

  public func animate(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (Double) -> Void) -> Cancel {
    let id = state.withLock { $0.timers.animate(ms, from: $0.now, label, frame) }
    return Cancel { [weak self] in self?.state.withLock { $0.timers.cancel(id) } }
  }

  /// Takes none of this clock's time: `FakePlatform.settle` draws it to its end.
  public func transition(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (Double) -> Void) -> Cancel {
    let id = state.withLock { $0.transitions.add(ms, label, frame) }
    return Cancel { [weak self] in self?.state.withLock { $0.transitions.cancel(id) } }
  }

  public func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel {
    let id = state.withLock { state in
      state.lastFrame += 1
      state.frames.append((state.lastFrame, f))
      return state.lastFrame
    }
    return Cancel { [weak self] in self?.state.withLock { $0.frames.removeAll { $0.id == id } } }
  }

  /// Decorations are never drawn here: they change nothing that a unit test looks at.
  public func decorate(_ f: @escaping @MainActor () -> Void) -> Cancel { Cancel.ended() }

  public func stopwatch() -> @Sendable () -> Double { monotonicStopwatch() }

  /// The labels of the timers and motions that wait, in the order in which they are due, and then those
  /// of the transitions.
  public var waiting: [String] { state.withLock { $0.timers.labels + $0.transitions.labels } }
  public var nextDue: Instant? { state.withLock { $0.timers.next?.due } }
  /// The device's zone from now on; the app sees it after `refreshZone()`.
  public func setDeviceZone(_ zone: any ZoneRules) { state.withLock { $0.deviceZone = zone } }
  /// Moves the clock without firing anything; `FakePlatform.advance` is what a test calls.
  public func set(_ now: Instant) { state.withLock { $0.now = now } }

  /// Fires the next due timer, or draws a display frame when none is due; false: nothing is left to do.
  @MainActor
  public func fireNext() -> Bool {
    if let due = state.withLock({ state in state.timers.takeDue(at: state.now) }) {
      due.call()
      return true
    }
    return drawFrame()
  }

  /// Draws one display frame, the pending redraws and one frame of each transition, whatever timer is
  /// due; false: there was nothing to draw.
  @MainActor @discardableResult
  public func drawFrame() -> Bool {
    let frames = state.withLock { state in
      defer { state.frames = [] }
      return state.frames
    }
    let transitions = state.withLock { $0.transitions.beginFrame() }
    for frame in frames { frame.call() }
    for _ in 0..<transitions { state.withLock { $0.transitions.takeDue() }?() }
    return !frames.isEmpty || transitions > 0
  }
}

/// Tasks without a thread: each job waits in a queue until the test runs it, on the main actor. The
/// order is that of the calls, the background lane last.
public final class InlineTasks: Tasks {
  private struct Job {
    var id: UInt64
    var label: String
    var isBackground: Bool
    var run: @MainActor () -> Void
  }

  private struct State {
    var jobs: [Job] = []
    var lastID: UInt64 = 0
    var tokens: [UInt64: String] = [:]
    var ran: [String] = []
  }

  public let computeThreads: Int
  private let state = Mutex(State())

  public init(computeThreads: Int = 2) {
    self.computeThreads = computeThreads
  }

  public func compute<T: Sendable>(
    _ label: String, _ lane: Lane, _ work: @escaping @Sendable (CancelFlag) -> T,
    then: @escaping @MainActor (T) -> Void
  ) -> Cancel {
    let cancelled = SharedFlag()
    let id = add(label, background: lane == .background) { [weak self] in
      let result = work(CancelFlag { cancelled.isSet })
      _ = self?.add("\(label): then", background: false) { if !cancelled.isSet { then(result) } }
    }
    return Cancel { [weak self] in
      cancelled.set()
      self?.state.withLock { $0.jobs.removeAll { $0.id == id } }
    }
  }

  public func io<T: Sendable>(
    _ label: String, _ work: @escaping @Sendable () -> T, then: @escaping @MainActor (T) -> Void
  ) {
    _ = add(label, background: false) { [weak self] in
      let result = work()
      _ = self?.add("\(label): then", background: false) { then(result) }
    }
  }

  public func io<T: Sendable>(
    _ label: String, _ database: SQLiteDatabase, _ work: @escaping @Sendable (SQLiteDatabase) -> T,
    then: @escaping @MainActor (T) -> Void
  ) {
    io(label, { work(database) }, then: then)
  }

  public func main(_ label: String, _ f: @escaping @MainActor () -> Void) {
    _ = add(label, background: false, f)
  }

  public func busy(_ label: String) -> BusyToken {
    let id = state.withLock { state in
      state.lastID += 1
      state.tokens[state.lastID] = label
      return state.lastID
    }
    return BusyToken { [weak self] in self?.state.withLock { $0.tokens[id] = nil } }
  }

  public func waiting<T>(_ label: String, _ block: () -> T) -> T { block() }

  /// What is busy: the queued jobs in order, then the tokens.
  public var busyLabels: [String] {
    state.withLock { state in state.jobs.map(\.label) + state.tokens.sorted { $0.key < $1.key }.map(\.value) }
  }

  /// The labels of the jobs that have run, in order; a job's `then` is `<label>: then`.
  public var ran: [String] { state.withLock { $0.ran } }

  /// Runs one job, or the `then` of one; false: none waits.
  @MainActor
  public func runNext() -> Bool {
    let job = state.withLock { state -> Job? in
      guard let index = state.jobs.firstIndex(where: { !$0.isBackground }) ?? state.jobs.indices.first else {
        return nil
      }
      let job = state.jobs.remove(at: index)
      state.ran.append(job.label)
      return job
    }
    job?.run()
    return job != nil
  }

  private func add(_ label: String, background: Bool, _ run: @escaping @MainActor () -> Void) -> UInt64 {
    state.withLock { state in
      state.lastID += 1
      state.jobs.append(Job(id: state.lastID, label: label, isBackground: background, run: run))
      return state.lastID
    }
  }
}

/// What a scripted server does with a request.
public enum ScriptedAnswer: Sendable {
  case answer(status: Int = 200, headers: [String: String] = [:], body: Data = Data())
  case failure(HttpFailure)
}

/// Servers in the test's hand: a rule answers a request at the next `settle()`; without a rule, or
/// where the rule gives nil, the request stays open until the test answers it. While the device is
/// offline every request fails.
public final class ScriptedHttp: HttpEngine {
  /// A request that the app has sent.
  public final class Call: Sendable {
    public let request: HttpRequest
    fileprivate enum Phase { case open, ended, cancelled }
    fileprivate let phase = Mutex(Phase.open)
    private let deliver: @Sendable (HttpEvent) -> Void

    fileprivate init(_ request: HttpRequest, _ deliver: @escaping @Sendable (HttpEvent) -> Void) {
      self.request = request
      self.deliver = deliver
    }

    /// Neither answered whole, nor failed, nor cancelled.
    public var isOpen: Bool { phase.withLock { $0 == .open } }
    public var isCancelled: Bool { phase.withLock { $0 == .cancelled } }

    /// Sends one event; `done` and `failed` end the request.
    public func send(_ event: HttpEvent) {
      let isLast =
        switch event {
        case .done, .failed: true
        default: false
        }
      let goes = phase.withLock { phase in
        guard phase == .open else { return false }
        if isLast { phase = .ended }
        return true
      }
      if goes { deliver(event) }
    }

    /// Sends a whole answer.
    public func answer(_ status: Int = 200, headers: [String: String] = [:], body: Data = Data()) {
      send(.connected)
      send(.headers(status: status, headers))
      if !body.isEmpty { send(.progress(bytes: body.count)) }
      send(.done(body))
    }

    public func fail(_ failure: HttpFailure) { send(.failed(failure)) }
  }

  private struct State {
    var calls: [Call] = []
    var rule: (@Sendable (HttpRequest) -> ScriptedAnswer?)?
    var deliveries: [@MainActor () -> Void] = []
  }

  private let connectivity: FakeConnectivity
  private let state = Mutex(State())

  public init(connectivity: FakeConnectivity = FakeConnectivity()) {
    self.connectivity = connectivity
  }

  /// Every request so far, in order.
  public var calls: [Call] { state.withLock { $0.calls } }
  /// Those that still wait for their answer.
  public var open: [Call] { calls.filter(\.isOpen) }

  /// Answers every request from now on by `rule`.
  public func answer(by rule: @escaping @Sendable (HttpRequest) -> ScriptedAnswer?) {
    state.withLock { $0.rule = rule }
  }

  public func start(_ r: HttpRequest, _ events: @escaping @MainActor (HttpEvent) -> Void) -> Cancel {
    let cancelled = SharedFlag()
    let call = Call(r) { [weak self] event in
      self?.state.withLock { $0.deliveries.append { if !cancelled.isSet { events(event) } } }
    }
    let rule = state.withLock { state in
      state.calls.append(call)
      return state.rule
    }
    if !connectivity.isOnline {
      call.fail(.offline)
    } else if let answer = rule?(r) {
      switch answer {
      case .answer(let status, let headers, let body): call.answer(status, headers: headers, body: body)
      case .failure(let failure): call.fail(failure)
      }
    }
    return Cancel {
      cancelled.set()
      call.phase.withLock { if $0 == .open { $0 = .cancelled } }
    }
  }

  @MainActor
  func deliverNext() -> Bool {
    let delivery = state.withLock { $0.deliveries.isEmpty ? nil : $0.deliveries.removeFirst() }
    delivery?()
    return delivery != nil
  }
}

public final class FakeConnectivity: ConnectivitySource {
  private struct State {
    var isOnline = true
    var listener: (@MainActor (Bool) -> Void)?
  }

  private let state = Mutex(State())

  public init() {}

  public var isOnline: Bool { state.withLock { $0.isOnline } }
  public func onChange(_ f: @escaping @MainActor (Bool) -> Void) { state.withLock { $0.listener = f } }

  /// The device goes online or offline, and says so.
  @MainActor
  public func set(online: Bool) {
    let listener = state.withLock { state in
      defer { state.isOnline = online }
      return state.isOnline == online ? nil : state.listener
    }
    listener?(online)
  }
}

/// A key-value store in memory.
public final class MemoryStore: KeyValueStore {
  private let values = Mutex<[String: StoredValue]>([:])

  public init() {}

  public func value(_ key: String) -> StoredValue? { values.withLock { $0[key] } }
  public func set(_ key: String, _ value: StoredValue?) { values.withLock { $0[key] = value } }
  public var keys: [String] { values.withLock { $0.keys.sorted() } }
}

/// Key-value stores in memory and real databases in a temporary folder of the test's own.
public final class FakeStorage: Storage {
  private struct State {
    var databases: [SQLiteDatabase] = []
    var checkpoints: [StoragePoint] = []
    var fault: (@Sendable (StoragePoint) throws -> Void)?
    var freeBytes: Int64? = 64 << 30
  }

  /// The folder of the databases; made when the first one is opened.
  public let folder: String
  private let memory = (settings: MemoryStore(), local: MemoryStore())
  private let state = Mutex(State())

  public init() {
    folder = NSTemporaryDirectory() + "sunshine-test-\(UUID().uuidString)"
  }

  deinit { cleanUp() }

  public var settings: any KeyValueStore { memory.settings }
  public var local: any KeyValueStore { memory.local }

  public func database(_ name: String) throws -> SQLiteDatabase {
    try FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
    let database = try SQLiteDatabase.openOrReplace(path: "\(folder)/\(name)")
    state.withLock { $0.databases.append(database) }
    return database
  }

  public func checkpoint(_ what: StoragePoint) throws {
    let fault = state.withLock { state in
      state.checkpoints.append(what)
      return state.fault
    }
    try fault?(what)
  }

  public var freeBytesForImportantUse: Int64? { state.withLock { $0.freeBytes } }

  /// Every checkpoint so far, in order.
  public var checkpoints: [StoragePoint] { state.withLock { $0.checkpoints } }
  /// What a checkpoint does from now on: throw, such as `SQLiteError.diskFull`, or return.
  public func onCheckpoint(_ fault: (@Sendable (StoragePoint) throws -> Void)?) { state.withLock { $0.fault = fault } }
  public func setFreeBytes(_ bytes: Int64?) { state.withLock { $0.freeBytes = bytes } }

  /// Closes the databases, as an end of the process does; their files stay and can be opened again.
  public func closeAll() {
    let databases = state.withLock { state in
      defer { state.databases = [] }
      return state.databases
    }
    for database in databases { database.close() }
  }

  public func cleanUp() {
    closeAll()
    try? FileManager.default.removeItem(atPath: folder)
  }
}

public final class FakeLocation: LocationSystem {
  private struct State {
    var servicesEnabled = true
    var access = LocationAccess.notDetermined
    var questions = 0
    var requests: [Bool] = []
    var receiver: (@MainActor (Position) -> Void)?
    var listener: (@MainActor () -> Void)?
  }

  private let state = Mutex(State())

  public init() {}

  public var servicesEnabled: Bool { state.withLock { $0.servicesEnabled } }
  public var access: LocationAccess { state.withLock { $0.access } }
  public func requestWhenInUse() { state.withLock { if $0.access == .notDetermined { $0.questions += 1 } } }
  public func onAccessChange(_ f: @escaping @MainActor () -> Void) { state.withLock { $0.listener = f } }

  public func start(bestAccuracy: Bool, _ f: @escaping @MainActor (Position) -> Void) {
    state.withLock {
      $0.requests.append(bestAccuracy)
      $0.receiver = f
    }
  }

  public func stop() { state.withLock { $0.receiver = nil } }

  /// How often the app has asked for access.
  public var questions: Int { state.withLock { $0.questions } }
  /// `bestAccuracy` of every request for positions so far.
  public var requests: [Bool] { state.withLock { $0.requests } }
  public var isRunning: Bool { state.withLock { $0.receiver != nil } }

  /// The user answers the question, or changes the access or the switch in the Settings app.
  @MainActor
  public func change(access: LocationAccess? = nil, servicesEnabled: Bool? = nil) {
    let listener = state.withLock { state in
      if let access { state.access = access }
      if let servicesEnabled { state.servicesEnabled = servicesEnabled }
      return state.listener
    }
    listener?()
  }

  /// The device reports a position; it reaches the app only while the app asks for positions.
  @MainActor
  public func report(_ position: Position) {
    state.withLock { $0.receiver }?(position)
  }
}

public final class FakeBackgroundWork: BackgroundWork {
  public final class Task: BackgroundTask {
    private struct State {
      var reports: [(subtitle: String, done: Int64, total: Int64)] = []
      var ended: Bool?
    }

    public let title: String
    private let onStop: @MainActor () -> Void
    private let state = Mutex(State())

    fileprivate init(title: String, onStop: @escaping @MainActor () -> Void) {
      self.title = title
      self.onStop = onStop
    }

    public func report(subtitle: String, done: Int64, total: Int64) {
      state.withLock { if $0.ended == nil { $0.reports.append((subtitle, done, total)) } }
    }

    public func end(success: Bool) { state.withLock { if $0.ended == nil { $0.ended = success } } }

    public var reports: [(subtitle: String, done: Int64, total: Int64)] { state.withLock { $0.reports } }
    /// nil while it runs, then whether it ended with success.
    public var ended: Bool? { state.withLock { $0.ended } }

    /// The system ends the task (step 255).
    @MainActor
    public func stop() {
      let wasRunning = state.withLock { state in
        defer { if state.ended == nil { state.ended = false } }
        return state.ended == nil
      }
      if wasRunning { onStop() }
    }
  }

  private let state = Mutex((refuses: false, tasks: [Task]()))

  public init() {}

  public func begin(title: String, onStop: @escaping @MainActor () -> Void) -> (any BackgroundTask)? {
    state.withLock { state in
      guard !state.refuses else { return nil }
      let task = Task(title: title, onStop: onStop)
      state.tasks.append(task)
      return task
    }
  }

  /// Every task so far.
  public var tasks: [Task] { state.withLock { $0.tasks } }
  public func setRefuses(_ refuses: Bool) { state.withLock { $0.refuses = refuses } }
}

public final class FakeSystem: SystemServices {
  private struct State {
    var reduceMotion = false
    var screenReaderOn = false
    var listener: (@MainActor () -> Void)?
    var keepsScreenOn = false
    var opened: [String] = []
    var appSettingsOpened = 0
  }

  private let state = Mutex(State())

  public init() {}

  public var reduceMotion: Bool { state.withLock { $0.reduceMotion } }
  public var screenReaderOn: Bool { state.withLock { $0.screenReaderOn } }
  public func onSettingsChange(_ f: @escaping @MainActor () -> Void) { state.withLock { $0.listener = f } }
  public func keepScreenOn(_ on: Bool) { state.withLock { $0.keepsScreenOn = on } }
  public func open(_ address: String) { state.withLock { $0.opened.append(address) } }
  public func openAppSettings() { state.withLock { $0.appSettingsOpened += 1 } }

  public var keepsScreenOn: Bool { state.withLock { $0.keepsScreenOn } }
  /// Every address that the app has opened, in order.
  public var opened: [String] { state.withLock { $0.opened } }
  public var appSettingsOpened: Int { state.withLock { $0.appSettingsOpened } }

  /// The user changes a setting of the device.
  @MainActor
  public func change(reduceMotion: Bool? = nil, screenReaderOn: Bool? = nil) {
    let listener = state.withLock { state in
      if let reduceMotion { state.reduceMotion = reduceMotion }
      if let screenReaderOn { state.screenReaderOn = screenReaderOn }
      return state.listener
    }
    listener?()
  }
}

/// A hook that keeps what the app reports, and gives the horizon and the sun that a test states.
public final class RecordingHook: Hook, EngineOverrides {
  private struct State {
    var frames: [FrameReport] = []
    var computations: [ComputationEvent] = []
    var positions: [(position: Position, at: Instant)] = []
    var tileReads: [(kind: TileKind, key: TileKey, at: Instant)] = []
    var horizon: (@Sendable (LatLon) -> StatedHorizon?)?
    var sun: StatedSun?
  }

  private let state = Mutex(State())

  public init() {}

  public func frame(_ f: FrameReport) { state.withLock { $0.frames.append(f) } }
  public func computation(_ e: ComputationEvent) { state.withLock { $0.computations.append(e) } }
  public func positionTaken(_ p: Position, at: Instant) { state.withLock { $0.positions.append((p, at)) } }
  public func tileRead(_ kind: TileKind, _ key: TileKey, at: Instant) {
    state.withLock { $0.tileReads.append((kind, key, at)) }
  }
  public var overrides: any EngineOverrides { self }
  public func horizon(at p: LatLon) -> StatedHorizon? { state.withLock { $0.horizon }?(p) }
  public var sun: StatedSun? { state.withLock { $0.sun } }

  public var frames: [FrameReport] { state.withLock { $0.frames } }
  public var computations: [ComputationEvent] { state.withLock { $0.computations } }
  public var positions: [(position: Position, at: Instant)] { state.withLock { $0.positions } }
  public var tileReads: [(kind: TileKind, key: TileKey, at: Instant)] { state.withLock { $0.tileReads } }

  public func stateHorizon(_ horizon: (@Sendable (LatLon) -> StatedHorizon?)?) {
    state.withLock { $0.horizon = horizon }
  }
  public func stateSun(_ sun: StatedSun?) { state.withLock { $0.sun = sun } }
}
