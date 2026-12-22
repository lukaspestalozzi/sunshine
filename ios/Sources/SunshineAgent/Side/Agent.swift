import Foundation
import SunshineCore
import SunshinePlatform

/// The app's side of the harness (design D6.1): it holds the simulated platform, builds the app of a
/// scenario on it and answers the driver's messages. One `Agent` is one process of the app: on the
/// simulator the harness app has one, and the model device makes a new one for a new process.
/// Trust-critical (QA-8).
@MainActor
public final class Agent {
  /// What of the screen has not settled, by name (point 4 of D5.3); empty where there is no screen.
  public var screenIsBusy: @MainActor (_ isLast: Bool) -> [String] = { _ in [] }
  /// Shows a new app, or none, in the window; the simulator's agent sets it.
  public var show: @MainActor ((any HostedApp)?) -> Void = { _ in }
  /// Reads pixels; nil where the device has none.
  public var readPixels: (@MainActor (PixelArea) async throws -> PixelBlock)?
  /// Where the view of an element with a test id stands in the window; nil where there is no screen.
  public var viewFrame: @MainActor (String) -> ScreenRect? = { _ in nil }
  /// How long the teardown waits for the threads and for the graph to go.
  public var teardownLimitMs = 5000

  public let factory: AppFactory
  public private(set) var state: SeamState
  /// The app of the scenario, once it is launched.
  public private(set) var app: (any HostedApp)?
  public private(set) var window = WindowMetrics.standard
  /// What the system kept of the scene when the app last left the front (VIEW-4).
  public private(set) var savedState: Data?

  private let backing: any StorageBacking
  private let cores: Int
  private var parts: SimulatedPlatform
  private let handlers: [SideHandler]

  /// `restored`: what the system kept for this process of an earlier one.
  public init(
    factory: AppFactory, backing: any StorageBacking, restored: Data? = nil,
    cores: Int = ProcessInfo.processInfo.activeProcessorCount
  ) {
    self.factory = factory
    self.backing = backing
    self.cores = cores
    savedState = restored
    state = SeamState(now: Instant(ms: 0), zone: TableZone(id: "UTC", initialOffset: 0, rows: []))
    parts = SimulatedPlatform(state: state, backing: backing, cores: cores)
    handlers = SideHandlers.all
  }

  /// The seam as the app has it: for the handlers of the areas.
  public var platform: Platform { parts.platform }
  public var records: HookRecords { parts.hook.records }

  // MARK: Messages

  /// Answers a message; an error becomes `.failed`, so that both kinds of `Side` give the same one.
  public func answer(_ r: SideRequest) async -> SideResponse {
    do {
      return try await handle(r)
    } catch let error as SideError {
      return .failed(error)
    } catch {
      return .failed(SideError(.broken, "\(error)"))
    }
  }

  private func handle(_ r: SideRequest) async throws -> SideResponse {
    for handler in handlers {
      if let response = try await handler(self, r) { return response }
    }
    switch r {
    case .hello: return .hello(processID: ProcessInfo.processInfo.processIdentifier)
    case .newScenario(let seed): return .isolation(await newScenario(seed))
    case .resume(let state):
      self.state = state
      parts = SimulatedPlatform(state: state, backing: backing, cores: cores)
      return .done
    case .launch(let request):
      try launch(request)
      return .done
    case .setTime(let s):
      do {
        return .due(DueReport(fired: try parts.clock.advance(to: s)))
      } catch let runaway as SimulatedClock.Runaway {
        throw SideError(.broken, runaway.description)
      }
    case .nextDue: return .instant(parts.clock.nextDue)
    case .idle(let limitMs, let isLast): return .idle(try await idle(limitMs: limitMs, isLast: isLast))
    case .deliver(let delivery):
      parts.http.deliver(delivery)
      return .done
    case .deliverAll(let deliveries):
      for delivery in deliveries { parts.http.deliver(delivery) }
      return .done
    case .setConnectivity(let connectivity):
      state.connectivity = connectivity
      parts.connectivity.set(connectivity)
      return .done
    case .location(let c):
      state.apply(c)
      parts.location.apply(c)
      return .done
    case .storage(.seed(let seed)):
      guard app == nil else { throw SideError(.refused, "data are stored before a launch, not while the app runs") }
      if try factory.seed(parts.platform, seed) { return .done }
      throw SideError(.noHandler, "nothing stores this in \(factory.name): \(caseName(seed))")
    case .storage(let c):
      state.apply(c)
      parts.storage.apply(c)
      return .done
    case .system(let c):
      state.apply(c)
      if case .zone(let zone) = c { parts.clock.setDeviceZone(zone) }
      parts.system.set(state.system)
      return .done
    case .background(let c):
      state.apply(c)
      guard parts.background.apply(c) else {
        throw SideError(.refused, "no continued-processing task runs that the system could end")
      }
      return .done
    case .overrides(let c):
      state.apply(c)
      parts.hook.set(state.overrides)
      return .done
    case .read(let query): return .answer(try read(query))
    case .accessibilityAction(let name, let id):
      let element = try running().element(id)
      guard element.hostedActions.contains(name) else {
        throw SideError(.refused, "#\(id) offers no action \(name), only \(element.hostedActions)")
      }
      element.hostedPerform(name)
      return .done
    case .touches(let id, let fingers):
      try running().hostedTouch(id, fingers, in: viewFrame(id))
      return .done
    case .resize(let window):
      self.window = window
      app?.hostedResize(window)
      return .done
    case .pixels(let area):
      guard let readPixels else { throw SideError(.notOnThisDevice, "pixels: this device draws nothing") }
      return .pixels(try await readPixels(area))
    case .run(let work): throw SideError(.noHandler, "no handler runs the work \(work.work)")
    case .stub(let command):
      try running().hostedCommand(command)
      return .done
    }
  }

  /// The running app; a message that needs it is refused without one.
  public func running() throws -> any HostedApp {
    guard let app else { throw SideError(.refused, "the app is not running") }
    return app
  }

  /// The text of the edited field in the app's model: by the field's test id where UIKit has it, else by
  /// the focus.
  public func knownText(of id: String?) -> String? {
    let all = app?.hostedElements.filter(\.hostedIsShown) ?? []
    return (all.first { $0.hostedID == id } ?? all.first(where: \.hostedHasFocus))?.hostedText
  }

  private func read(_ q: SideQuery) throws -> SideAnswer {
    if let answer = app?.hostedRead(q) { return answer }
    switch q {
    case .records: return .records(parts.hook.records)
    case .location: return .location(parts.location.reading)
    case .system: return .system(parts.system.reading)
    case .backgroundTask: return .backgroundTask(parts.background.reading)
    case .states(let id): return .states(try running().element(id).hostedStates)
    case .symbols: return .symbols(try running().icons())
    default: throw SideError(.noHandler, "no handler answers \(caseName(q)) for \(factory.name)")
    }
  }

  // MARK: A scenario's life (D6.5)

  private func newScenario(_ seed: ScenarioSeed) async -> IsolationReport {
    show(nil)
    var leaks = await tearDown()
    leaks += backing.wipe()
    backing.clearCaches()
    savedState = nil
    state = seed.state
    window = .standard
    parts = SimulatedPlatform(state: seed.state, backing: backing, cores: cores)
    return IsolationReport(leaks: leaks)
  }

  /// Shuts the app down as the app itself does it, and looks for what is left of it.
  private func tearDown() async -> [String] {
    var leaks: [String] = []
    if app != nil {
      let ended = await shutDown()
      if !ended { leaks.append("the app did not end its work in \(teardownLimitMs) ms: \(parts.tasks.busyLabels)") }
    }
    let graph = Weak(app)
    let wasThere = app != nil
    app = nil
    parts.storage.endProcess()
    leaks += parts.tasks.end(timeoutMs: teardownLimitMs).map { "the job \($0) still runs" }
    // The app has cancelled every timer and request of its own; what is left belongs to nobody.
    leaks += parts.clock.waiting.map { "the timer \($0) still waits" }
    leaks += parts.http.open.isEmpty ? [] : ["\(parts.http.open.count) requests are still in progress"]
    parts.storage.closeAll()
    parts = SimulatedPlatform(state: state, backing: backing, cores: 1)
    await mainTurn()
    await mainTurn()
    if wasThere { await gone(graph) }
    if graph.value != nil { leaks.append("the app's graph is still alive") }
    return leaks
  }

  /// Waits until nothing holds the graph any more. UIKit lets go of a screen that it has taken away
  /// only when the main thread comes to rest, which two turns right after one another do not give it.
  private func gone(_ graph: Weak) async {
    let limit = monotonicStopwatch()
    while graph.value != nil, limit() < Double(teardownLimitMs) { await mainTurn(sleepingMs: 5) }
  }

  private func shutDown() async -> Bool {
    guard let app else { return true }
    let done = Once()
    app.hostedShutDown { done.set() }
    let limit = monotonicStopwatch()
    while !done.isSet || parts.tasks.busyCount > 0 {
      if limit() > Double(teardownLimitMs) { return false }
      if done.isSet { await quiet(atMostMs: 100) } else { await mainTurn(sleepingMs: 1) }
    }
    return true
  }

  private func launch(_ request: LaunchRequest) throws {
    guard app == nil else { throw SideError(.refused, "the app runs already") }
    window = request.window
    let app = factory.make(parts.platform, request.window)
    self.app = app
    if request.start == .built { return }
    let saved = request.start == .restore ? savedState : nil
    savedState = nil
    try app.hostedStart(restoring: saved)
    show(app)
  }

  /// The app leaves the front; the system keeps what it gives (APPLE-3).
  public func leaveFront() throws {
    savedState = try running().hostedEnteredBackground()
  }

  public func returnToFront() throws {
    parts.clock.refreshZone()
    try running().hostedEnteredForeground()
  }

  /// The process ends without telling the app: nothing of it runs on, nothing more is written. The
  /// agent is of no use afterwards. Gives what did not end.
  public func endProcess() async -> [String] {
    parts.storage.endProcess()
    // A real process takes its threads along. Here one that waits for a tile ends only with the app;
    // the storage is closed to it, so what it does on the way leaves nothing behind.
    _ = await shutDown()
    let left = parts.tasks.end(timeoutMs: teardownLimitMs)
    parts.storage.closeAll()
    app = nil
    parts = SimulatedPlatform(state: state, backing: backing, cores: 1)
    await mainTurn()
    return left
  }

  // MARK: Idle (D5.3)

  /// What `screenIsBusy` names when nothing is left but to show what is drawn.
  public static let displayFrame = "a display frame"

  private func idle(limitMs: Int, isLast: Bool) async throws -> IdleReport {
    let elapsed = monotonicStopwatch()
    var quietReadings = 0
    var didWork = false
    while true {
      if parts.storage.isEnding != nil {
        return IdleReport(outcome: .processEnding, events: parts.events.take())
      }
      do {
        if try parts.clock.fireDue() > 0 { didWork = true }
      } catch let runaway as SimulatedClock.Runaway {
        throw SideError(.broken, runaway.description)
      }
      let drawn = parts.clock.runFrame()
      let busy = parts.tasks.busyCount
      let screen = busy == 0 ? screenIsBusy(isLast) : []
      if busy == 0, drawn == 0, parts.clock.isQuiet, screen.isEmpty {
        // Twice, with a turn of the main thread between the readings.
        quietReadings += 1
        if quietReadings == 2 {
          return IdleReport(outcome: .idle, events: parts.events.take(), didWork: didWork)
        }
        await mainTurn()
        continue
      }
      quietReadings = 0
      if busy > 0 || drawn > 0 || !parts.clock.isQuiet || screen != [Self.displayFrame] { didWork = true }
      if elapsed() > Double(limitMs) {
        let labels = parts.tasks.busyLabels + parts.clock.overdue.map { "timer \($0)" } + screen
        return IdleReport(outcome: .limit, busy: labels, events: parts.events.take())
      }
      if busy > 0 {
        await quiet(atMostMs: 100)
      } else {
        await mainTurn(sleepingMs: screen.isEmpty ? 0 : 5)
      }
    }
  }

  /// Until the threads are quiet or the time is over, whichever comes first.
  private func quiet(atMostMs ms: Int) async {
    let once = Once()
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      let resume: @MainActor () -> Void = { if once.setFirst() { done.resume() } }
      parts.tasks.whenQuiet(resume)
      DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(ms)) { MainActor.assumeIsolated(resume) }
    }
  }

  private func mainTurn(sleepingMs ms: Int = 0) async {
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      if ms == 0 {
        DispatchQueue.main.async { done.resume() }
      } else {
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(ms)) { done.resume() }
      }
    }
  }
}

/// A flag of the main actor.
@MainActor
private final class Once {
  private(set) var isSet = false
  func set() { isSet = true }
  /// True for the first call only.
  func setFirst() -> Bool {
    defer { isSet = true }
    return !isSet
  }
}

/// Sees whether an object is still alive.
private final class Weak {
  private(set) weak var value: AnyObject?
  init(_ value: AnyObject?) { self.value = value }
}

/// The name of an enumeration's case, for messages.
func caseName(_ value: Any) -> String {
  Mirror(reflecting: value).children.first?.label ?? "\(value)"
}

extension HostedApp {
  /// Every element of the screen in reading order, the page first.
  public var hostedElements: [any HostedElement] {
    var all: [any HostedElement] = []
    func add(_ e: any HostedElement) {
      all.append(e)
      for child in e.hostedChildren { add(child) }
    }
    for root in hostedRoots { add(root) }
    return all
  }

  /// The shown element with the test id.
  public func element(_ id: String) throws -> any HostedElement {
    guard let found = hostedElements.first(where: { $0.hostedID == id && $0.hostedIsShown }) else {
      throw SideError(.refused, "no element #\(id) is on the screen")
    }
    return found
  }

  func icons() -> [IconReading] {
    hostedElements.filter(\.hostedIsShown).compactMap { e in
      e.hostedSymbol.map {
        IconReading(id: e.hostedID, symbol: $0, set: e.hostedStates["symbol-set"] ?? "Material Symbols Rounded")
      }
    }
  }
}
