// The view of a launch (VIEW-5, VIEW-9) and the storing of the last view. Stub: package 22 writes
// the body.
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class StartView: Service {
  private let platform: Platform
  private let settings: Settings
  private let camera: CameraState
  private let location: LocationState

  public init(platform: Platform, settings: Settings, camera: CameraState, location: LocationState) {
    self.platform = platform
    self.settings = settings
    self.camera = camera
    self.location = location
  }

  /// Puts the camera at the view that `Start at` chooses. `My location` waits for the first fresh
  /// position, unless the user moves the map or chooses a place before.
  public func launch() {}

  /// Stores the camera as the last view: at a page's opening and at the way to the background.
  public func store() {}

  /// The user has moved the map or chosen a place: no move to the position any more.
  public func cancelPendingMove() {}
}
