// The location button, the permission, the notices and the user's position (POS-1 to POS-5,
// APPLE-2). Stub: package 29 writes the body.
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

  @ObservationIgnored private let platform: Platform
  @ObservationIgnored private let settings: Settings
  @ObservationIgnored private let camera: CameraState
  @ObservationIgnored private let router: Router
  @ObservationIgnored private let positions = Observers<Position>()

  public init(platform: Platform, settings: Settings, camera: CameraState, router: Router) {
    self.platform = platform
    self.settings = settings
    self.camera = camera
    self.router = router
  }

  /// Receives positions from now on, while the map screen is visible (POS-5).
  public func start() {}

  /// A tap on the location button.
  public func tapButton() {}

  /// The notice's action `Settings`.
  public func tapNoticeAction() {}

  /// The user has swiped the notice away (POS-3).
  public func dismissNotice() { notice = nil }

  /// The user has chosen `Start at` `My location`: asks for access when it is not decided (POS-2).
  public func startAtChosen() {}

  /// Calls `f` with every fresh position.
  public func onPosition(_ f: @escaping @MainActor (Position) -> Void) { positions.add(f) }

  public func shutDown() { positions.removeAll() }
}
