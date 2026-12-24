// The location button, the permission, the notices and the user's position (POS-1 to POS-5,
// APPLE-2). The position stays in the app: nothing here writes it down or sends it (PRIN-5).
import Observation
import SunshineCore
import SunshineData
import SunshinePlatform

public enum LocationButtonState: String, Sendable, Codable {
  case idle
  case waiting
  case ready
}

public enum LocationNotice: Sendable, Hashable {
  /// Refused for good; with the action `Settings`.
  case accessOff
  /// The device's location is switched off; with the action `Settings`.
  case locationOff
  case approximateOnly
}

@MainActor @Observable public final class LocationState: Service {
  public private(set) var button = LocationButtonState.idle
  public private(set) var notice: LocationNotice?
  /// The latest position; nil: no dot.
  public private(set) var position: Position?
  public private(set) var isFresh = false
  /// Whether access is missing: the note in `Settings` (POS-2).
  public private(set) var isAccessMissing = false

  /// How long a position is fresh (overview decision 3; POS-4 allows 20 s to 60 s), how long a notice
  /// stays (POS-3), and the least time between two positions (POS-5).
  nonisolated static let freshMs: Int64 = 30_000
  nonisolated static let noticeMs: Int64 = 8000
  nonisolated static let paceMs: Int64 = 1000
  /// With approximate access iOS works out a position a few times an hour and begins with the one that it
  /// has: one that is younger than this is the device's position as iOS gives it.
  nonisolated static let approximateMs: Int64 = 20 * 60_000

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let settings: Settings
  @ObservationIgnored private let camera: CameraState
  @ObservationIgnored private let router: Router
  @ObservationIgnored private let positions = Observers<Position>()
  @ObservationIgnored private let changes = Observers<Void>()

  @ObservationIgnored private var isStarted = false
  @ObservationIgnored private var isInFront = true
  /// Whether the app had access when it last looked.
  @ObservationIgnored private var isAllowed = false
  /// A tap has opened the system's question, and its answer goes on with the tap (POS-2).
  @ObservationIgnored private var tapWaitsForAnswer = false
  @ObservationIgnored private var age: Cancel?
  @ObservationIgnored private var noticeEnd: Cancel?

  /// The running request for positions; nil: none runs.
  @ObservationIgnored private var request: Request?
  /// When the last request ended.
  @ObservationIgnored private var endedAt: Instant?

  private struct Request {
    let startedAt: Instant
    var hasAnswered = false
    /// When a position was last taken from it.
    var takenAt: Instant?
  }

  public init(platform: Platform, settings: Settings, camera: CameraState, router: Router) {
    self.platform = platform
    self.settings = settings
    self.camera = camera
    self.router = router
    platform.location.onAccessChange { [weak self] in self?.accessChanged() }
    router.onPage { [weak self] _ in self?.follow() }
  }

  /// Receives positions from now on, while the map screen is visible (POS-5).
  public func start() {
    isStarted = true
    readAccess()
  }

  /// A tap on the location button.
  public func tapButton() {
    let hadAccess = isAllowed
    readAccess()
    guard platform.location.servicesEnabled else { return show(.locationOff) }
    switch platform.location.access {
    case .notDetermined:
      tapWaitsForAnswer = true
      platform.location.requestWhenInUse()
    case .denied:
      // An access that this tap finds withdrawn only takes the dot away.
      if !hadAccess { show(.accessOff) }
    case .whenInUse(let precise): goOn(isPrecise: precise)
    }
  }

  /// The notice's action `Settings`: on iOS always the app's page (APPLE-2).
  public func tapNoticeAction() {
    dismissNotice()
    platform.system.openAppSettings()
  }

  /// The user has swiped the notice away (POS-3).
  public func dismissNotice() {
    noticeEnd?.cancel()
    noticeEnd = nil
    guard notice != nil else { return }
    notice = nil
    changes.tell()
  }

  /// The user has chosen `Start at` `My location`: asks for access when it is not decided (POS-2).
  public func startAtChosen() {
    guard platform.location.servicesEnabled, platform.location.access == .notDetermined else { return }
    platform.location.requestWhenInUse()
  }

  /// Calls `f` with every fresh position.
  public func onPosition(_ f: @escaping @MainActor (Position) -> Void) { positions.add(f) }

  /// Calls `f` after a change of the button, the notice, the position or its age.
  public func onChange(_ f: @escaping @MainActor () -> Void) { changes.add(f) }

  /// The position is old from now on: the user may be elsewhere when the app returns (POS-4).
  public func enteredBackground() {
    isInFront = false
    follow()
    getOld()
  }

  public func enteredForeground() {
    isInFront = true
    readAccess()
  }

  public func shutDown() {
    isStarted = false
    follow()
    age?.cancel()
    age = nil
    noticeEnd?.cancel()
    noticeEnd = nil
    positions.removeAll()
    changes.removeAll()
  }

  // MARK: The button

  /// A tap with access (POS-1).
  private func goOn(isPrecise: Bool) {
    if !isPrecise { show(.approximateOnly) }
    switch button {
    case .idle: button = .waiting
    case .waiting: button = .idle
    case .ready:
      guard let position else { return }
      camera.set(Camera(centre: position.place, zoom: camera.destination.zoom), animated: true)
    }
    changes.tell()
  }

  private func show(_ next: LocationNotice) {
    notice = next
    noticeEnd?.cancel()
    waitForNoticeEnd()
    changes.tell()
  }

  /// While a screen reader is on, the notice stays until the user acts (POS-3).
  private func waitForNoticeEnd() {
    noticeEnd = platform.clock.after(Self.noticeMs, "location notice") { [weak self] in
      guard let self else { return }
      if platform.system.screenReaderOn { waitForNoticeEnd() } else { dismissNotice() }
    }
  }

  // MARK: Access

  /// The user has answered the question, or changed the access or the switch in the Settings app.
  private func accessChanged() {
    guard isStarted else { return }
    readAccess()
    guard platform.location.access != .notDetermined else { return }
    let isAnswer = tapWaitsForAnswer
    tapWaitsForAnswer = false
    if isAnswer, isAllowed, case .whenInUse(let precise) = platform.location.access { goOn(isPrecise: precise) }
  }

  /// Without access, or with the device's location switched off, there is no dot and nothing to wait for.
  /// iOS itself reports a refusal while the switch is off.
  private func readAccess() {
    isAllowed = false
    if platform.location.servicesEnabled, case .whenInUse = platform.location.access { isAllowed = true }
    if isAccessMissing == isAllowed { isAccessMissing = !isAllowed }
    dropOutdatedNotice()
    if !isAllowed {
      position = nil
      isFresh = false
      age?.cancel()
      age = nil
      button = .idle
      changes.tell()
    }
    follow()
  }

  /// The user has changed in the Settings app what the notice speaks of: it has been acted on, and it
  /// would be wrong for the rest of its 8 s (POS-3).
  private func dropOutdatedNotice() {
    let access = platform.location.access
    let holds =
      switch notice {
      case nil: true
      case .accessOff: access == .denied
      case .locationOff: !platform.location.servicesEnabled
      case .approximateOnly: access != .whenInUse(precise: true)
      }
    if !holds { dismissNotice() }
  }

  // MARK: Positions

  /// Asks for positions while the map screen is visible and access is allowed, and at no other time.
  private func follow() {
    let isWanted = isStarted && isInFront && isAllowed && router.page == .map
    guard isWanted != (request != nil) else { return }
    guard isWanted else {
      request = nil
      endedAt = platform.clock.now
      return platform.location.stop()
    }
    request = Request(startedAt: platform.clock.now)
    platform.location.start(bestAccuracy: true) { [weak self] in self?.received($0) }
  }

  private func received(_ next: Position) {
    guard let request else { return }
    self.request?.hasAnswered = true
    let now = platform.clock.now
    guard !isLastKnown(next, in: request) else { return }
    if let last = request.takenAt, (0..<Self.paceMs).contains(now - last) { return }
    self.request?.takenAt = now
    position = next
    isFresh = true
    button = .ready
    age?.cancel()
    age = platform.clock.after(Self.freshMs, "age of the position") { [weak self] in self?.getOld() }
    platform.hook?.positionTaken(next, at: now)
    positions.tell(next)
    changes.tell()
  }

  /// Whether iOS only repeats what it knew before the request: it begins with that, and it is no new
  /// position (POS-4, POS-5).
  private func isLastKnown(_ next: Position, in request: Request) -> Bool {
    if next.takenAt >= request.startedAt {
      // One instant can hold the end of the last request, what came after it and the new request.
      guard let endedAt, !request.hasAnswered else { return false }
      return next.takenAt <= endedAt
    }
    guard platform.location.access == .whenInUse(precise: false) else { return true }
    if let position, next.takenAt <= position.takenAt { return true }
    return request.startedAt - next.takenAt > Self.approximateMs
  }

  private func getOld() {
    age?.cancel()
    age = nil
    guard isFresh else { return }
    isFresh = false
    if button == .ready { button = .idle }
    changes.tell()
  }
}
