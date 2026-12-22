// The view of a launch (VIEW-5, VIEW-9) and the storing of the last view.
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class StartView: Service {
  private let platform: Platform
  private let settings: Settings
  private let camera: CameraState
  private let location: LocationState
  /// Whether the first fresh position after the launch still moves the map.
  private var isWaiting = false

  public init(platform: Platform, settings: Settings, camera: CameraState, location: LocationState) {
    self.platform = platform
    self.settings = settings
    self.camera = camera
    self.location = location
    location.onPosition { [weak self] in self?.received($0) }
  }

  /// Puts the camera at the view that `Start at` chooses. `My location` waits for the first fresh
  /// position, unless the user moves the map or chooses a place before.
  public func launch() {
    let startAt = settings.values.startAt
    let last = settings.values.lastView.map { Camera(centre: $0.centre, zoom: $0.zoom) }
    camera.set(startAt == .alpsOverview ? .alpsOverview : last ?? .alpsOverview, animated: false)
    isWaiting = startAt == .myLocation
  }

  /// A fresh position. Without a motion: the user has not asked for this move just now (LOOK-4). Another
  /// choice of `Start at` since the launch ends the wait (CFG-1).
  func received(_ position: Position) {
    guard isWaiting else { return }
    isWaiting = false
    guard settings.values.startAt == .myLocation else { return }
    camera.set(Camera(centre: position.place, zoom: camera.destination.zoom), animated: false)
  }

  /// Stores the camera as the last view: at a page's opening and at the way to the background. A motion
  /// that still runs counts as ended.
  public func store() {
    guard camera.isPlaced else { return }
    let view = camera.destination
    settings.set(.lastView, StoredView(centre: view.centre, zoom: view.zoom))
  }

  /// The user has moved the map or chosen a place: no move to the position any more.
  public func cancelPendingMove() { isWaiting = false }
}
